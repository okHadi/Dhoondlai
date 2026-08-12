from __future__ import annotations

import argparse
import importlib
import json
from typing import Any

VENDORS = ["junaidtech", "rbtechngames", "techmatched", "walistech", "buyerspk", "connect2aryans"]


def handler_for(vendor: str) -> Any:
    return importlib.import_module(f"scrapers.{vendor}.handler").run


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a Dhoondlai vendor scraper locally")
    parser.add_argument("--vendor", required=True, choices=[*VENDORS, "all"])
    parser.add_argument("--category", default="processors", help="Category key or all supported categories for this vendor")
    parser.add_argument("--dry-run", action="store_true", help="Use checked-in fixtures and no network")
    parser.add_argument("--validate-only", action="store_true", help="Fetch live pages without writing products or run state")
    parser.add_argument("--allow-failures", action="store_true", help="Print validation failures without exiting non-zero")
    args = parser.parse_args()
    vendors = VENDORS if args.vendor == "all" else [args.vendor]
    event = {"category": args.category, "dry_run": args.dry_run, "validate_only": args.validate_only}
    results = []
    for vendor in vendors:
        result = handler_for(vendor)(event, {})
        results.append(result)
        print(json.dumps(result, sort_keys=True), flush=True)
    if any(result["status"] != "succeeded" for result in results) and not args.allow_failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
