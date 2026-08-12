from __future__ import annotations

import json
import math
import os
import time
from dataclasses import dataclass, field
from hashlib import sha256
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

from .contracts import ScrapedProduct


NORMALIZATION_VERSION = "catalog-name-v2"
REVIEWED_MODELS = ("gemma-4-31b-it", "gemma-4-26b-a4b-it")


def offer_key(product: ScrapedProduct) -> str:
    """Return a fixed opaque key that Gemma must echo without modification."""
    return sha256(f"{product.vendor}\0{product.source_id}".encode()).hexdigest()


def trusted_suggestion(item: dict[str, object]) -> bool:
    confidence = float(item.get("confidence", 0) or 0)
    return confidence >= (0.8 if item.get("match_id") == "new" else 0.9)


@dataclass(frozen=True)
class EnrichmentResult:
    status: str
    model: str | None
    items: list[dict[str, object]]
    input_tokens: int | None = None
    output_tokens: int | None = None
    latency_ms: int | None = None
    input_hash: str | None = None
    candidate_ids_by_offer: dict[str, tuple[str, ...]] = field(default_factory=dict)


def _api_request(api_key: str, path: str, payload: dict[str, object] | None = None) -> dict[str, object]:
    url = f"https://generativelanguage.googleapis.com/v1beta/{path}?key={quote(api_key)}"
    request = Request(url, headers={"content-type": "application/json"}, method="POST" if payload is not None else "GET")
    body = json.dumps(payload).encode() if payload is not None else None
    with urlopen(request, data=body, timeout=60) as response:
        return json.loads(response.read(2_000_000).decode("utf-8"))


def discover_models(api_key: str) -> list[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={quote(api_key)}"
    with urlopen(Request(url, headers={"accept": "application/json"}), timeout=20) as response:
        payload = json.loads(response.read(2_000_000).decode("utf-8"))
    available = [str(item.get("name", "")).removeprefix("models/") for item in payload.get("models", []) if isinstance(item, dict) and "generateContent" in item.get("supportedGenerationMethods", [])]
    return [name for name in REVIEWED_MODELS if name in available]


def _batch_limits(model: str) -> tuple[int, int]:
    # The 31B model gets the larger batch. The 26B fallback gets fewer items.
    # Both stay well below the supplied 16K token-per-minute allowance.
    return (16_000, 8) if "31b" in model.lower() else (12_000, 8)


def _batches(products: list[ScrapedProduct], max_chars: int, max_items: int) -> list[list[ScrapedProduct]]:
    """Keep each model request under its item and approximate byte budget."""
    batches: list[list[ScrapedProduct]] = []
    current: list[ScrapedProduct] = []
    current_size = 2
    byte_limit = max_chars * 4
    for product in products:
        item_size = len(json.dumps(_safe_payload(product), separators=(",", ":")))
        if current and (len(current) >= max_items or current_size + item_size + 1 > byte_limit):
            batches.append(current)
            current = []
            current_size = 2
        current.append(product)
        current_size += item_size + 1
    if current:
        batches.append(current)
    return batches


def _safe_payload(product: ScrapedProduct, candidates: list[dict[str, str]] | None = None) -> dict[str, object]:
    """Send bounded structured fields, never raw HTML or scripts."""
    return {
        "offer_key": offer_key(product),
        "name": product.name[:240],
        "category": product.category[:80],
        "candidates": (candidates or [])[:8],
    }


def _safe_suggestion(value: object) -> dict[str, object] | None:
    if not isinstance(value, dict):
        return None
    suggestion: dict[str, object] = {}
    for key in ("offer_key", "canonical_name", "match_id"):
        item = value.get(key)
        if isinstance(item, str) and item.strip():
            suggestion[key] = item.strip()[:160]
    try:
        confidence = float(value.get("confidence", 0))
    except (TypeError, ValueError):
        return None
    if not math.isfinite(confidence) or not 0 <= confidence <= 1:
        return None
    suggestion["confidence"] = confidence
    return suggestion if all(key in suggestion for key in ("offer_key", "canonical_name", "match_id")) else None


def _json_arrays(value: str) -> list[list[object]]:
    """Extract complete JSON arrays while ignoring Gemma thought text."""
    decoder = json.JSONDecoder()
    arrays: list[list[object]] = []
    for index, character in enumerate(value):
        if character != "[":
            continue
        try:
            parsed, _ = decoder.raw_decode(value[index:])
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, list):
            arrays.append(parsed)
    return arrays


