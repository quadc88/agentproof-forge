#!/bin/bash
# Start only after current cost, authenticated lint and exact target checks.
set -euo pipefail
cd "$(dirname "$0")/../.."
v=evidence/r1-final
test -s "$v/usage.json"
test -s "$v/intent.json"
test -s "$v/clean-lint.json"
test -s "$v/instrumented-lint.json"
test -s "$v/before-install.json"
test -s "$v/baseline-eligibility.json"
test ! -e "$v/armed.json"
test ! -e "$v/instrumented-intent.json"
test ! -e "$v/shutdown.json"
test ! -e "$v/cost-stop"
test ! -e "$v/stop"
systemd-run --user --quiet --collect --unit=agentproof-r1-restoration \
    --working-directory="$PWD" --setenv=PATH="$PATH" \
    --property=UMask=0077 --property=Restart=on-abnormal \
    --property=RestartSec=2s --property=TimeoutStopSec=470s \
    /usr/bin/python3 -B "$PWD/scripts/r1-closeout/restore.py"
for attempt in {1..20}; do
    if test -s "$v/armed.json"; then
        /usr/bin/python3 -B scripts/r1-closeout/interlock.py
        exit 0
    fi
    sleep 1
done
echo 'No active watchdog confirmed. Do not deploy.' >&2
exit 1
