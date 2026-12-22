
# Benchmarking Multi-Contract Interactions

Many Stellar applications are built using multiple Soroban smart contracts.

For example, a decentralized exchange may contain:

- A Factory contract for creating liquidity pools.
- A Pool contract for managing reserves and liquidity.
- A Router contract for coordinating token swaps.
- Token contracts for managing balances and transfers.

Benchmarking these contracts independently may not reveal the complete
resource consumption of an interaction involving multiple contracts.

WeighIn supports multi-contract benchmark configurations within a
single repository using `weighin-fixtures.json`.

This guide demonstrates how to configure and benchmark a simplified
DEX Router and Pool interaction.

## 1. Understanding Multi-Contract Benchmarking

WeighIn supports declaring multiple contracts inside a single fixture.

Each contract can have:

- A stable logical ID.
- Its own WASM artifact path.
- Dependencies on other contracts.
- Setup invocations.
- Measured invocations.

WeighIn deploys configured contracts in dependency order and measures
the declared benchmark invocations.

A contract that calls another contract should declare that dependency
using `depends_on`.

This allows WeighIn to resolve the deployed contract address through
a fixture binding instead of relying on a hardcoded runtime address.

## 2. Example Project Structure

Consider the following simplified DEX repository:

```text
dex-project/
├── contracts/
│   ├── factory/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       └── lib.rs
│   │
│   ├── pool/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       └── lib.rs
│   │
│   ├── router/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       └── lib.rs
│   │
│   ├── token_a/
│   │   └── Cargo.toml
│   │
│   └── token_b/
│       └── Cargo.toml
│
├── weighin-fixtures.json
└── weighin.toml
```

Each contract must have a valid Cargo package and a corresponding
compiled WASM artifact.

The paths in the fixture are relative to the fixture file.

## 3. Configure weighin-fixtures.json

Create `weighin-fixtures.json`:

```json
{
  "id": "dex-benchmark-suite",
  "contracts": [
    {
      "id": "token-a",
      "wasm_path": "contracts/token_a/target/wasm32v1-none/release/token_a.wasm",
      "invocations": [
        {
          "id": "token-a-name",
          "function_name": "name",
          "args": []
        }
      ]
    },
    {
      "id": "token-b",
      "wasm_path": "contracts/token_b/target/wasm32v1-none/release/token_b.wasm",
      "invocations": [
        {
          "id": "token-b-name",
          "function_name": "name",
          "args": []
        }
      ]
    },
    {
      "id": "dex-pool",
      "wasm_path": "contracts/pool/target/wasm32v1-none/release/pool.wasm",
      "depends_on": [
        "token-a",
        "token-b"
      ],
      "invocations": [
        {
          "id": "pool-reserves",
          "function_name": "get_reserves",
          "args": []
        },
        {
          "id": "pool-liquidity",
          "function_name": "total_liquidity",
          "args": []
        }
      ]
    },
    {
      "id": "dex-router",
      "wasm_path": "contracts/router/target/wasm32v1-none/release/router.wasm",
      "depends_on": [
        "dex-pool",
        "token-a",
        "token-b"
      ],
      "invocations": [
        {
          "id": "router-quote",
          "function_name": "get_amount_out",
          "args": [
            {
              "type": "address",
              "binding": {
                "contract": "token-a"
              }
            },
            {
              "type": "address",
              "binding": {
                "contract": "token-b"
              }
            },
            {
              "type": "i128",
              "value": "1000000"
            }
          ]
        }
      ]
    }
  ]
}
```

The example assumes that the contracts expose the illustrative methods
and argument types shown above.

Replace function names, arguments and artifact paths with those
supported by your actual contract implementations.

### Understanding the configuration

The `id` field identifies each logical contract.

The `wasm_path` field identifies the contract's compiled WASM artifact.

The `depends_on` field declares which other contracts must be deployed
before the current contract.

The `invocations` array contains the functions that WeighIn should
benchmark.

The `binding` field resolves a dependency's deployed contract address.

This avoids hardcoding deployment addresses that may differ between
BASE and HEAD revisions.

### Deployment order

For the example above, the dependencies are deployed before the
contracts that depend on them.

A valid deployment order is:

1. Token A.
2. Token B.
3. DEX Pool.
4. DEX Router.

WeighIn validates dependency declarations before performing deployment.

Unknown dependencies, duplicate IDs, self-dependencies and dependency
cycles are rejected.

A failed prerequisite also prevents its dependent contracts from
being measured.

## 4. Understanding Contract-to-Contract Calls

Consider a Router that calls a Pool contract to calculate a swap quote.

Conceptually:

```text
User
  |
  v
DEX Router
  |
  v
DEX Pool
  |
  +---- Token A
  |
  +---- Token B
  |
  v
Calculated Swap Result
```

The Router is responsible for coordinating the operation, while the
Pool performs its liquidity and pricing calculations.

When benchmarking this interaction, the measured invocation should
represent the actual Router entry point.

For example:

