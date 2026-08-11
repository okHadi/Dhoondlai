#!/usr/bin/env bash
set -euo pipefail

bash scripts/package.sh
artifact_dir="$(mktemp -d)"
trap 'rm -rf "$artifact_dir"' EXIT

unzip -q .serverless/example.zip -d "$artifact_dir"
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$artifact_dir" python3 - <<'PY'
from src.scrapers.example.handler import run

result = run({"dry_run": True}, {})
assert result["status"] == "succeeded", result
assert result["items_scraped"] == 1, result
assert result["errors"] == [], result
print("artifact smoke: succeeded", result["items_scraped"])
PY
