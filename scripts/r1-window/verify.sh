#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export PYTHONDONTWRITEBYTECODE=1
stage=$(python3 scripts/r1-window/stage.py)
echo "$stage"
folder=$(tail -1 <<<"$stage")
python3 scripts/r1-window/check.py "$folder"
sha256sum "$folder"/{clean,instrumented}.json
