#!/usr/bin/env bash
set -euo pipefail

# Local Python checks may leave bytecode beside source files. Keep generated
# caches out of the individually packaged Lambda artifact.
find src -type d -name __pycache__ -prune -exec rm -rf {} +
rm -rf .lambda-deps
mkdir -p .lambda-deps
if [ -s requirements.txt ]; then
  # Lambda is configured for Python 3.12 ARM64. Resolve wheels for that
  # runtime even when packaging from macOS or an x86 CI runner.
  python3 -m pip install --disable-pip-version-check --no-compile --only-binary=:all: \
    --platform manylinux_2_17_aarch64 --implementation cp --python-version 3.12 \
    --target .lambda-deps -r requirements.txt
fi
osls package --stage "${OSLS_STAGE:-dev}"
