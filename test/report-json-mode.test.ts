import { describe, expect, it } from "vitest";
import { jsonOutputEnabled } from "../src/report";

describe("jsonOutputEnabled", () => {
  it("returns true when --json is present anywhere in argv", () => {
    expect(jsonOutputEnabled(["--json"])).toBe(true);
    expect(jsonOutputEnabled(["node", "cli.js", "--json"])).toBe(true);
    expect(
      jsonOutputEnabled(["node", "cli.js", "--strict", "--json", "--help"]),
    ).toBe(true);
  });

  it("returns false when --json is absent or only --json-stdout / --stdout are provided", () => {
    expect(jsonOutputEnabled([])).toBe(false);
    expect(jsonOutputEnabled(["--strict", "--help"])).toBe(false);
    expect(jsonOutputEnabled(["--json-stdout"])).toBe(false);
    expect(jsonOutputEnabled(["--stdout"])).toBe(false);
    expect(jsonOutputEnabled(["--json-stdout", "--stdout"])).toBe(false);
  });
});
