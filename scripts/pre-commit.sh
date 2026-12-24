#!/usr/bin/env bash

# SPDX-License-Identifier: Apache-2.0
#
# Pre-commit verification: typecheck, lint and the test suite.
#
# Each step runs even when an earlier one fails so the whole picture is reported
# in one pass. The script exits 0 only when every step succeeds and 1 otherwise.

set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR" || exit 1

failed=()

run_step() {
  local label="$1"
  shift

  echo "==> ${label}"
  if "$@"; then
    echo "<== ${label}: passed"
  else
    echo "<== ${label}: failed" >&2
    failed+=("${label}")
  fi
}

run_step "npm run typecheck" npm run typecheck
run_step "npm run lint" npm run lint
run_step "npm test" npm test

if [ "${#failed[@]}" -gt 0 ]; then
  echo "Pre-commit checks failed: ${failed[*]}" >&2
  exit 1
fi

echo "Pre-commit checks passed."
exit 0
