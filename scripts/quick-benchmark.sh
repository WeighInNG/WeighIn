#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

RPC_HOST="${WEIGHIN_RPC_HOST:-127.0.0.1}"
RPC_PORT="${WEIGHIN_RPC_PORT:-8000}"
FIXTURES_FILE="${WEIGHIN_FIXTURES:-weighin-fixtures.json}"
CONFIG_FILE="${WEIGHIN_CONFIG:-weighin.toml}"

if [[ -n "${NO_COLOR:-}" ]]; then
  CYAN=""
  GREEN=""
  YELLOW=""
  RED=""
  BOLD=""
  RESET=""
else
  CYAN=$'\033[0;36m'
  GREEN=$'\033[0;32m'
  YELLOW=$'\033[0;33m'
  RED=$'\033[0;31m'
  BOLD=$'\033[1m'
  RESET=$'\033[0m'
fi

print_banner() {
  printf '%s%s============================================================%s\n' "${CYAN}" "${BOLD}" "${RESET}"
  printf '%s%s  WeighIn Quick Benchmark%s\n' "${CYAN}" "${BOLD}" "${RESET}"
  printf '%s  RPC: http://%s:%s | Fixtures: %s | Config: %s%s\n' \
    "${CYAN}" "${RPC_HOST}" "${RPC_PORT}" "${FIXTURES_FILE}" "${CONFIG_FILE}" "${RESET}"
  printf '%s%s============================================================%s\n' "${CYAN}" "${BOLD}" "${RESET}"
}

check_rpc_port() {
  printf '%s[1/3]%s Checking local Soroban RPC at %s:%s...\n' "${YELLOW}" "${RESET}" "${RPC_HOST}" "${RPC_PORT}"
  if node -e '
    const net = require("node:net");
    const host = process.argv[1];
    const port = Number(process.argv[2]);
    const socket = net.createConnection({ host, port });
    socket.setTimeout(2000);
    socket.on("connect", () => { socket.destroy(); process.exit(0); });
    socket.on("timeout", () => { socket.destroy(); process.exit(1); });
    socket.on("error", () => { process.exit(1); });
  ' "${RPC_HOST}" "${RPC_PORT}"; then
    printf '%s[OK]%s Local RPC port %s is listening.\n' "${GREEN}" "${RESET}" "${RPC_PORT}"
  else
    printf '%s[ERROR]%s Local Soroban RPC is not listening on %s:%s.\n' "${RED}" "${RESET}" "${RPC_HOST}" "${RPC_PORT}" >&2
    printf 'Start a Stellar Quickstart container first, for example:\n' >&2
    printf '  docker run --rm -p %s:8000 stellar/quickstart:testing --local --enable-soroban-rpc\n' "${RPC_PORT}" >&2
    exit 1
  fi
}

run_build() {
  printf '%s[2/3]%s Building WeighIn (npm run build)...\n' "${YELLOW}" "${RESET}"
  if [[ -n "${WEIGHIN_BUILD_CMD:-}" ]]; then
    eval "${WEIGHIN_BUILD_CMD}"
  else
    npm run build
  fi
  printf '%s[OK]%s Build complete.\n' "${GREEN}" "${RESET}"
}

run_benchmark() {
  printf '%s[3/3]%s Running WeighIn CLI benchmark...\n' "${YELLOW}" "${RESET}"
  if [[ -n "${WEIGHIN_CLI_CMD:-}" ]]; then
    eval "${WEIGHIN_CLI_CMD} --fixtures \"${FIXTURES_FILE}\" --config \"${CONFIG_FILE}\" \"\$@\""
  else
    node dist/cli.js --fixtures "${FIXTURES_FILE}" --config "${CONFIG_FILE}" "$@"
  fi
  printf '%s[OK]%s Quick benchmark finished.\n' "${GREEN}" "${RESET}"
}

cd "${REPO_ROOT}"
print_banner
check_rpc_port
run_build
run_benchmark "$@"
