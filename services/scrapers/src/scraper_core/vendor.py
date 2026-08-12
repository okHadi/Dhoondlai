from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlsplit, urlunsplit

from .contracts import ScrapedProduct, ScraperResult
from .http import FixtureHttpClient, HttpClient, HttpResponse, UrllibHttpClient
from .llm import EnrichmentResult, enrich_products, trusted_suggestion
from .repository import MemoryProductRepository, ProductRepository, RunLease, SupersededRunError, invalid_product_title, repository_for


class BorkedVendorError(RuntimeError):
    """A vendor discovery returned zero product links."""


DEFAULT_CARD_MARKERS = (
    "product-card",
    "product-card-2",
    "product-item",
    "product-grid-item",
    "product-tile",
)
DEFAULT_TITLE_MARKERS = (
    "product-title",
    "product-name",
    "heading-title",
    "grid-productname",
    "product-card_title",
)
DEFAULT_PRICE_MARKERS = (
    "product-price",
    "price-wrapper",
    "price",
    "woocommerce-price-amount",
)
DEFAULT_AVAILABILITY_MARKERS = (
    "stock",
    "availability",
    "availability-text",
    "spnstockstatus",
    "grid-stockstatus",
)
DEFAULT_WARRANTY_MARKERS = ("warranty",)


@dataclass(frozen=True)
class PaginationSpec:
    """A deliberately small, bounded URL pagination strategy."""

    kind: str = "none"  # none, query, or path
    query_defaults: tuple[tuple[str, str], ...] = ()
    max_pages: int = 25
    stop_on_404: bool = False

    def url_for(self, source_url: str, page: int) -> str:
        if page <= 1 or self.kind == "none":
            return source_url
        parts = urlsplit(source_url)
        if self.kind == "path":
            path = parts.path.rstrip("/") + f"/page/{page}/"
            return urlunsplit((parts.scheme, parts.netloc, path, parts.query, parts.fragment))
        if self.kind != "query":
            raise ValueError(f"unsupported pagination kind: {self.kind}")
        query = dict(parse_qsl(parts.query, keep_blank_values=True))
        query.update(dict(self.query_defaults))
        query["page"] = str(page)
        return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


@dataclass(frozen=True)
class ApiListingSpec:
    endpoint: str
    category_ids: dict[str, str]
    page_size: int = 15
    sort_by: str = "2"
    max_pages: int = 25
    bootstrap_endpoint: str | None = None


@dataclass(frozen=True)
class VendorConfig:
    key: str
    display_name: str
    website_url: str
    category_urls: dict[str, str]
    fixture_name: str
    minimum_products: int = 2
    card_markers: tuple[str, ...] = DEFAULT_CARD_MARKERS
    title_markers: tuple[str, ...] = DEFAULT_TITLE_MARKERS
    price_markers: tuple[str, ...] = DEFAULT_PRICE_MARKERS
    availability_markers: tuple[str, ...] = DEFAULT_AVAILABILITY_MARKERS
    warranty_markers: tuple[str, ...] = DEFAULT_WARRANTY_MARKERS
    title_prefixes: tuple[str, ...] = ()
    # Some vendor collections contain related accessories (for example GPU
    # riser cables or brackets). Keep those out of the category snapshot
    # without weakening the shared parser for other vendors.
    category_exclude_patterns: dict[str, tuple[str, ...]] = field(default_factory=dict)
    pagination: PaginationSpec = field(default_factory=PaginationSpec)
    api_listing: ApiListingSpec | None = None


PRICE_WITH_CURRENCY_RE = re.compile(
    r"(?:rs|pkr|₨)\s*\.?\s*([0-9][0-9,\s]*(?:\.\d{1,2})?)|([0-9][0-9,\s]*(?:\.\d{1,2})?)\s*(?:pkr|rs\.?)",
    re.IGNORECASE,
)
NUMERIC_ONLY_RE = re.compile(r"[0-9][0-9,\s]*(?:\.\d{1,2})?")
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
BLOCK_MARKERS = (
    "verify you are human",
    "access denied",
    "checking your browser",
    "cf-chl-captcha",
    "captcha challenge",
    "hugedomains",
    "domain is for sale",
    "this domain is parked",
)
PAGINATION_MARKERS = ("page-numbers", "pagination", "load more", "next page", "nextpage")


