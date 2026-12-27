// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from "vitest";
import { parseAllowPct, validateLargeInt } from "../src/config";

describe("parseAllowPct", () => {
  it.each([
    ["allow_0_percent_increase", 0],
    ["allow_10_percent_increase", 10],
    ["allow_0.25_percent_increase", 0.25],
  ] as const)("parses %s", (rule, expected) => {
    expect(parseAllowPct(rule)).toBe(expected);
  });
  it.each([
    "allow_-1_percent_increase",
    "allow_1._percent_increase",
    "allow_10_percent",
    "allow_10_percent_increase_extra",
    `allow_${"9".repeat(310)}_percent_increase`,
  ])("rejects malformed or non-finite percentages", (rule) => {
    expect(parseAllowPct(rule)).toBeNull();
  });
});

describe.each([
  ["u64", 0n, (1n << 64n) - 1n],
  ["i64", -(1n << 63n), (1n << 63n) - 1n],
  ["u128", 0n, (1n << 128n) - 1n],
  ["i128", -(1n << 127n), (1n << 127n) - 1n],
] as const)("validateLargeInt %s", (type, min, max) => {
  it("accepts both endpoints but not the adjacent integers", () => {
    expect(validateLargeInt(type, String(min))).toBeNull();
    expect(validateLargeInt(type, String(max))).toBeNull();
    for (const value of [min - 1n, max + 1n]) {
      expect(validateLargeInt(type, String(value))).toContain("out of bounds");
    }
  });
  it("requires integer strings even for small values", () => {
    expect(validateLargeInt(type, 1)).toContain("must be a string");
    expect(validateLargeInt(type, "1.5")).toContain("valid integer string");
  });
});
