from __future__ import annotations

import argparse
import json
from typing import Any

from scrapers.example.handler import run as run_example


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a Dhoondlai scraper locally")
    parser.add_argument("--vendor", required=True, choices=["example"])
    parser.add_argument("--dry-run", action="store_true", help="Use checked-in fixtures and no network")
    args = parser.parse_args()

    handlers: dict[str, Any] = {"example": run_example}
    result = handlers[args.vendor]({"dry_run": args.dry_run})
    print(json.dumps(result, indent=2, sort_keys=True))
    if result["status"] != "succeeded":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
