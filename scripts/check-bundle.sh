#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f node_modules/typescript/bin/tsc || ! -f node_modules/esbuild/bin/esbuild ]]; then
  echo "Error: build dependencies are missing. Run 'npm ci' first." >&2
  exit 1
fi

temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/weighin-bundle.XXXXXX")"
trap 'rm -rf -- "$temp_dir"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

node node_modules/typescript/bin/tsc --noEmit

# Match the Action entry points and esbuild settings in npm run bundle, without
# rewriting dist/, the checked-in bundles, schemas, or package provenance.
node node_modules/esbuild/bin/esbuild src/action.ts \
  --bundle --platform=node --target=node20 --format=cjs \
  --outfile="$temp_dir/index.js"
node node_modules/esbuild/bin/esbuild src/comment-action.ts \
  --bundle --platform=node --target=node20 --format=cjs \
  --outfile="$temp_dir/comment-action.js"

stale=0
for bundle in index.js comment-action.js; do
  if [[ ! -f "bundled/$bundle" ]]; then
    echo "Error: bundled/$bundle is missing." >&2
    stale=1
  elif ! cmp -s -- "$temp_dir/$bundle" "bundled/$bundle"; then
    echo "Error: bundled/$bundle is out of date." >&2
    stale=1
  fi
done

if [[ "$stale" -ne 0 ]]; then
  echo "Run 'npm run bundle' and commit the updated bundle files." >&2
  exit 1
fi

echo "Action bundles are up to date."
