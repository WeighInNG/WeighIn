import { describe, expect, it, vi } from "vitest";
import {
  checkNodeVersion,
  formatNodeVersionError,
  MIN_NODE_MAJOR_VERSION,
  parseArgs,
} from "../src/cli";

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

  it("rejects JSON stdout when BASE/HEAD comparison is enabled", () => {
    expect(() =>
      parseArgs(["--base-fixtures", "base.json", "--json-stdout"]),
    ).toThrow("Cannot use --json-stdout with base fixtures comparison");
  });
});

describe("checkNodeVersion (#389)", () => {
  it("exits with code 1 and exact message when Node.js major version is below 20", () => {
    for (const oldVersion of ["16.20.2", "18.19.0", "19.9.0", "v18.0.0"]) {
      const writeError = vi.fn();
      const exitFn = vi.fn();
      const ok = checkNodeVersion(oldVersion, writeError, exitFn);
      expect(ok).toBe(false);
      expect(writeError).toHaveBeenCalledWith(
        `Error: WeighIn requires Node.js version ${MIN_NODE_MAJOR_VERSION} or higher. Current version is ${oldVersion}.`,
      );
      expect(exitFn).toHaveBeenCalledWith(1);
    }
  });

  it("allows Node.js version 20 and higher without exiting", () => {
    for (const validVersion of ["20.0.0", "20.19.4", "22.12.0", "26.11.0"]) {
      const writeError = vi.fn();
      const exitFn = vi.fn();
      const ok = checkNodeVersion(validVersion, writeError, exitFn);
      expect(ok).toBe(true);
      expect(writeError).not.toHaveBeenCalled();
      expect(exitFn).not.toHaveBeenCalled();
    }
  });

  it("formats the exact version error string", () => {
    expect(formatNodeVersionError("18.17.1")).toBe(
      "Error: WeighIn requires Node.js version 20 or higher. Current version is 18.17.1.",
    );
  });
});
