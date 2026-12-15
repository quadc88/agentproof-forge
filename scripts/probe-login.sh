#!/bin/bash
# SDK only. Run sequentially so one loopback-only port works over SSH.
set -euo pipefail
umask 077
cd "$(dirname "$0")/oauth"
case "${1:-both}" in
  a|b) users=("$1") ;;
  both) users=(a b) ;;
  *) echo 'Usage: bash scripts/probe-login.sh [a|b|both] [--preflight|--manual|--sdk]' >&2; exit 2 ;;
esac
case "${2:-}" in
  --preflight) options=(--preflight) ;;
  ''|--manual) options=(--manual) ;;
  --sdk) options=() ;;
  *) exit 2 ;;
esac
if [[ ! -f node_modules/@modelcontextprotocol/sdk/package.json ]]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
for user in "${users[@]}"; do
  node login.mjs "$user" "${options[@]}"
done
if [[ ${1:-both} == both && ${2:-} != --preflight ]]; then
  node --input-type=module -e "import {verify} from './verify.mjs';verify().catch(()=>{console.error('Stopped during read-only profile verification. Keep sessions private.');process.exitCode=1})"
fi