def parse_price(value: str) -> float | None:
    """Parse currency-bearing values without mistaking model numbers for prices."""

    prices = parse_prices(value)
    return prices[0] if prices else None


def parse_prices(value: str) -> list[float]:
    """Return every currency value in a listing (including a price range)."""

    text = " ".join(value.replace("\xa0", " ").split())
    candidates: list[str] = []
    for match in PRICE_WITH_CURRENCY_RE.finditer(text):
        candidate = next((group for group in match.groups() if group), None)
        if candidate:
            candidates.append(candidate)
    if not candidates:
        stripped = text.strip()
        if not NUMERIC_ONLY_RE.fullmatch(stripped):
            return []
        digits = re.sub(r"[^0-9]", "", stripped)
        # Bare values are accepted only when they look like a price, not a
        # model/core count. Currency-bearing text remains the preferred path.
        if len(digits) < 4 and "," not in stripped:
            return []
        candidates.append(stripped)
    prices: list[float] = []
    for candidate in candidates:
        try:
            prices.append(float(candidate.replace(",", "").replace(" ", "")))
        except ValueError:
            continue
    return prices


def parse_availability(value: str) -> tuple[bool | None, str]:
    text = value.lower()
    if any(token in text for token in ("call", "contact for price", "ask price")):
        return None, "call_for_price"
    if any(token in text for token in ("out of stock", "sold out", "unavailable")):
        return False, "out_of_stock"
    if any(token in text for token in ("backorder", "pre-order", "on order")):
        return False, "backorder"
    if any(token in text for token in ("low stock", "few left")):
        return True, "low_stock"
    if any(token in text for token in ("in stock", "available", "add to cart")):
        return True, "in_stock"
    return None, "unknown"


def _tokens(values: dict[str, str]) -> set[str]:
    tokens: set[str] = set()
    for key in ("class", "id", "name", "data-control-name", "data-product-id", "data-source-id"):
        value = values.get(key, "")
        tokens.update(item.lower() for item in re.split(r"[\s]+", value) if item)
    return tokens


def _matches(values: dict[str, str], markers: tuple[str, ...]) -> bool:
    tokens = _tokens(values)
    return any(marker.lower() in tokens for marker in markers)


def _is_product_link(href: str) -> bool:
    parsed = urlparse(href)
    path = parsed.path.lower().rstrip("/")
    if parsed.scheme != "https" or not parsed.netloc:
        return False
    if not path or path in {"/", "/shop", "/signin", "/products", "/collections"}:
        return False
    excluded = ("/collections/vendors", "/collections/", "/cart", "/account", "/search", "/blog", "/product-category")
    if any(path.startswith(prefix) for prefix in excluded) and "/products/" not in path:
        return False
    return True


def _image_url(values: dict[str, str], base_url: str) -> str | None:
    """Pick the first real product image from common lazy-loading attributes."""

    candidate = next(
        (
            values.get(key, "").strip()
            for key in ("data-src", "data-lazy-src", "data-original", "src", "data-image")
            if values.get(key, "").strip()
        ),
        "",
    )
    if not candidate and values.get("srcset"):
        candidate = values["srcset"].split(",", 1)[0].strip().split(" ", 1)[0]
    if not candidate or candidate.lower().startswith(("data:", "javascript:")):
        return None
    absolute = urljoin(base_url, candidate)
    parsed = urlparse(absolute)
    return absolute if parsed.scheme in {"http", "https"} and parsed.netloc else None


