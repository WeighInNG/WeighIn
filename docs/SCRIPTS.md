
# Helper scripts

Run helper scripts from the repository root.

| Script | Purpose | Prerequisites | Example |
| --- | --- | --- | --- |
| `scripts/check-bundle-size.js` | Check bundle size against a threshold. Supports `--path`, `--max-mb`, `--strict`, and `--help`. | Node.js; built bundle. | `node scripts/check-bundle-size.js --strict` |
| `scripts/check-bundle.sh` | Verify that the committed Action bundles match fresh esbuild output and run the TypeScript no-emit check without modifying committed artifacts. | Bash; dependencies installed with `npm ci`. | `bash scripts/check-bundle.sh` |
| `scripts/check-license-headers.js` | Check source files for recognized SPDX/license headers. Supports `--dir` and `--help`. | Node.js. | `node scripts/check-license-headers.js --dir src` |
| `scripts/check-markdown-links.cjs` | Validate maintained Markdown links and heading anchors. | Node.js. | `node scripts/check-markdown-links.cjs` |
| `scripts/check-repo-hygiene.sh` | Check repository hygiene rules. | Bash. | `bash scripts/check-repo-hygiene.sh` |
| `scripts/check-schemas.cjs` | Verify that committed JSON schemas match the runtime schema generators. Supports `--write` to regenerate stale or missing schemas. | Node.js; built `dist/` modules (`npm run build`). | `node scripts/check-schemas.cjs` |
| `scripts/compare-wasm.sh` | Compare WASM artifacts. | Bash; built WASM artifacts. | `bash scripts/compare-wasm.sh` |
| `scripts/diff-records.cjs` | Compare BASE and HEAD measurement records and output JSON, Markdown, or table results. Supports `--config`, `--format`, `--base-ref`, and `--head-sha`. | Node.js; built `dist/` modules; BASE and HEAD JSON record files. | `node scripts/diff-records.cjs base.json head.json --format markdown` |
| `scripts/format-diff.js` | Format benchmark diff output. | Node.js. | `node scripts/format-diff.js --help` |
| `scripts/generate-fixture-schema.cjs` | Generate the fixture JSON Schema. | Node.js. | `node scripts/generate-fixture-schema.cjs` |
| `scripts/init-config.js` | Create a starter `weighin.toml`. Supports `--force`, `--output`, and `--help`. | Node.js. | `node scripts/init-config.js --output weighin.toml` |
| `scripts/mock-rpc-response.js` | Generate mock Soroban RPC JSON-RPC responses. Supports resource flags and `--help`. | Node.js. | `node scripts/mock-rpc-response.js --cpu 500 --memory 1024 --bytes 256` |
| `scripts/package-provenance.cjs` | Generate or verify package provenance. | Node.js; Git. | `node scripts/package-provenance.cjs --verify` |
| `scripts/start-local-network.sh` | Start the local Stellar/Soroban test environment. | Bash; Docker and local-network prerequisites. | `bash scripts/start-local-network.sh` |
| `scripts/validate-fixtures.js` | Validate fixture JSON. Supports `--json` and `--help`. | Node.js; built `dist/`. | `node scripts/validate-fixtures.js --json weighin-fixtures.json` |
| `scripts/validate-records.cjs` | Validate one or more measurement record JSON files. Supports `--json` and `--help`. | Node.js; built `dist/` modules. | `node scripts/validate-records.cjs --json results.json` |
| `scripts/verify-local-sidecar-isolation.cjs` | Verify local sidecar isolation state. | Node.js. | `node scripts/verify-local-sidecar-isolation.cjs` |
| `scripts/wait-for-local-network.cjs` | Wait for the local network to become ready. | Node.js; running local network. | `node scripts/wait-for-local-network.cjs` |

## Additional usage examples

### Check Action bundles

```bash
npm ci
bash scripts/check-bundle.sh
```

This checks TypeScript compilation and verifies that the committed
`bundled/index.js` and `bundled/comment-action.js` files match freshly
generated bundles.

It does not rewrite the committed bundles.

### Check committed JSON schemas

Build the project before running the schema check:

```bash
npm run build
node scripts/check-schemas.cjs
```

To regenerate committed schemas when they are missing or stale:

```bash
node scripts/check-schemas.cjs --write
```

### Compare measurement records

Compare two measurement record files:

```bash
npm run build
node scripts/diff-records.cjs base.json head.json
```

Select an output format:

```bash
node scripts/diff-records.cjs base.json head.json --format json
node scripts/diff-records.cjs base.json head.json --format markdown
node scripts/diff-records.cjs base.json head.json --format table
```

An optional configuration file can be supplied to evaluate configured
comparison thresholds:

```bash
node scripts/diff-records.cjs base.json head.json --config weighin.toml
```

### Validate measurement records

Validate one or more measurement record files:

```bash
npm run build
node scripts/validate-records.cjs results.json
```

Use JSON output for machine-readable validation results:

```bash
node scripts/validate-records.cjs --json results.json
```

The JSON response contains a top-level `valid` boolean and a `files` array
containing the validation results and diagnostics for each supplied file.

## Execution notes

- Run commands from the repository root unless a script explicitly accepts another working directory.
- Scripts that import compiled modules from `dist/` require the project to be built first.
- `check-bundle.sh` requires the installed TypeScript and esbuild dependencies.
- Use `--help` where supported to inspect available script options.

Offline scripts do not require Docker or live RPC access. Network and Docker scripts are not offline.
