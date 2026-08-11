from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass(frozen=True)
class ScrapedProduct:
    source_id: str
    name: str
    vendor: str
    current_price: float | None
    currency: str | None
    available: bool | None
    link: str

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ScraperResult:
    vendor: str
    status: str
    items_scraped: int = 0
    items_inserted: int = 0
    items_updated: int = 0
    errors: list[dict[str, str]] = field(default_factory=list)
    started_at: str = field(default_factory=utc_now)
    finished_at: str | None = None

    def finish(self) -> dict[str, Any]:
        self.finished_at = utc_now()
        return asdict(self)
