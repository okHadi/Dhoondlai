#!/usr/bin/env bash
set -euo pipefail

# Local Python checks may leave bytecode beside source files. Keep generated
# caches out of the individually packaged Lambda artifact.
find src -type d -name __pycache__ -prune -exec rm -rf {} +
osls package