class ListingParser(HTMLParser):
    """Vendor-configured card parser for Shopify, WebX, WooCommerce, and legacy markup."""

    def __init__(self, config: VendorConfig, category: str, base_url: str):
        super().__init__(convert_charrefs=True)
        self.config = config
        self.category = category
        self.base_url = base_url
        self.allowed_host = (urlparse(base_url).hostname or "").removeprefix("www.")
        self.records: list[ScrapedProduct] = []
        self.current: dict[str, Any] | None = None
        self.depth = 0
        self.container_tag: str | None = None
        self.container_depth: int | None = None
        self.captures: list[dict[str, Any]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        is_void = tag in VOID_TAGS
        if not is_void:
            self.depth += 1
        values = {key.lower(): value or "" for key, value in attrs}
        is_card = _matches(values, self.config.card_markers) or bool(values.get("data-product-id") or values.get("data-source-id"))
        if is_card and self.current is not None and self.container_depth == self.depth:
            self._finish_current()
        if is_card and self.current is None:
            self.container_tag = tag
            self.container_depth = self.depth
            self.current = {
                "source_id": values.get("data-source-id") or values.get("data-product-id") or "",
                "hrefs": [],
                "title_href": "",
                "texts": [],
                "title": [],
                "price": [],
                "availability": [],
                "warranty": [],
                "image_url": "",
            }
        if self.current is None:
            return
        href = values.get("href")
        if tag == "a" and href:
            absolute = urljoin(self.base_url, href)
            if _is_product_link(absolute):
                self.current["hrefs"].append(absolute)
                if not self.current["title_href"]:
                    self.current["title_href"] = absolute
        if tag in {"img", "source"} and not self.current["image_url"]:
            self.current["image_url"] = _image_url(values, self.base_url) or ""
        marker_sets = (
            ("title", self.config.title_markers),
            ("price", self.config.price_markers),
            ("availability", self.config.availability_markers),
            ("warranty", self.config.warranty_markers),
        )
        for kind, markers in marker_sets:
            if _matches(values, markers):
                self.captures.append({"tag": tag, "depth": self.depth, "kind": kind, "parts": []})

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        # Images and other void elements may carry useful href-adjacent attrs,
        # but they cannot contain text captures.
        if tag in VOID_TAGS:
            if tag in {"img", "source"} and self.current is not None and not self.current["image_url"]:
                values = {key.lower(): value or "" for key, value in attrs}
                self.current["image_url"] = _image_url(values, self.base_url) or ""
            return
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_data(self, data: str) -> None:
        if self.current is None:
            return
        clean = " ".join(data.split())
        if not clean:
            return
        self.current["texts"].append(clean)
        for capture in self.captures:
            capture["parts"].append(clean)

    def handle_endtag(self, tag: str) -> None:
        if self.current is None:
            if tag not in VOID_TAGS:
                self.depth = max(0, self.depth - 1)
            return
        completed: list[dict[str, Any]] = []
        remaining: list[dict[str, Any]] = []
        for capture in self.captures:
            if capture["tag"] == tag and capture["depth"] == self.depth:
                completed.append(capture)
            else:
                remaining.append(capture)
        self.captures = remaining
        for capture in completed:
            value = " ".join(dict.fromkeys(capture["parts"])).strip()
            if value:
                self.current[capture["kind"]].append(value)
        if tag == self.container_tag and self.depth == self.container_depth:
            self._finish_current()
        if tag not in VOID_TAGS:
            self.depth = max(0, self.depth - 1)

    def close(self) -> None:
        super().close()
        if self.current is not None:
            self._finish_current()

    def _finish_current(self) -> None:
        current = self.current
        self.current = None
        self.captures = []
        if not current:
            return
        href = current["title_href"] or (current["hrefs"][0] if current["hrefs"] else "")
        if not href or not urlparse(href).netloc:
            return
        actual_host = (urlparse(href).hostname or "").removeprefix("www.")
        if actual_host != self.allowed_host and not actual_host.endswith(f".{self.allowed_host}"):
            return
        title_values = current["title"] or current["texts"]
        title = next(
            (
                value
                for value in title_values
                if len(value) > 3
                and value.lower() not in {"quick view", "add to cart", "view details"}
                and not PRICE_WITH_CURRENCY_RE.search(value)
                and not any(token in value.lower() for token in ("in stock", "out of stock", "warranty", "available", "backorder"))
            ),
            "",
        )
        for prefix in self.config.title_prefixes:
            if title.lower().startswith(prefix.lower()):
                title = title[len(prefix) :].strip()
        if not title:
            return
        excluded = self.config.category_exclude_patterns.get(self.category, ())
        lowered_title = title.casefold()
        if any(pattern.casefold() in lowered_title for pattern in excluded):
            return
        price_values = current["price"] or current["texts"]
        parsed_prices = [parsed for text in price_values for parsed in parse_prices(text)]
        price = min(parsed_prices) if parsed_prices else None
        price_high = max(parsed_prices) if parsed_prices else None
        availability_text = " ".join(current["availability"] or current["texts"])
        available, availability = parse_availability(availability_text)
        warranty = next((text for text in current["warranty"] or current["texts"] if "warranty" in text.lower()), None)
        source_id = current["source_id"] or f"{self.config.key}:{urlparse(href).path.rstrip('/')}"
        self.records.append(
            ScrapedProduct(
                source_id=source_id[:240],
                name=title[:240],
                vendor=self.config.key,
                category=self.category,
                current_price=price,
                price_low=price,
                price_high=price_high,
                currency="PKR",
                available=available,
                availability=availability,
                warranty=warranty[:160] if warranty else None,
                link=href,
                image_url=current.get("image_url") or None,
            )
        )


def parse_listing_page(html: str, config: VendorConfig, category: str, source_url: str) -> list[ScrapedProduct]:
    parser = ListingParser(config, category, source_url)
    parser.feed(html)
    parser.close()
    deduped: dict[str, ScrapedProduct] = {}
    for item in parser.records:
        deduped[item.source_id] = item
    return list(deduped.values())


def parse_api_listing(response: HttpResponse, config: VendorConfig, category: str, source_url: str) -> tuple[list[ScrapedProduct], int | None]:
    if response.status >= 400:
        raise RuntimeError(f"listing API returned HTTP {response.status}")
    try:
        payload = json.loads(response.body)
    except json.JSONDecodeError as error:
        raise RuntimeError("listing API returned invalid JSON") from error
    data = payload.get("data") if isinstance(payload, dict) else None
    raw_items = data.get("results") if isinstance(data, dict) else None
    if not isinstance(raw_items, list):
        raise RuntimeError("listing API response has no results array")
    total_raw = data.get("totalRecords") if isinstance(data, dict) else None
    try:
        total = int(total_raw) if total_raw is not None else None
    except (TypeError, ValueError):
        total = None
    expected_host = (urlparse(config.website_url).hostname or "").removeprefix("www.")
    products: list[ScrapedProduct] = []
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("productName") or "").strip()
        path = str(raw.get("productURL") or "").strip()
        link = urljoin(source_url, path)
        actual_host = (urlparse(link).hostname or "").removeprefix("www.")
        # A WebX response can contain an empty/incorrect productURL while
        # still reporting the item in totalRecords. Never publish a category
        # or vendor-root URL as a buy link; the completeness check will fail
        # the run and preserve the previous snapshot instead.
        if not name or actual_host != expected_host or not _is_product_link(link):
            continue
        stock = raw.get("productStock") if isinstance(raw.get("productStock"), dict) else {}
        price_data = raw.get("productPrice") if isinstance(raw.get("productPrice"), dict) else {}
        fields = raw.get("productFields") if isinstance(raw.get("productFields"), dict) else {}
        availability_text = " ".join(str(stock.get(key) or "") for key in ("availability", "stockStatus", "hidePriceMessage"))
        available, availability = parse_availability(availability_text)
        price_value = price_data.get("price")
        price = parse_price(str(price_value)) if price_value not in (None, "", "0", "0.00") else None
        range_values = [
            parsed
            for key in ("minPrice", "maxPrice", "priceFrom", "priceTo", "salePrice")
            for parsed in parse_prices(str(price_data.get(key) or ""))
        ]
        if price is not None:
            range_values.append(price)
        price_low = min(range_values) if range_values else None
        price_high = max(range_values) if range_values else None
        if price is None and price_low is not None:
            price = price_low
        if price is None and str(price_data.get("hidePriceMessage") or "").strip():
            availability = "call_for_price"
            available = None
        # WebX SKUs are model identifiers and can legitimately repeat across
        # variants; productID is the stable listing identity.
        source_id = str(raw.get("productID") or fields.get("sku") or f"{config.key}:{urlparse(link).path.rstrip('/')}")
        raw_image = raw.get("imageFile") or raw.get("thumbnailFile") or raw.get("imageUrl") or raw.get("image") or raw.get("productImage")
        if not raw_image and isinstance(raw.get("productImages"), list) and raw["productImages"]:
            raw_image = raw["productImages"][0]
        if isinstance(raw_image, dict):
            raw_image = raw_image.get("url") or raw_image.get("src")
        image_url = _image_url({"src": str(raw_image or "")}, source_url)
        products.append(
            ScrapedProduct(
                source_id=source_id[:240],
                name=name[:240],
                vendor=config.key,
                category=category,
                current_price=price,
                price_low=price_low,
                price_high=price_high,
                currency="PKR",
                available=available,
                availability=availability,
                warranty=str(fields.get("warranty") or "").strip()[:160] or None,
                link=link,
                image_url=image_url,
            )
        )
    return products, total


