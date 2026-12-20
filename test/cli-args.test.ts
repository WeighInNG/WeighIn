import { describe, expect, it } from "vitest";
import { HELP_TEXT, parseArgs } from "../src/cli";

describe("parseArgs local comparison mode", () => {
  it("accepts BASE fixtures alongside HEAD fixtures and an output path", () => {
    const command = parseArgs([
      "--base-fixtures",
      "./base-fixtures.json",
      "./head-fixtures.json",
      "./results.json",
    ]);

    expect(command.kind).toBe("measure");
    if (command.kind !== "measure") return;

    expect(command.options).toMatchObject({
      fixturesPath: "./head-fixtures.json",
      baseFixturesPath: "./base-fixtures.json",
      outputPath: "./results.json",
      jsonStdout: false,
    });
  });

  describe("parseArgs --config", () => {
    it("parses a custom config path", () => {
      const command = parseArgs([
        "--dry-run",
        "--config",
        "policies/strict.toml",
      ]);

      expect(command).toMatchObject({
        kind: "dry-run",
        configPath: "policies/strict.toml",
        configExplicit: true,
      });
    });

    it("uses the default config path when --config is omitted", () => {
      expect(parseArgs(["--dry-run"])).toMatchObject({
        kind: "dry-run",
        configPath: "weighin.toml",
        configExplicit: false,
      });
    });

    it("rejects duplicate config options", () => {
      expect(() =>
        parseArgs(["--config", "one.toml", "--config", "two.toml"]),
      ).toThrow("Duplicate option: --config");
    });

    it("rejects missing, blank, and option-prefixed config values", () => {
      expect(() => parseArgs(["--config"])).toThrow("--config requires a path");
      expect(() => parseArgs(["--config", "   "])).toThrow(
        "--config requires a path",
      );
      expect(() => parseArgs(["--config", "--dry-run"])).toThrow(
        "--config requires a path",
      );
    });
  });

  it("rejects duplicate BASE fixture options", () => {
    expect(() =>
      parseArgs([
        "--base-fixtures",
        "base-one.json",
        "--base-fixtures",
        "base-two.json",
      ]),
    ).toThrow("Duplicate option: --base-fixtures");
  });

  describe("parseArgs --fixtures", () => {
    it("parses the quick-benchmark invocation", () => {
      const command = parseArgs([
        "--fixtures",
        "weighin-fixtures.json",
        "--config",
        "weighin.toml",
      ]);

      expect(command.kind).toBe("measure");
      if (command.kind !== "measure") return;
      expect(command.options).toMatchObject({
        fixturesPath: "weighin-fixtures.json",
        configPath: "weighin.toml",
        configExplicit: true,
      });
    });

    it("rejects duplicate, missing, and positional-conflicting values", () => {
      expect(() =>
        parseArgs(["--fixtures", "one.json", "--fixtures", "two.json"]),
      ).toThrow("Duplicate option: --fixtures");
      expect(() => parseArgs(["--fixtures"])).toThrow(
        "--fixtures requires a path",
      );
      expect(() => parseArgs(["--fixtures", "one.json", "two.json"])).toThrow(
        "Ambiguous fixtures configuration",
      );
      expect(() => parseArgs(["one.json", "--fixtures", "two.json"])).toThrow(
        "Ambiguous fixtures configuration",
      );
    });
  });

  it("rejects JSON stdout when BASE/HEAD comparison is enabled", () => {
    expect(() =>
      parseArgs(["--base-fixtures", "base.json", "--json-stdout"]),
    ).toThrow("Cannot use --json-stdout with base fixtures comparison");
  });
});

describe("HELP_TEXT", () => {
  it("lists the --config and --base-fixtures options that parseArgs accepts", () => {
    expect(HELP_TEXT).toMatch(/^ {2}--config <path>(\s|$)/m);
    expect(HELP_TEXT).toMatch(/^ {2}--base-fixtures <path>(\s|$)/m);
    expect(() => parseArgs(["--config", "./weighin.toml"])).not.toThrow();
    expect(() =>
      parseArgs(["--base-fixtures", "./base.json", "./head.json"]),
    ).not.toThrow();
  });
});
