#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
#
# Clean up orphaned git worktrees and leftover .weighin-worktree-* directories.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Error: $ROOT is not inside a git work tree." >&2
  exit 1
fi

git worktree prune

removed=0
shopt -s nullglob
for dir in "$ROOT"/.weighin-worktree-*; do
  if [ -d "$dir" ] && [ ! -L "$dir" ]; then
    echo "Removing leftover worktree directory: $dir"
    rm -rf -- "$dir"
    removed=$((removed + 1))
  fi
done
shopt -u nullglob

if [ "$removed" -gt 0 ]; then
  git worktree prune
  echo "Removed $removed leftover .weighin-worktree-* directorie(s)."
else
  echo "No leftover .weighin-worktree-* directories found."
fi