def validate_api_response(
    response: HttpResponse,
    products: list[ScrapedProduct],
    config: VendorConfig,
    endpoint: str,
    *,
    minimum_products: int | None = None,
) -> None:
    """Validate a JSON listing response before it can replace a snapshot."""

    if response.status >= 400:
        raise RuntimeError(f"listing API returned HTTP {response.status}; preserving the previous snapshot")
    expected_api_host = (urlparse(endpoint).hostname or "").removeprefix("www.")
    final_host = (urlparse(response.final_url).hostname or "").removeprefix("www.")
    if final_host != expected_api_host and not final_host.endswith(f".{expected_api_host}"):
        raise RuntimeError(f"listing API redirected to an unapproved host: {response.final_url}")
    if response.content_type and "json" not in response.content_type.lower():
        raise RuntimeError(f"listing API returned an unexpected content type: {response.content_type}")
    if any(marker in response.body.lower() for marker in BLOCK_MARKERS):
        raise RuntimeError("listing API returned a blocked or challenge response; preserving the previous snapshot")
    required_products = config.minimum_products if minimum_products is None else minimum_products
    if len(products) < required_products:
        if not products:
            raise BorkedVendorError("vendor returned zero product links")
        raise RuntimeError(f"only {len(products)} products parsed from listing API; minimum is {required_products}")
    if any(not item.source_id or not item.name or not item.link for item in products):
        raise RuntimeError("a parsed API product is missing a required identity field")


