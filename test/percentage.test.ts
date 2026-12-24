import { describe, expect, it } from "vitest";
import {
  comparePercentageToLimit,
  parsePercentageLimit,
  percentageLimitText,
} from "../src/percentage";

describe("parsePercentageLimit", () => {
  it("parses integer, decimal, scientific, and named limits exactly", () => {
    expect(parsePercentageLimit(10)).toEqual({
      numerator: 10n,
      denominator: 1n,
      text: "10",
    });
    expect(parsePercentageLimit(1.25)).toEqual({
      numerator: 125n,
      denominator: 100n,
      text: "1.25",
    });
    expect(parsePercentageLimit(1e-7)).toEqual({
      numerator: 1n,
      denominator: 10_000_000n,
      text: "1e-7",
    });
    expect(parsePercentageLimit("allow_12.5_percent_increase")).toEqual({
      numerator: 125n,
      denominator: 10n,
      text: "12.5",
    });
  });

  it("rejects invalid numbers, malformed rules, and excessive decimal scale", () => {
    for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(parsePercentageLimit(value)).toBeNull();
    }
    expect(parsePercentageLimit("12.5")).toBeNull();
    expect(parsePercentageLimit("allow_1e5_percent_increase")).toBeNull();
    expect(
      parsePercentageLimit(`allow_1.${"0".repeat(4097)}_percent_increase`),
    ).toBeNull();
  });
});

describe("percentageLimitText", () => {
  it("renders parsed values and falls back to the original string", () => {
    expect(percentageLimitText(12.5)).toBe("12.5");
    expect(percentageLimitText("allow_12.5_percent_increase")).toBe("12.5");
    expect(percentageLimitText("invalid")).toBe("invalid");
  });
});

describe("comparePercentageToLimit", () => {
  it("compares exact boundaries without floating-point drift", () => {
    expect(comparePercentageToLimit(9, 100, 10)).toBe(-1);
    expect(comparePercentageToLimit(10, 100, 10)).toBe(0);
    expect(comparePercentageToLimit(11, 100, 10)).toBe(1);
  });

  it("handles a zero baseline and rejects unsafe comparison inputs", () => {
    expect(comparePercentageToLimit(-1, 0, 10)).toBe(-1);
    expect(comparePercentageToLimit(0, 0, 10)).toBe(0);
    expect(comparePercentageToLimit(1, 0, 10)).toBe(1);

    expect(() => comparePercentageToLimit(1, 10, "invalid")).toThrow(
      /Invalid percentage limit/,
    );
    expect(() =>
      comparePercentageToLimit(Number.MAX_SAFE_INTEGER + 1, 10, 10),
    ).toThrow(/unsafe delta/);
    expect(() => comparePercentageToLimit(1, -1, 10)).toThrow(
      /unsafe baseline/,
    );
    expect(() =>
      comparePercentageToLimit(1, Number.MAX_SAFE_INTEGER + 1, 10),
    ).toThrow(/unsafe baseline/);
  });
});
