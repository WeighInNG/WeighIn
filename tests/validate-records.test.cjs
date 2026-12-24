const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const script = path.join(repoRoot, "scripts/validate-records.cjs");
const { validateRecordFile, formatTextResult } = require(script);
const archivedRecords = path.join(
  repoRoot,
  "docs/experiments/metric-provenance/measurements.json",
);

function temporaryDirectory(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-records-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function run(...args) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 10000,
  });
}

test("helper validates archived records and formats envelope/count", () => {
  const result = validateRecordFile(archivedRecords);
  assert.equal(result.valid, true);
  assert.equal(result.version, 4);
  assert.ok(result.count > 0);
  assert.deepEqual(result.diagnostics, []);
  assert.match(formatTextResult(result), /valid \(envelope 4, \d+ records\)/);
});

test("CLI accepts archived records and supports help", () => {
  const valid = run(archivedRecords);
  assert.ifError(valid.error);
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /valid \(envelope 4, \d+ records\)/);

  const help = run("--help");
  assert.ifError(help.error);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: node scripts\/validate-records\.cjs/);
});

test("CLI reports malformed JSON, missing files, and invalid schema versions", (t) => {
  const directory = temporaryDirectory(t);
  const malformed = path.join(directory, "malformed.json");
  const invalidVersion = path.join(directory, "invalid-version.json");
  const records = JSON.parse(fs.readFileSync(archivedRecords, "utf8"));
  records[0].schema_version = 999;
  fs.writeFileSync(malformed, "{invalid json");
  fs.writeFileSync(invalidVersion, JSON.stringify(records));
  const missing = path.join(directory, "missing.json");

  const result = run(malformed, missing, invalidVersion);
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /INVALID_JSON/);
  assert.match(result.stdout, /FILE_READ_ERROR/);
  assert.match(result.stdout, /UNSUPPORTED_SCHEMA_VERSION/);
  assert.equal(result.stderr, "");
});

test("--json emits structured file results and diagnostics", (t) => {
  const directory = temporaryDirectory(t);
  const malformed = path.join(directory, "broken.json");
  fs.writeFileSync(malformed, "nope");

  const result = run("--json", archivedRecords, malformed);
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  const output = JSON.parse(result.stdout);
  assert.equal(output.valid, false);
  assert.equal(output.files[0].valid, true);
  assert.equal(output.files[0].version, 4);
  assert.ok(output.files[0].count > 0);
  assert.deepEqual(output.files[1].diagnostics[0], {
    path: "$",
    code: "INVALID_JSON",
    message: output.files[1].diagnostics[0].message,
  });
});

test("invalid CLI usage exits with status 2", () => {
  for (const args of [[], ["--unknown"], ["--help", "other.json"]]) {
    const result = run(...args);
    assert.ifError(result.error);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage: node scripts\/validate-records\.cjs/);
  }
});
