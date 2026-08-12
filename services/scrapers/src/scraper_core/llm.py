from __future__ import annotations

import json
import math
import os
import time
from dataclasses import dataclass
from hashlib import sha256
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

from .contracts import ScrapedProduct


DEFAULT_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
]


@dataclass(frozen=True)
class EnrichmentResult:
    status: str
    model: str | None
    items: list[dict[str, object]]
    input_tokens: int | None = None
    output_tokens: int | None = None
    latency_ms: int | None = None
    input_hash: str | None = None


def _api_request(api_key: str, path: str, payload: dict[str, object] | None = None) -> dict[str, object]:
    url = f"https://generativelanguage.googleapis.com/v1beta/{path}?key={quote(api_key)}"
    request = Request(url, headers={"content-type": "application/json"}, method="POST" if payload is not None else "GET")
    body = json.dumps(payload).encode() if payload is not None else None
    with urlopen(request, data=body, timeout=30) as response:
        return json.loads(response.read(2_000_000).decode("utf-8"))


def discover_models(api_key: str) -> list[str]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={quote(api_key)}"
    with urlopen(Request(url, headers={"accept": "application/json"}), timeout=20) as response:
        payload = json.loads(response.read(2_000_000).decode("utf-8"))
    available = [str(item.get("name", "")).removeprefix("models/") for item in payload.get("models", []) if isinstance(item, dict) and "generateContent" in item.get("supportedGenerationMethods", [])]
    preferred = [model for model in DEFAULT_MODELS if model in available]
    compatible = [
        name for name in available
        if name not in preferred and any(token in name.lower() for token in ("flash", "gemma"))
    ]
    # Discovery is authoritative. The preference list only controls routing
    # order; it must never cause a request to an unavailable model name.
    return preferred + sorted(compatible)


def _batch_limits(model: str) -> tuple[int, int]:
    lowered = model.lower()
    if "gemma" in lowered:
        return 8_000, 20
    if "lite" in lowered:
        return 24_000, 75
    return 48_000, 150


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


def _safe_payload(product: ScrapedProduct) -> dict[str, object]:
    """Send bounded structured fields, never raw HTML or scripts."""
    return {
        "source_id": product.source_id[:180],
        "name": product.name[:240],
        "vendor": product.vendor[:80],
        "category": product.category[:80],
        "current_price": product.current_price,
        "currency": product.currency[:3],
        "available": product.available,
        "availability": product.availability[:32],
        "warranty": product.warranty[:160] if product.warranty else None,
        "link": product.link[:500],
    }


def _safe_suggestion(value: object) -> dict[str, object] | None:
    if not isinstance(value, dict):
        return None
    suggestion: dict[str, object] = {}
    for key in ("brand", "model", "mpn"):
        item = value.get(key)
        if isinstance(item, str) and item.strip():
            suggestion[key] = item.strip()[:160]
    category = value.get("category")
    if isinstance(category, str) and category in {"processors", "graphics-cards", "memory", "storage", "motherboards"}:
        suggestion["category"] = category
    specs = value.get("specs")
    if isinstance(specs, dict):
        bounded_specs = {
            str(key)[:80]: str(item)[:160]
            for key, item in list(specs.items())[:20]
            if str(key).strip() and str(item).strip()
        }
        if bounded_specs:
            suggestion["specs"] = bounded_specs
    try:
        confidence = float(value.get("exact_variant_confidence", 0))
    except (TypeError, ValueError):
        return None
    if not math.isfinite(confidence) or not 0 <= confidence <= 1:
        return None
    suggestion["exact_variant_confidence"] = confidence
    return suggestion


def enrich_products(products: list[ScrapedProduct]) -> EnrichmentResult:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key or os.getenv("ENABLE_LLM_ENRICHMENT", "0") != "1":
        return EnrichmentResult("disabled", None, [])
    try:
        models = discover_models(api_key)
    except (HTTPError, OSError, ValueError, json.JSONDecodeError):
        # A Gemini outage must never turn a good deterministic scrape into a
        # failed vendor run.
        return EnrichmentResult("failed", None, [], latency_ms=0)
    if not models:
        return EnrichmentResult("failed", None, [], latency_ms=0)
    model = models[0]
    max_chars, max_items = _batch_limits(model)
    suggestions: list[dict[str, object]] = []
    selected_model: str | None = None
    last_input_hash: str | None = None
    input_tokens = 0
    output_tokens = 0
    saw_input_tokens = False
    saw_output_tokens = False
    started = time.monotonic()
    for batch in _batches(products, max_chars, max_items):
        payload_items = [_safe_payload(item) for item in batch]
        serialized = json.dumps(payload_items, separators=(",", ":"))
        input_hash = sha256(serialized.encode()).hexdigest()
        last_input_hash = input_hash
        prompt = "Return JSON array only. For each listing, suggest normalized brand, model, MPN, category, specs, and an exact_variant_confidence between 0 and 1. Never change price, availability, warranty, URL, or source_id. Listings:\n" + serialized
        candidate_models = models[:]
        while candidate_models:
            candidate = candidate_models.pop(0)
            try:
                response = _api_request(api_key, f"models/{candidate}:generateContent", {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0, "responseMimeType": "application/json", "maxOutputTokens": 4096}})
                text = str(response.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "[]"))
                parsed = json.loads(text)
                if not isinstance(parsed, list):
                    raise ValueError("model response was not an array")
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
            except (HTTPError, ValueError, KeyError, IndexError, json.JSONDecodeError):
                continue
    return EnrichmentResult(
        "succeeded" if selected_model else "failed",
        selected_model,
        suggestions,
        input_tokens=input_tokens if saw_input_tokens else None,
        output_tokens=output_tokens if saw_output_tokens else None,
        latency_ms=round((time.monotonic() - started) * 1000),
        input_hash=last_input_hash,
    )
