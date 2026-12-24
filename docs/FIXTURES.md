# WeighIn Fixture Documentation

WeighIn uses `weighin-fixtures.json` to declare the Soroban contracts and
function invocations to measure. The runtime contract is defined by
`FixturesSpecSchema` and its related schemas in `src/config.ts`; parsed
fixtures are normalized by `parseFixtures` in `src/identity.ts`.

The published editor schema is generated from the same Zod declarations:
[`schemas/weighin-fixtures.schema.json`](schemas/weighin-fixtures.schema.json).
See the [fixture schema reference](fixture-schema.md) for the complete
declaration shape and the [setup plan guide](setup-plan.md) for dependency
ordering and committed setup behavior.

## Fixture structure

A fixture has an optional non-blank `id` and at least one contract. Each
contract requires a non-blank `wasm_path` and at least one measured
`invocations` entry. Contract and invocation `id`s are optional and must be
non-blank when supplied. Unknown fields are rejected.

```json
{
  "id": "greeting-suite",
  "contracts": [
    {
      "id": "greeting",
      "wasm_path": "contract/target/wasm32v1-none/release/contract.wasm",
      "invocations": [
        {
          "id": "hello-world",
          "function_name": "hello",
          "args": [{ "type": "symbol", "value": "world" }]
        }
      ]
    }
  ]
}
```

`invocations[].args` may be omitted and then defaults to an empty array.
`setup_invocations[].args` is required. Setup invocations are committed in
order before measurements; their resource use is not included in benchmark
metrics.

## Supported argument types

Each literal argument has a `type` and a `value`. Use the JSON value encoding
shown below. Large integers must be decimal strings so JSON number precision
cannot change them.

| `type` | Required `value` encoding |
|---|---|
| `symbol` | String, encoded as a Soroban symbol. |
| `string` | JSON string. |
| `u32` | JSON integer from 0 through 4,294,967,295. |
| `i32` | JSON integer from -2,147,483,648 through 2,147,483,647. |
| `bool` | JSON `true` or `false`. |
| `u64` | Decimal integer string from `0` through `18446744073709551615`. |
| `i64` | Decimal integer string from `-9223372036854775808` through `9223372036854775807`. |
| `u128` | Decimal integer string from `0` through `340282366920938463463374607431768211455`. |
| `i128` | Decimal integer string from `-170141183460469231731687303715884105728` through `170141183460469231731687303715884105727`. |
| `address` | A valid Stellar account or contract address string. |
| `bytes` | Even-length hexadecimal string; for example, `"00a1ff"`. |
| `vec` | Array of typed argument objects, each with its own `type` and `value`. |
| `map` | Array of `{ "key": typedArgument, "value": typedArgument }` entries. Encoded keys must be unique. |

This complete example exercises all 13 supported types and is valid input to
the fixture parser:

```json
{
  "id": "typed-arguments",
  "contracts": [
    {
      "id": "typed-contract",
      "wasm_path": "contract.wasm",
      "invocations": [
        {
          "function_name": "accept_all",
          "args": [
            { "type": "symbol", "value": "hello" },
            { "type": "string", "value": "hello" },
            { "type": "u32", "value": 42 },
            { "type": "i32", "value": -42 },
            { "type": "bool", "value": true },
            { "type": "u64", "value": "18446744073709551615" },
            { "type": "i64", "value": "-9223372036854775808" },
            { "type": "u128", "value": "340282366920938463463374607431768211455" },
            { "type": "i128", "value": "-170141183460469231731687303715884105728" },
            {
              "type": "address",
              "value": "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
            },
            { "type": "bytes", "value": "00a1ff" },
            {
              "type": "vec",
              "value": [
                { "type": "u32", "value": 1 },
                { "type": "symbol", "value": "two" }
              ]
            },
            {
              "type": "map",
              "value": [
                {
                  "key": { "type": "symbol", "value": "name" },
                  "value": { "type": "string", "value": "Alice" }
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

The runtime converts these values to Soroban `ScVal`s in `src/measurement.ts`.
The generated editor schema describes the JSON structure; runtime validation
also checks type-specific values and conversion constraints.

## Dependencies, setup invocations, and bindings

`depends_on` is an optional array of explicit contract `id`s that must be set
up before the dependent contract. A contract may declare ordered
`setup_invocations` with the same `function_name` and typed `args` shape as a
measured invocation. A setup invocation can use a literal argument or a
`binding` to a dependency's committed setup result.

A binding has a required `contract` (the dependency's explicit contract ID)
and optional `select` steps. Each step is either `{ "field": "name" }` to
select a symbol- or string-keyed map entry, or `{ "index": 0 }` to select an
element of a vector. Steps can be combined to descend through nested maps and
vectors. The selected `ScVal` must match the binding argument's declared type.

```json
{
  "id": "setup-and-binding",
  "contracts": [
    {
      "id": "callee",
      "wasm_path": "callee.wasm",
      "setup_invocations": [
        {
          "id": "initialize",
          "function_name": "initialize",
          "args": [{ "type": "u32", "value": 42 }]
        }
      ],
      "invocations": [
        { "function_name": "get_config", "args": [] }
      ]
    },
    {
      "id": "caller",
      "wasm_path": "caller.wasm",
      "depends_on": ["callee"],
      "setup_invocations": [
        {
          "id": "set_owner",
          "function_name": "set_owner",
          "args": [
            {
              "type": "address",
              "binding": {
                "contract": "callee",
                "select": [{ "field": "owner" }]
              }
            }
          ]
        }
      ],
      "invocations": [
        {
          "function_name": "use_first_value",
          "args": [
            {
              "type": "u32",
              "binding": {
                "contract": "callee",
                "select": [{ "field": "values" }, { "index": 0 }]
              }
            }
          ]
        }
      ]
    }
  ]
}
```

`depends_on` must name another contract's explicit `id`; bindings must refer
to a declared dependency. The setup planner validates the dependency graph
before RPC or deployment side effects. For execution guarantees and more
examples, see the [setup plan guide](setup-plan.md).
