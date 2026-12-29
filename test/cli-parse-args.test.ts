import { describe, expect, it } from "vitest";
import { HELP_TEXT, parseArgs } from "../src/cli";

function measureOptions(args: string[]) {
  const command = parseArgs(args);
  expect(command.kind).toBe("measure");
  if (command.kind !== "measure") throw new Error("expected measure");
  return command.options;
}

it("lists configuration and comparison flags in CLI help", () => {
  expect(parseArgs(["--help"])).toEqual({ kind: "help" });
  expect(HELP_TEXT).toContain("--config <path>");
  expect(HELP_TEXT).toContain("--base-fixtures <path>");
});

describe("parseArgs defaults and option parsing", () => {
  it("uses the default fixtures, output, RPC URL and timeout with no arguments", () => {
    expect(measureOptions([])).toEqual({
      fixturesPath: "weighin-fixtures.json",
      outputPath: "weighin-results.json",
      rpcUrl: "http://localhost:8000/rpc",
      deploymentTimeoutSeconds: 30,
      helperPath: undefined,
      jsonStdout: false,
      allowCrossTargetSubstitution: false,
      baseFixturesPath: null,
      configPath: "weighin.toml",
      configExplicit: false,
    });
  });

  it("accepts --fixtures and --output paths", () => {
    const options = measureOptions([
      "--fixtures",
      "head.json",
      "--output",
      "results.json",
    ]);
    expect(options.fixturesPath).toBe("head.json");
    expect(options.outputPath).toBe("results.json");
    expect(options.jsonStdout).toBe(false);
  });

  it("treats --output - as JSON on stdout", () => {
    const options = measureOptions(["--output", "-"]);
    expect(options.jsonStdout).toBe(true);
    expect(options.outputPath).toBeNull();
  });

  it.each(["--stdout", "--json-stdout"])(
    "treats %s as JSON on stdout",
    (flag) => {
      const options = measureOptions([flag]);
      expect(options.jsonStdout).toBe(true);
      expect(options.outputPath).toBeNull();
    },
  );

  it("treats arguments after -- as positional paths, even dash-prefixed ones", () => {
    const options = measureOptions([
      "--",
      "--dash-fixtures.json",
      "--dash-results.json",
    ]);
    expect(options.fixturesPath).toBe("--dash-fixtures.json");
    expect(options.outputPath).toBe("--dash-results.json");
  });
});

describe("parseArgs conflict validation", () => {
  it.each([
    ["--output", "a.json", "--output", "b.json"],
    ["--fixtures", "a.json", "--fixtures", "b.json"],
    ["--rpc-url", "http://a.example", "--rpc-url", "http://b.example"],
  ])("rejects duplicate scalar options: %s", (...args) => {
    expect(() => parseArgs(args)).toThrow(/Duplicate option: --/);
  });

  it.each([
    [["--fixtures", "--output"], "--fixtures requires a path"],
    [["--output", "--json"], "--output requires a value"],
    [["--rpc-url", "--json"], "--rpc-url requires a value"],
    [["--fixtures"], "--fixtures requires a path"],
  ])("rejects a missing or --prefixed option value: %j", (args, message) => {
    expect(() => parseArgs(args as string[])).toThrow(message as string);
  });

  it.each([
    ["--fixtures", "a.json", "b.json"],
    ["b.json", "--fixtures", "a.json"],
  ])(
    "rejects --fixtures combined with a positional fixtures path",
    (...args) => {
      expect(() => parseArgs(args)).toThrow(
        "cannot specify a fixtures file both positionally and with --fixtures",
      );
    },
  );

  it("rejects --output combined with a positional output path", () => {
    expect(() =>
      parseArgs(["fixtures.json", "positional.json", "--output", "opt.json"]),
    ).toThrow(
      "cannot specify an output file both positionally and with --output",
    );
  });

  it.each(["--json-stdout", "--stdout"])(
    "rejects %s combined with --base-fixtures",
    (flag) => {
      expect(() =>
        parseArgs([flag, "--base-fixtures", "base.json", "head.json"]),
      ).toThrow("Cannot use --json-stdout with base fixtures comparison");
    },
  );

  it("rejects JSON stdout combined with an output file path", () => {
    expect(() => parseArgs(["fixtures.json", "out.json", "--stdout"])).toThrow(
      "cannot specify both JSON stdout mode and an output file path",
    );
  });
});
