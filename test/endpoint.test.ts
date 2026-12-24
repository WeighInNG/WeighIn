import { describe, expect, it } from "vitest";
import {
  INVALID_ENDPOINT,
  parseJsonRpcResponse,
  redactEndpointSecrets,
  REDACTED_VALUE,
  sanitizeEndpoint,
} from "../src/endpoint";

describe("parseJsonRpcResponse", () => {
  it("accepts result envelopes", () => {
    expect(
      parseJsonRpcResponse(
        JSON.stringify({ jsonrpc: "2.0", id: 7, result: { ok: true } }),
        7,
      ),
    ).toEqual({ jsonrpc: "2.0", id: 7, result: { ok: true } });
  });

  it("accepts error envelopes with and without data", () => {
    expect(
      parseJsonRpcResponse(
        JSON.stringify({
          jsonrpc: "2.0",
          id: "request-1",
          error: { code: -32600, message: "Invalid Request" },
        }),
        "request-1",
      ),
    ).toEqual({
      jsonrpc: "2.0",
      id: "request-1",
      error: { code: -32600, message: "Invalid Request" },
    });
    expect(
      parseJsonRpcResponse(
        JSON.stringify({
          jsonrpc: "2.0",
          id: "request-1",
          error: { code: -32603, message: "Internal error", data: "details" },
        }),
        "request-1",
      ),
    ).toEqual({
      jsonrpc: "2.0",
      id: "request-1",
      error: { code: -32603, message: "Internal error", data: "details" },
    });
  });

  it.each([
    ["invalid JSON", "{", 1],
    ["a null payload", "null", 1],
    ["a string payload", '"response"', 1],
    ["an array payload", "[]", 1],
    [
      "an unsupported jsonrpc version",
      JSON.stringify({ jsonrpc: "1.0", id: 1, result: null }),
      1,
    ],
    ["a missing id", JSON.stringify({ jsonrpc: "2.0", result: null }), 1],
    [
      "a mismatched id",
      JSON.stringify({ jsonrpc: "2.0", id: 2, result: null }),
      1,
    ],
    [
      "both result and error",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: null,
        error: { code: 1, message: "error" },
      }),
      1,
    ],
    ["neither result nor error", JSON.stringify({ jsonrpc: "2.0", id: 1 }), 1],
    [
      "an extra top-level key",
      JSON.stringify({ jsonrpc: "2.0", id: 1, result: null, extra: true }),
      1,
    ],
    [
      "a non-integer error code",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        error: { code: 1.5, message: "error" },
      }),
      1,
    ],
    [
      "a non-string error message",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        error: { code: 1, message: 123 },
      }),
      1,
    ],
    [
      "an error without required fields",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        error: { code: 1 },
      }),
      1,
    ],
    [
      "a non-object error",
      JSON.stringify({ jsonrpc: "2.0", id: 1, error: "error" }),
      1,
    ],
    [
      "an unexpected error key",
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        error: { code: 1, message: "error", unexpected: true },
      }),
      1,
    ],
  ])("rejects %s", (_description, rawBody, expectedId) => {
    expect(() => parseJsonRpcResponse(rawBody, expectedId)).toThrow(
      "Malformed JSON-RPC response",
    );
  });
});

describe("sanitizeEndpoint", () => {
  it("strips userinfo and fragments", () => {
    expect(
      sanitizeEndpoint("https://alice:secret@example.com:8443/rpc#details"),
    ).toBe("https://example.com:8443/rpc");
  });

  it("preserves query keys and redacts all values, including repeated keys", () => {
    expect(
      sanitizeEndpoint(
        "https://example.com/rpc?token=abc&token=def&network=main",
      ),
    ).toBe(
      `https://example.com/rpc?token=${REDACTED_VALUE}&token=${REDACTED_VALUE}&network=${REDACTED_VALUE}`,
    );
  });

  it("uses the invalid endpoint fallback for malformed input", () => {
    expect(sanitizeEndpoint("not a URL")).toBe(INVALID_ENDPOINT);
  });
});

describe("redactEndpointSecrets", () => {
  it("replaces the full raw URL with the sanitized endpoint", () => {
    const rawUrl =
      "https://alice:password@example.com/rpc?token=token-value#fragment";
    expect(redactEndpointSecrets(`failed request to ${rawUrl}`, rawUrl)).toBe(
      `failed request to https://example.com/rpc?token=${REDACTED_VALUE}`,
    );
  });

  it("replaces standalone username, password, and user:password components", () => {
    const rawUrl = "https://alice:password@example.com/rpc";
    expect(
      redactEndpointSecrets(
        "credentials alice password alice:password",
        rawUrl,
      ),
    ).toBe(
      `credentials ${REDACTED_VALUE} ${REDACTED_VALUE} ${REDACTED_VALUE}:${REDACTED_VALUE}`,
    );
  });

  it("replaces query parameter values", () => {
    const rawUrl =
      "https://example.com/rpc?token=top-secret&network=test-network";
    expect(
      redactEndpointSecrets("tokens top-secret test-network", rawUrl),
    ).toBe(`tokens ${REDACTED_VALUE} ${REDACTED_VALUE}`);
  });

  it("replaces URL-encoded variants of credential tokens", () => {
    const rawUrl = "https://example.com/rpc?token=a%20b%2Fc";
    expect(redactEndpointSecrets("credential=a%20b%2Fc", rawUrl)).toBe(
      `credential=${REDACTED_VALUE}`,
    );
  });
});
