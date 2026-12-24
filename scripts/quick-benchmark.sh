#!/usr/bin/env bash
# One-step local benchmark: verify the local Stellar RPC (Docker Quickstart)
# is listening, build WeighIn, then run it against the repo fixtures/config.
#
# Usage: scripts/quick-benchmark.sh
# The RPC port defaults to 8000 and can be overridden for testing with
# WEIGHIN_RPC_PORT.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PORT="${WEIGHIN_RPC_PORT:-8000}"

# Colored status banner (disabled when output is not a terminal or NO_COLOR
# is set, so logs stay readable).
if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  GREEN=$'\033[1;32m'
  RED=$'\033[1;31m'
  CYAN=$'\033[1;36m'
  RESET=$'\033[0m'
else
  GREEN=""
  RED=""
  CYAN=""
  RESET=""
fi

banner() {
  local color="$1"
  local message="$2"
  printf '%s============================================================%s\n' "$color" "$RESET"
  printf '%s  %s%s\n' "$color" "$message" "$RESET"
  printf '%s============================================================%s\n' "$color" "$RESET"
}

if [[ ! "$PORT" =~ ^[1-9][0-9]{0,4}$ ]] || ((PORT > 65535)); then
  banner "$RED" "WeighIn quick benchmark: invalid WEIGHIN_RPC_PORT '$PORT'" >&2
  exit 2
fi

banner "$CYAN" "WeighIn quick benchmark"

# 1. Verify the local RPC port is listening (Docker Quickstart container).
echo "Checking local RPC port ${PORT}..."
if ! (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then
  banner "$RED" "Local RPC port ${PORT} is not listening" >&2
  echo "Start the local network first, for example:" >&2
  echo "  bash scripts/start-local-network.sh" >&2
  exit 1
fi
echo "Local RPC port ${PORT} is listening."

# 2. Build WeighIn.
echo "Building WeighIn (npm run build)..."
if ! npm run build; then
  banner "$RED" "WeighIn quick benchmark: build failed" >&2
  exit 1
fi

# 3. Invoke WeighIn locally against the repo fixtures and config.
echo "Running WeighIn against weighin-fixtures.json..."
if ! node dist/cli.js --fixtures weighin-fixtures.json --config weighin.toml; then
  banner "$RED" "WeighIn quick benchmark: benchmark run failed" >&2
  exit 1
fi

banner "$GREEN" "WeighIn quick benchmark complete"