def _has_pagination_marker(html: str) -> bool:
    lowered = html.lower()
    return any(marker in lowered for marker in PAGINATION_MARKERS)


def validate_listing_response(
    html: str,
    products: list[ScrapedProduct],
    config: VendorConfig,
    response: HttpResponse | None = None,
    *,
    pages_fetched: int = 1,
    pagination_exhausted: bool = False,
    minimum_products: int | None = None,
) -> None:
    if not html.strip():
        raise RuntimeError("empty response; preserving the previous snapshot")
    if response is not None:
        expected_host = (urlparse(config.website_url).hostname or "").removeprefix("www.")
        final_host = (urlparse(response.final_url).hostname or "").removeprefix("www.")
        if final_host != expected_host and not final_host.endswith(f".{expected_host}"):
            raise RuntimeError(f"redirected to an unapproved host: {response.final_url}")
        if response.status >= 400:
            raise RuntimeError(f"HTTP {response.status}; preserving the previous snapshot")
    lowered = html.lower()
    if any(marker in lowered for marker in BLOCK_MARKERS):
        raise RuntimeError("blocked, parked, or challenge response; preserving the previous snapshot")
    if config.pagination.kind == "none" and _has_pagination_marker(html):
        raise RuntimeError("pagination detected but no bounded strategy is configured; preserving the previous snapshot")
    if config.pagination.kind != "none" and _has_pagination_marker(html) and not pagination_exhausted:
        raise RuntimeError("pagination was not exhausted; preserving the previous snapshot")
    required_products = config.minimum_products if minimum_products is None else minimum_products
    if len(products) < required_products:
        if not products:
            raise BorkedVendorError("vendor returned zero product links")
        raise RuntimeError(f"only {len(products)} products parsed; minimum is {required_products}")
    if any(not item.source_id or not item.name or not item.link for item in products):
        raise RuntimeError("a parsed product is missing a required identity field")
    if pages_fetched > config.pagination.max_pages:
        raise RuntimeError("pagination exceeded the configured page bound")