def enrich_products(products: list[ScrapedProduct], candidates: dict[str, list[dict[str, str]]] | None = None) -> EnrichmentResult:
    candidate_ids_by_offer = {
        offer_key(product): tuple(
            str(item["id"])
            for item in (candidates or {}).get(offer_key(product), [])
            if isinstance(item, dict) and item.get("id")
        )
        for product in products
    }
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key or os.getenv("ENABLE_LLM_ENRICHMENT", "0") != "1":
        return EnrichmentResult("disabled", None, [], candidate_ids_by_offer=candidate_ids_by_offer)
    try:
        models = discover_models(api_key)
    except (HTTPError, OSError, ValueError, json.JSONDecodeError):
        # A Gemini outage must never turn a good deterministic scrape into a
        # failed vendor run.
        return EnrichmentResult("failed", None, [], latency_ms=0, candidate_ids_by_offer=candidate_ids_by_offer)
    if not models:
        return EnrichmentResult("failed", None, [], latency_ms=0, candidate_ids_by_offer=candidate_ids_by_offer)
    model = models[0]
    # Use the smaller reviewed-model limit because a request can fall back
    # from 31B to 26B.
    max_chars, max_items = _batch_limits("gemma-4-26b-a4b-it")
    suggestions: list[dict[str, object]] = []
    selected_model: str | None = None
    last_input_hash: str | None = None
    input_tokens = 0
    output_tokens = 0
    saw_input_tokens = False
    saw_output_tokens = False
    started = time.monotonic()
    batches = _batches(products, max_chars, max_items)
    for batch_index, batch in enumerate(batches):
        payload_items = [_safe_payload(item, (candidates or {}).get(offer_key(item))) for item in batch]
        serialized = json.dumps(payload_items, separators=(",", ":"))
        input_hash = sha256(serialized.encode()).hexdigest()
        last_input_hash = input_hash
        prompt = (
            "Return a JSON array only, with one object per listing and the exact same offer_key. "
            "Create a short canonical hardware name. "
            "Remove condition and packaging words such as new, used, old, refurbished, open box, box pack, tray, OEM, and retail box. "
            "Remove marketing text, core/thread descriptions, warranty, and seller wording when the exact model already identifies the hardware. "
            "Keep real hardware differences such as X, XT, Ti, SUPER, capacity, VRAM, DDR generation, chipset, and exact motherboard model. "
            "Keep true multi-product bundles, memory kit size such as 2x16GB, and other differences that change the hardware being sold. "
            "For each listing, set match_id to one supplied candidate id only when it is the exact same hardware. Otherwise set match_id to new. "
            "Return offer_key, match_id, canonical_name, and confidence from 0 to 1. Never invent a candidate id. Never return or modify price, availability, warranty, URL, or vendor. Listings:\n"
            + serialized
        )
        candidate_models = models[:]
        while candidate_models:
            candidate = candidate_models.pop(0)
            try:
                response = _api_request(api_key, f"models/{candidate}:generateContent", {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0, "responseMimeType": "application/json", "thinkingConfig": {"thinkingLevel": "minimal"}, "maxOutputTokens": 4096}})
                parts = response.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                text = "\n".join(
                    str(part.get("text", ""))
                    for part in parts
                    if isinstance(part, dict) and not part.get("thought")
                )
                expected_keys = {str(item["offer_key"]) for item in payload_items}
                parsed = next(
                    (
                        array for array in reversed(_json_arrays(text))
                        if {str(item.get("offer_key")) for item in array if isinstance(item, dict)} == expected_keys
                        and len(array) == len(expected_keys)
                    ),
                    None,
                )
                if parsed is None:
                    raise ValueError("model response did not contain the complete validated offer set")
                usage = response.get("usageMetadata")
                if isinstance(usage, dict):
                    if isinstance(usage.get("promptTokenCount"), int):
                        input_tokens += usage["promptTokenCount"]
                        saw_input_tokens = True
                    if isinstance(usage.get("candidatesTokenCount"), int):
                        output_tokens += usage["candidatesTokenCount"]
                        saw_output_tokens = True
                selected_model = candidate
                for item in parsed[: len(batch)]:
                    sanitized = _safe_suggestion(item)
                    if sanitized:
                        suggestions.append(sanitized)
                break
            except (HTTPError, OSError, TimeoutError, ValueError, KeyError, IndexError, json.JSONDecodeError):
                continue
        if batch_index < len(batches) - 1:
            time.sleep(10)
    expected_offer_keys = {offer_key(product) for product in products}
    received_offer_keys = {str(item.get("offer_key")) for item in suggestions}
    complete = bool(selected_model) and received_offer_keys == expected_offer_keys and len(suggestions) == len(products)
    return EnrichmentResult(
        "succeeded" if complete else "failed",
        selected_model,
        suggestions,
        input_tokens=input_tokens if saw_input_tokens else None,
        output_tokens=output_tokens if saw_output_tokens else None,
        latency_ms=round((time.monotonic() - started) * 1000),
        input_hash=last_input_hash,
        candidate_ids_by_offer=candidate_ids_by_offer,
    )
