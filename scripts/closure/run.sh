#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ ${1:-} == --authorized ]] || exit 2
exec flock -n "$HOME/.config/agentproof/closure.lock" timeout --kill-after=5s 1200s env CLOSURE_LOCK=held node scripts/closure/runner.mjs --authorized
