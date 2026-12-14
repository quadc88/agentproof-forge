#!/bin/bash
# One isolated local Codex profile per operator. Never put callbacks in Git.
set -euo pipefail
umask 077
case "${1:-}" in a|b) ;; *) echo 'Usage: bash scripts/probe-login.sh a|b [--check|--sdk|--preflight]' >&2; exit 2;; esac
case "${2:-}" in
  --sdk|--preflight)
    args=("$1")
    if [[ "$2" == --preflight ]]; then args+=(--preflight); fi
    exec node "$(dirname "$0")/oauth/login.mjs" "${args[@]}" ;;
  --check|'') ;;
  *) echo 'Unknown option' >&2; exit 2 ;;
esac
name="agentproof-$1"
export CODEX_HOME="$HOME/.agentproof-probe/$name"
mkdir -p "$CODEX_HOME"
profile=$(cat <<TOML
[mcp_servers.$name]
url = "https://mcp.atlassian.com/forge/61cdba7c-53d4-4e32-b9e0-f3a98f3adf4b"
scopes = ["read:jira-work"]
TOML
)
if [[ -e "$CODEX_HOME/config.toml" ]]; then
  [[ "$(cat "$CODEX_HOME/config.toml")" == "$profile" ]] || { echo 'Profile mismatch. Stopping.' >&2; exit 1; }
else
  printf '%s\n' "$profile" > "$CODEX_HOME/config.toml"
fi
if [[ "${2:-}" == --check ]]; then
  exec codex mcp get "$name"
fi
exec codex mcp login "$name" --no-browser --oauth-client-registration dcr --scopes read:jira-work
