#!/usr/bin/env bash
set -euo pipefail

bash scripts/package.sh
artifact_dir="$(mktemp -d)"
trap 'rm -rf "$artifact_dir"' EXIT

for vendor in junaidtech rbtechngames techmatched walistech buyerspk connect2aryans; do
  archive=".serverless/dhoondlai-scrapers-${vendor}.zip"
  if [ ! -f "$archive" ]; then
    archive=".serverless/${vendor}.zip"
  fi
  unzip -q "$archive" -d "$artifact_dir/$vendor"
  test -f "$artifact_dir/$vendor/.lambda-deps/psycopg/__init__.py"
  VENDOR="$vendor" PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$artifact_dir/$vendor/src" python3 - <<'PY'
import importlib, os
vendor = os.environ["VENDOR"]
result = importlib.import_module(f"scrapers.{vendor}.handler").run({"dry_run": True}, {})
assert result["status"] == "succeeded", result
assert result["items_scraped"] > 0, result
print(f"artifact smoke: {vendor} succeeded ({result['items_scraped']})")
PY
done