```json
{
  "id": "router-quote",
  "function_name": "get_amount_out",
  "args": [
    {
      "type": "address",
      "binding": {
        "contract": "token-a"
      }
    },
    {
      "type": "address",
      "binding": {
        "contract": "token-b"
      }
    },
    {
      "type": "i128",
      "value": "1000000"
    }
  ]
}
```

The router contract must actually use the supplied addresses and invoke
the intended pool or token interactions for the benchmark to represent
that execution path.

Declaring a dependency does not automatically cause WeighIn to invoke
every dependency.

The contract's own implementation determines which cross-contract
calls take place.

## 5. Configure Per-Function Thresholds in weighin.toml

Create or update `weighin.toml`:

```toml
[thresholds.functions.get_amount_out]
cpu_instructions = "allow_5_percent_increase"
memory_bytes = "allow_10_percent_increase"
ledger_write_entries = "strict_zero_tolerance"

[thresholds.functions.get_reserves]
cpu_instructions = "allow_5_percent_increase"
memory_bytes = "allow_5_percent_increase"

[thresholds.functions.total_liquidity]
cpu_instructions = "allow_5_percent_increase"
memory_bytes = "allow_5_percent_increase"
```

WeighIn applies function-specific threshold rules to matching function
names across configured contracts.

Important: the current configuration schema scopes these rules by
function name, not by contract ID.

If different contracts expose methods with the same function name,
the same function-specific rules apply to those matching functions.

Use distinct function names when different policies are required.

### Absolute resource limits

You can also configure absolute resource budgets:

```toml
[limits.functions.get_amount_out]
cpu_instructions = 10000000
memory_bytes = 16000000

[limits.functions.get_reserves]
cpu_instructions = 5000000
```

These are illustrative project budgets, not universal Soroban network
limits.

Choose appropriate values from repeatable measurements and the
resource limits of the target network.

See [CONFIGURATION.md](CONFIGURATION.md) for the complete configuration
reference.

## 6. Run Multi-Contract Benchmarks

The GitHub Action builds the configured contracts and measures the
declared invocations for both BASE and HEAD.

A typical workflow step is:

```yaml
- name: Run WeighIn
  uses: WeighInNG/WeighIn@<REVIEWED_COMMIT_SHA>
  with:
    fixtures-path: weighin-fixtures.json
    config-path: weighin.toml
    rpc-url: http://localhost:8000/rpc
    report-path: weighin-report.md
```

For the full network and toolchain provisioning requirements, follow
the main repository workflow:

[.github/workflows/weighin.yml](../.github/workflows/weighin.yml)

## 7. Understanding Multi-Contract Reports

WeighIn groups benchmark results by logical contract.

A report can contain sections similar to:

```markdown
### Contract `id:dex-pool`

#### `get_reserves`

| Metric | Base | Head | Delta |
|---|---:|---:|---:|
| CPU Instructions | 150000 | 155000 | +5000 |
| Memory Bytes | 50000 | 52000 | +2000 |

#### `total_liquidity`

| Metric | Base | Head | Delta |
|---|---:|---:|---:|
| CPU Instructions | 90000 | 92000 | +2000 |

### Contract `id:dex-router`

#### `get_amount_out`

| Metric | Base | Head | Delta |
|---|---:|---:|---:|
| CPU Instructions | 300000 | 315000 | +15000 |
| Memory Bytes | 90000 | 95000 | +5000 |
```

The example above illustrates the report structure; the values are
not actual measurements.

Each contract section identifies its logical contract and benchmark
functions.

The report also includes resource deltas, configured limits and
measurement provenance where available.

Runtime contract addresses may differ between BASE and HEAD.
WeighIn uses logical fixture and contract identities to match
corresponding benchmark cases.

## 8. Understanding Measurement Isolation

Each benchmark invocation is measured independently.

The simulated changes from one invocation are not automatically
carried over into the next invocation.

For example, a successful liquidity deposit benchmark does not
automatically leave additional reserves for a subsequent swap
benchmark.

If an operation requires initialized contract state, configure the
required state using supported `setup_invocations` or provision
equivalent initial state for both revisions.

Setup invocations are prepared and confirmed before measured calls.
Their resource consumption is excluded from benchmark measurements.

See:

- [Fixture Schema](fixture-schema.md)
- [Setup Plan](setup-plan.md)
- [DeFi Benchmarking](DEFI-BENCHMARKING.md)

## 9. Best Practices

- Give every contract a stable logical ID.
- Give every benchmark invocation a stable ID.
- Declare dependencies explicitly.
- Use fixture bindings instead of hardcoded runtime contract addresses.
- Keep BASE and HEAD initial states equivalent.
- Use realistic benchmark inputs.
- Separate setup operations from measured operations.
- Avoid changing benchmark inputs and contract logic in the same
  comparison unless the workload change is intentional.
- Establish thresholds using repeatable measurements.
- Review unavailable metrics separately from measured zero values.

## Conclusion

WeighIn makes it possible to benchmark multiple Soroban contracts
within one repository and compare their resource consumption across
BASE and HEAD revisions.

By combining stable fixture identities, dependency declarations,
contract-address bindings and function-specific thresholds, developers
can monitor resource regressions across more complex Stellar
applications.
