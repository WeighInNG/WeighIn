const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const bin = path.join(repoRoot, require("../package.json").bin.weighin);
const metricKeys = require("../dist/diff").METRIC_KEYS;

function temporaryDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-single-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("single-fixture CLI measures successfully without enforcing strict policy", (t) => {
  const cwd = temporaryDirectory(t);
  const preload = path.join(cwd, "measurement-stub.cjs");
  fs.writeFileSync(
    path.join(cwd, "weighin.toml"),
    '[thresholds.global]\nfail_on_any_regression = true\n\n[thresholds.functions."strict_fn"]\ncpu_instructions = "strict_zero_tolerance"\n',
  );
  fs.writeFileSync(
    preload,
    `require(${JSON.stringify(path.join(repoRoot, "dist/measurement.js"))}).runMeasurement = async () => ([{ contract_id: "stub", benchmarks: [{ function_name: "strict_fn" }] }]);`,
  );

  const result = spawnSync(
    process.execPath,
    [
      "--require",
      preload,
      bin,
      "--json-stdout",
      path.join(repoRoot, "weighin-fixtures.json"),
    ],
    {
      cwd,
      encoding: "utf8",
      timeout: 10000,
    },
  );

  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Measurement complete: 1 benchmark measured/);
  assert.doesNotMatch(result.stderr, /Cannot evaluate configured policy/);
  assert.deepEqual(JSON.parse(result.stdout), [
    { contract_id: "stub", benchmarks: [{ function_name: "strict_fn" }] },
  ]);
});

test("BASE/HEAD mode continues enforcing configured limits", (t) => {
  const cwd = temporaryDirectory(t);
  const preload = path.join(cwd, "comparison-stub.cjs");
  fs.writeFileSync(
    path.join(cwd, "weighin.toml"),
    "[limits.global]\ncpu_instructions = 5\n",
  );
  const record = (cpu, commit) => ({
    contract_id: "stub-contract",
    git_commit: commit,
    soroban_sdk_version: "1.0.0",
    timestamp: 0,
    benchmarks: [
      {
        function_name: "strict_fn",
        wasm_sha256: "stub",
        metrics: Object.fromEntries(
          metricKeys.map((key) => [
            key,
            { consumed: key === "cpu_instructions" ? cpu : 1, limit: 100 },
          ]),
        ),
      },
    ],
  });
  fs.writeFileSync(
    preload,
    `require(${JSON.stringify(path.join(repoRoot, "dist/measurement.js"))}).runMeasurement = async ({ fixturesPath }) => [${JSON.stringify(record(1, "base"))}].map((value) => ({ ...value, ...(fixturesPath.endsWith("base.json") ? {} : ${JSON.stringify(record(10, "head"))}) }));`,
  );

  const result = spawnSync(
    process.execPath,
    [
      "--require",
      preload,
      bin,
      "--base-fixtures",
      "base.json",
      "--output",
      path.join(cwd, "results.json"),
    ],
    { cwd, encoding: "utf8", timeout: 10000 },
  );

  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /1 violation detected/);
  assert.match(result.stdout, /Done\. Results written to/);
  assert.doesNotMatch(result.stderr, /Benchmarking failed/);
});
