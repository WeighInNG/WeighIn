import { describe, expect, it } from "vitest";
import { canonicalArg, parseFixtures } from "../src/identity";

describe("canonicalArg", () => {
  it("canonicalizes type names, nested containers, object keys, and bindings", () => {
    expect(
      canonicalArg({
        type: "Vec",
        value: [
          {
            type: "Map",
            value: [
              {
                key: { type: "String", value: "A" },
                value: { type: "String", value: "B" },
              },
            ],
          },
        ],
      }),
    ).toEqual({
      type: "vec",
      value: [
        {
          type: "map",
          value: [
            {
              key: { type: "string", value: "A" },
              value: { type: "string", value: "B" },
            },
          ],
        },
      ],
    });
    expect(canonicalArg({ type: "Address", binding: "Owner" })).toEqual({
      type: "address",
      binding: "Owner",
    });
  });
});

describe("parseFixtures identities", () => {
  it("derives fallback and explicit IDs and normalizes Windows paths", () => {
    const raw = JSON.stringify({
      contracts: [
        {
          wasm_path: "contracts\\token.wasm",
          invocations: [{ function_name: "get", args: [] }],
        },
      ],
    });
    const parsed = parseFixtures(raw, "fixtures\\fixture.json");
    expect(parsed.fixture_id).toBe("path:fixtures/fixture.json");
    expect(parsed.contracts[0].logical_id).toBe("wasm:contracts/token.wasm");

    const explicit = parseFixtures(
      JSON.stringify({
        id: "fixture",
        contracts: [
          {
            id: "token",
            wasm_path: "token.wasm",
            invocations: [{ id: "get", function_name: "get", args: [] }],
          },
        ],
      }),
      "fixture.json",
    );
    expect(explicit.fixture_id).toBe("id:fixture");
    expect(explicit.contracts[0].logical_id).toBe("id:token");
  });

  it("rejects absolute paths without explicit IDs", () => {
    expect(() =>
      parseFixtures(
        JSON.stringify({
          contracts: [
            {
              wasm_path: "/tmp/token.wasm",
              invocations: [{ function_name: "get", args: [] }],
            },
          ],
        }),
        "fixture.json",
      ),
    ).toThrow(/relative|explicit/i);
  });

  it("rejects duplicate identities", () => {
    expect(() =>
      parseFixtures(
        JSON.stringify({
          contracts: [
            {
              id: "same",
              wasm_path: "a.wasm",
              invocations: [{ function_name: "get", args: [] }],
            },
            {
              id: "same",
              wasm_path: "b.wasm",
              invocations: [{ function_name: "get", args: [] }],
            },
          ],
        }),
        "fixture.json",
      ),
    ).toThrow(/Duplicate logical contract identity/);
  });
});
