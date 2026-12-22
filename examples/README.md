
# Soroban simulation fixtures

Run these commands from the repository root with the [contributor toolchain](../CONTRIBUTING.md#install)
and a running protocol-28 standalone network. Build the example contracts with
the reference crate's manifest and lockfile in an ignored build directory.

```bash
set -e
for name in storage auth verifier; do
  project="examples/target/fixture-$name"
  mkdir -p "$project/src"
  cp contract/Cargo.toml contract/Cargo.lock "$project/"
  cp "examples/fixture-$name.rs" "$project/src/lib.rs"
  stellar contract build --locked --optimize=true --manifest-path "$project/Cargo.toml"
done
npm run build
node dist/cli.js examples/large-storage-fixture.json --output examples/target/storage-results.json
node dist/cli.js examples/auth-tree-fixture.json --output examples/target/auth-results.json
```

## Large storage reads

The constructor commits sixteen persistent entries, each containing a 2 KiB
value. The fixture compares a one-key control that returns 2,048 with a
sixteen-key read that returns 32,768. Compare `ledger_read_entries` to verify
the larger footprint. Protocol 28 charges live Soroban reads as in-memory
reads, so the 32 KiB payload does not imply 32 KiB of charged disk reads.
Use the input pattern for threshold scenarios and measure charged disk reads
separately with supported classic ledger entries. See
[metric provenance](../docs/metric-provenance.md) for both metric definitions.

## Nested authorization

The approval contract requires the buyer and seller to authorize the root
call. Each party also authorizes two verifier calls, one for review and one
for confirmation of the same order. The verifier address is bound from the
committed dependency deployment. For an integration that needs existing
accounts, replace the two public addresses with distinct funded accounts on
your standalone ledger. WeighIn's simulation records authorization and does
not establish that a production transaction has valid signatures.

## SEP-41 token fixtures

The `sep41-fixtures.json` file provides an example fixture declaration for
measuring resource consumption of a SEP-41 token contract.

The fixture references the following WASM artifact:

```text
target/wasm32v1-none/release/sep41_token.wasm
```

It defines three token operations:

| Invocation | Contract function | Description |
|---|---|---|
| `balance` | `balance` | Reads the token balance of an account. |
| `transfer` | `transfer` | Transfers tokens between two accounts. |
| `approve` | `approve` | Approves a spender to transfer tokens up to a specified amount and expiration ledger. |

Each invocation supplies the arguments required by the corresponding
contract function, including Stellar addresses and integer values.

The fixture can be supplied to the WeighIn CLI after the referenced contract
WASM artifact has been built and is available at the declared path.

Example:

```bash
node dist/cli.js examples/sep41-fixtures.json \
  --output examples/target/sep41-results.json
```

The fixture declaration does not build or deploy the token contract.
Ensure the referenced WASM artifact exists and that a compatible standalone
Stellar RPC endpoint is running before executing the measurement.

See the [CLI reference](../docs/CLI.md) and
[fixture reference](../docs/FIXTURES.md) for additional configuration
and fixture-format information.