def fixture_for(config: VendorConfig, category: str) -> str:
    return Path(__file__).parents[1].joinpath("scrapers", config.key, config.fixture_name).read_text(encoding="utf-8")


class ValidationRepository(ProductRepository):
    """Read-only lease used by live validation; it never opens a database."""

    def __init__(self) -> None:
        self._generation = 0

    def start_run(self, vendor: str) -> RunLease:
        del vendor
        self._generation += 1
        return RunLease(run_id=f"validation-{self._generation}", generation=self._generation)

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None, enrichment: EnrichmentResult | None = None) -> tuple[int, int]:
        del vendor, products, complete, lease, enrichment
        return 0, 0


def _response(client: HttpClient, url: str) -> HttpResponse:
    return client.get_response(url)


def _public_api_headers(client: HttpClient, config: VendorConfig, api_listing: ApiListingSpec, source_url: str) -> dict[str, str]:
    """Bootstrap the vendor platform's short-lived public API token.

    WebX pages expose this token to every public browser visitor. It is fetched
    per invocation and never persisted in the scraper environment or database.
    """

    if not api_listing.bootstrap_endpoint:
        return {"Referer": source_url, "Origin": f"{urlparse(source_url).scheme}://{urlparse(source_url).netloc}"}
    website_host = (urlparse(config.website_url).hostname or "").removeprefix("www.")
    bootstrap_url = f"{api_listing.bootstrap_endpoint}?{urlencode({'Domain': website_host, 'WebThemeID': '0'})}"
    response = client.get_response(bootstrap_url, headers={"Accept": "application/json", "X-User-IP": "0.0.0.0"})
    validate_api_response(response, [], config, api_listing.bootstrap_endpoint, minimum_products=0)
    try:
        payload = json.loads(response.body)
    except json.JSONDecodeError as error:
        raise RuntimeError("vendor API bootstrap returned invalid JSON") from error
    tokens = payload.get("tokens") if isinstance(payload, dict) else None
    access_token = tokens.get("accessToken") if isinstance(tokens, dict) else None
    if not isinstance(access_token, str) or not access_token.strip():
        raise RuntimeError("vendor API bootstrap did not return an access token")
    origin = f"{urlparse(source_url).scheme}://{urlparse(source_url).netloc}"
    return {
        "Accept": "application/json",
        "Authorization": f"Bearer {access_token}",
        "Origin": origin,
        "Referer": f"{origin}/",
        "X-User-IP": "0.0.0.0",
    }


