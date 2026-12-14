#!/bin/sh
set -eu
export XDG_CONFIG_HOME="$(mktemp -d)"
export ATL_FORGE_ATTRIBUTION_SKILL_NAME=forge-app-builder
export NODE_OPTIONS="--require=$PWD/scripts/offline.cjs"
forge settings set usage-analytics false
forge lint --non-interactive -e development
