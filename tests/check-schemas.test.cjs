const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { WEIGHIN_FIXTURES_JSON_SCHEMA } = require("../dist/config");
const { getMeasurementRecordJsonSchema } = require("../dist/record-schema");

const root = path.resolve(__dirname, "..");
const scriptPath = path.join(root, "scripts/check-schemas.cjs");
const fixturesFileName = "weighin-fixtures.schema.json";
const recordsFileName = "measurement-records.schema.json";
const fixturesExpected = `${JSON.stringify(WEIGHIN_FIXTURES_JSON_SCHEMA, null, 2)}\n`;
const recordsExpected = `${JSON.stringify(getMeasurementRecordJsonSchema(), null, 2)}\n`;

function createSchemaDir(t) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "weighin-schema-check-test-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runCheck(schemaDir, args = [], { cwd = schemaDir } = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env: { ...process.env, WEIGHIN_SCHEMA_DIR: schemaDir },
    encoding: "utf8",
  });
}

function output(result) {
  return `${result.stdout}${result.stderr}`;
}

test("matching committed schemas pass read-only verification without modification", (t) => {
  const schemaDir = createSchemaDir(t);
  const fixturesPath = path.join(schemaDir, fixturesFileName);
  const recordsPath = path.join(schemaDir, recordsFileName);
  fs.writeFileSync(fixturesPath, fixturesExpected);
  fs.writeFileSync(recordsPath, recordsExpected);

  // Run from a different working directory to confirm repo-relative paths.
  const result = runCheck(schemaDir, [], { cwd: os.tmpdir() });
  assert.equal(result.status, 0, output(result));
  assert.match(result.stdout, /All committed JSON schemas match/);
  assert.equal(fs.readFileSync(fixturesPath, "utf8"), fixturesExpected);
  assert.equal(fs.readFileSync(recordsPath, "utf8"), recordsExpected);
});

test("repository committed schemas match the runtime generators", () => {
  const env = { ...process.env };
  delete env.WEIGHIN_SCHEMA_DIR;
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, output(result));
});

test("stale committed schemas fail verification and are not overwritten", (t) => {
  const schemaDir = createSchemaDir(t);
  const fixturesPath = path.join(schemaDir, fixturesFileName);
  const recordsPath = path.join(schemaDir, recordsFileName);
  const staleFixtures = fixturesExpected.replace(
    "WeighIn fixture declarations",
    "Stale fixture declarations",
  );
  assert.notEqual(staleFixtures, fixturesExpected);
  fs.writeFileSync(fixturesPath, staleFixtures);
  fs.writeFileSync(recordsPath, recordsExpected);

  const result = runCheck(schemaDir);
  assert.notEqual(result.status, 0);
  const combined = output(result);
  assert.match(combined, /Stale committed schema/);
  assert.ok(combined.includes(fixturesPath), combined);
  assert.match(combined, /First difference/);
  assert.equal(fs.readFileSync(fixturesPath, "utf8"), staleFixtures);
  assert.equal(fs.readFileSync(recordsPath, "utf8"), recordsExpected);
});

test("missing committed schemas fail verification and are not generated", (t) => {
  const schemaDir = createSchemaDir(t);
  const fixturesPath = path.join(schemaDir, fixturesFileName);
  const recordsPath = path.join(schemaDir, recordsFileName);
  fs.writeFileSync(recordsPath, recordsExpected);

  const result = runCheck(schemaDir);
  assert.notEqual(result.status, 0);
  const combined = output(result);
  assert.match(combined, /Missing committed schema/);
  assert.ok(combined.includes(fixturesPath), combined);
  assert.equal(fs.existsSync(fixturesPath), false);
  assert.equal(fs.readFileSync(recordsPath, "utf8"), recordsExpected);

  fs.rmSync(recordsPath);
  const bothMissing = runCheck(schemaDir);
  assert.notEqual(bothMissing.status, 0);
  const bothOutput = output(bothMissing);
  assert.ok(bothOutput.includes(fixturesPath), bothOutput);
  assert.ok(bothOutput.includes(recordsPath), bothOutput);
  assert.deepEqual(fs.readdirSync(schemaDir), []);
});

test("--write creates missing schemas and regenerates stale ones", (t) => {
  const schemaDir = createSchemaDir(t);
  const fixturesPath = path.join(schemaDir, fixturesFileName);
  const recordsPath = path.join(schemaDir, recordsFileName);
  const staleFixtures = fixturesExpected.replace(
    "WeighIn fixture declarations",
    "Stale fixture declarations",
  );
  fs.writeFileSync(fixturesPath, staleFixtures);

  const result = runCheck(schemaDir, ["--write"], { cwd: os.tmpdir() });
  assert.equal(result.status, 0, output(result));
  assert.match(result.stdout, /Updated: .*weighin-fixtures\.schema\.json/);
  assert.match(result.stdout, /Created: .*measurement-records\.schema\.json/);
  assert.equal(fs.readFileSync(fixturesPath, "utf8"), fixturesExpected);
  assert.equal(fs.readFileSync(recordsPath, "utf8"), recordsExpected);
  assert.ok(fs.readFileSync(fixturesPath, "utf8").endsWith("\n"));
  assert.ok(fs.readFileSync(recordsPath, "utf8").endsWith("\n"));

  const sentinel = new Date("2000-01-01T00:00:00.000Z");
  fs.utimesSync(fixturesPath, sentinel, sentinel);
  fs.utimesSync(recordsPath, sentinel, sentinel);
  const second = runCheck(schemaDir, ["--write"]);
  assert.equal(second.status, 0, output(second));
  assert.match(second.stdout, /Unchanged: .*weighin-fixtures\.schema\.json/);
  assert.match(second.stdout, /Unchanged: .*measurement-records\.schema\.json/);
  assert.equal(fs.statSync(fixturesPath).mtimeMs, sentinel.getTime());
  assert.equal(fs.statSync(recordsPath).mtimeMs, sentinel.getTime());
});

test("unsupported arguments are rejected with a clear error", (t) => {
  const schemaDir = createSchemaDir(t);
  const result = runCheck(schemaDir, ["--bogus"]);
  assert.notEqual(result.status, 0);
  const combined = output(result);
  assert.match(combined, /Unsupported argument: --bogus/);
  assert.match(combined, /Usage: node scripts\/check-schemas\.cjs/);
  assert.deepEqual(fs.readdirSync(schemaDir), []);
});