def run_vendor(
    config: VendorConfig,
    event: dict[str, Any] | None = None,
    context: Any | None = None,
    *,
    http_client: HttpClient | None = None,
    repository: ProductRepository | None = None,
) -> dict[str, Any]:
    del context
    payload = event or {}
    dry_run = bool(payload.get("dry_run", False))
    validate_only = bool(payload.get("validate_only", False))
    requested_category = payload.get("category")
    # A scheduled Lambda event is commonly `{}`. Treat that as a complete
    # vendor snapshot so a forgotten category field cannot publish only CPUs
    # and silently omit the other configured catalogues.
    category_value = str(requested_category or "all")
    if not dry_run and not validate_only and category_value != "all":
        return ScraperResult(
            vendor=config.key,
            status="failed",
            validation="failed",
            errors=[{"kind": "PartialSnapshotRejected", "message": "Persisted runs must use category=all"}],
        ).finish()
    if category_value == "all":
        categories = list(config.category_urls)
    elif category_value in config.category_urls:
        categories = [category_value]
    else:
        if requested_category:
            return ScraperResult(vendor=config.key, status="failed", validation="failed", errors=[{"kind": "UnsupportedCategory", "message": f"{config.key} does not support {category_value}"}]).finish()
        categories = [next(iter(config.category_urls))]
    result = ScraperResult(vendor=config.key, status="running")
    client = http_client or (
        FixtureHttpClient({config.category_urls[item]: fixture_for(config, item) for item in categories})
        if dry_run
        else UrllibHttpClient()
    )
    target_repository = repository or (ValidationRepository() if validate_only else repository_for(config.key, config.display_name, config.website_url, dry_run))
    lease: RunLease | None = None
    try:
        lease = target_repository.start_run(config.key)
        all_products: dict[str, ScrapedProduct] = {}
        used_api_listing = bool(config.api_listing and not dry_run)
        pagination_exhausted = True

        def fetch_category(category: str) -> None:
            """Fetch one category into the shared snapshot for this vendor.

            A vendor invocation may cover several categories. Keeping the
            fetches inside one lease is important: the repository replaces a
            vendor snapshot atomically, so separate category invocations
            would otherwise hide the products written by the previous one.
            """

            nonlocal pagination_exhausted
            source_url = config.category_urls[category]
            if used_api_listing:
                assert config.api_listing is not None
                api_listing = config.api_listing
                category_id = api_listing.category_ids.get(category)
                if not category_id:
                    raise RuntimeError(f"no listing API category ID configured for {config.key}/{category}")
                api_headers = _public_api_headers(client, config, api_listing, source_url)
                page = 1
                category_products: dict[str, ScrapedProduct] = {}
                total_records: int | None = None
                while True:
                    start_row = ((page - 1) * api_listing.page_size) + 1
                    request_payload = {
                        "keyword": "",
                        "categoryID": category_id,
                        "collectionID": "0",
                        "brands": "",
                        "variants": "",
                        "searchFields": "",
                        "priceRange": "",
                        "sortBy": api_listing.sort_by,
                        "startRow": str(start_row),
                        "results": str(api_listing.page_size),
                        "stockStatus": "",
                    }
                    response = client.post_json(api_listing.endpoint, request_payload, headers=api_headers)
                    page_products, page_total = parse_api_listing(response, config, category, source_url)
                    validate_api_response(
                        response,
                        page_products,
                        config,
                        api_listing.endpoint,
                        minimum_products=config.minimum_products if page == 1 else 0,
                    )
                    result.pages_fetched += 1
                    total_records = page_total if page_total is not None else total_records
                    before = len(category_products)
                    category_products.update({item.source_id: item for item in page_products})
                    new_count = len(category_products) - before
                    if page == 1 and not page_products:
                        raise BorkedVendorError(f"vendor returned zero product links for {category}")
                    if total_records is not None and len(category_products) >= total_records:
                        break
                    if not page_products or new_count == 0:
                        if total_records is not None and len(category_products) < total_records:
                            raise RuntimeError(f"listing API ended before totalRecords was fetched for {category}")
                        break
                    if page >= api_listing.max_pages:
                        raise RuntimeError(f"listing API pagination exceeded the configured page bound for {category}")
                    page += 1
                if total_records is not None and len(category_products) < total_records:
                    raise RuntimeError(f"listing API parsed {len(category_products)} of {total_records} reported products for {category}")
                all_products.update(category_products)
                return

            pagination = PaginationSpec() if dry_run else config.pagination
            page = 1
            category_products: dict[str, ScrapedProduct] = {}
            last_html = ""
            last_response: HttpResponse | None = None
            category_exhausted = False
            category_pages = 0
            while True:
                page_url = pagination.url_for(source_url, page)
                response = _response(client, page_url)
                if response.status == 404 and page > 1 and pagination.stop_on_404:
                    category_exhausted = True
                    break
                page_products = parse_listing_page(response.body, config, category, page_url)
                if page > 1:
                    # Later pages may legitimately contain a short final page
                    # (or no records at all). The minimum is a category-level
                    # guard applied after pagination, not a per-page count.
                    validate_listing_response(response.body, page_products, config, response, pages_fetched=page, pagination_exhausted=True, minimum_products=0)
                else:
                    validate_listing_response(response.body, page_products, config, response, pages_fetched=page, pagination_exhausted=True)
                result.pages_fetched += 1
                category_pages += 1
                last_html = response.body
                last_response = response
                before = len(category_products)
                category_products.update({item.source_id: item for item in page_products})
                new_count = len(category_products) - before
                if pagination.kind == "none":
                    category_exhausted = True
                    break
                if page == 1 and not _has_pagination_marker(response.body):
                    category_exhausted = True
                    break
                if page > 1 and (not page_products or new_count == 0):
                    category_exhausted = True
                    break
                if page >= pagination.max_pages:
                    raise RuntimeError(f"pagination exceeded the configured page bound for {category}")
                page += 1
            if not category_exhausted:
                raise RuntimeError(f"pagination was not exhausted for {category}")
            products = list(category_products.values())
            validate_listing_response(last_html, products, config, last_response, pages_fetched=category_pages, pagination_exhausted=True)
            all_products.update(category_products)

        empty_categories: list[str] = []
        for category in categories:
            try:
                fetch_category(category)
            except BorkedVendorError:
                empty_categories.append(category)
        if empty_categories:
            if not all_products:
                raise BorkedVendorError("vendor returned zero product links")
            raise RuntimeError(
                f"zero product links for configured categories: {', '.join(empty_categories)}; preserving the previous snapshot"
            )
        products = list(all_products.values())
        malformed = [product for product in products if invalid_product_title(product.name)]
        if malformed:
            products = [product for product in products if not invalid_product_title(product.name)]
            result.records_rejected += len(malformed)
            if len(products) < config.minimum_products:
                raise RuntimeError(
                    f"only {len(products)} valid products remained after rejecting {len(malformed)} malformed titles; preserving the previous snapshot"
                )
        result.pagination_exhausted = pagination_exhausted
        if used_api_listing:
            if len(products) < config.minimum_products:
                if not products:
                    raise BorkedVendorError("vendor returned zero product links")
                raise RuntimeError(f"only {len(products)} products parsed; minimum is {config.minimum_products}")
            if any(not item.source_id or not item.name or not item.link for item in products):
                raise RuntimeError("a parsed product is missing a required identity field")
        result.items_scraped = len(products)
        result.validation = "passed"
        if validate_only:
            result.status = "succeeded"
            return result.finish()
        new_products = target_repository.products_requiring_enrichment(config.key, products)
        enrichment = (
            enrich_products(new_products, target_repository.normalization_candidates(new_products))
            if new_products
            else EnrichmentResult("not_needed", None, [])
        )
        result.enrichment_status = (
            "invalid"
            if enrichment.status == "succeeded"
            and any(not trusted_suggestion(item) for item in enrichment.items)
            else enrichment.status
        )
        result.enrichment_model = enrichment.model
        result.enrichment_items = len(enrichment.items)
        try:
            target_repository.record_enrichment(config.key, enrichment, len(new_products))
        except Exception as enrichment_error:
            result.errors.append({"kind": type(enrichment_error).__name__, "message": f"enrichment audit write: {enrichment_error}"[:500]})
        inserted, updated = target_repository.save_run(config.key, products, complete=True, lease=lease, enrichment=enrichment)
        result.status = "succeeded"
        result.items_inserted = inserted
        result.items_updated = updated
    except BorkedVendorError as error:
        result.status = "borked"
        result.validation = "failed"
        result.errors.append({"kind": type(error).__name__, "message": str(error)[:500]})
        if not validate_only:
            target_repository.mark_borked(config.key, lease, str(error))
    except SupersededRunError as error:
        result.status = "failed"
        result.validation = "failed"
        result.errors.append({"kind": type(error).__name__, "message": str(error)[:500]})
    except Exception as error:
        result.status = "failed"
        result.validation = "failed"
        result.errors.append({"kind": type(error).__name__, "message": str(error)[:500]})
        if not validate_only:
            try:
                target_repository.save_run(config.key, [], complete=False, lease=lease)
            except Exception as repository_error:
                result.errors.append({"kind": type(repository_error).__name__, "message": f"failure status write: {repository_error}"[:500]})
    return result.finish()
