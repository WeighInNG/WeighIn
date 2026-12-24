"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const PRE_COMMIT = path.join(root, "scripts", "pre-commit.sh");

function fakeNpm(logPath, failing) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-precommit-"));
  const shim = path.join(dir, "npm");
  fs.writeFileSync(
    shim,
    [
      "#!/usr/bin/env bash",
      `echo "$*" >> "${logPath}"`,
      `if [[ "$*" == "${failing}" ]]; then exit 1; fi`,
      "exit 0",
      "",
    ].join("\n"),
  );
  fs.chmodSync(shim, 0o755);
  return dir;
}

function runPreCommit(binDir) {
  return spawnSync("bash", [PRE_COMMIT], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
    },
  });
}

test("pre-commit runs typecheck, lint and tests, then exits 0", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-precommit-log-"));
  const log = path.join(dir, "npm.log");
  const result = runPreCommit(fakeNpm(log, "__none__"));
  const calls = fs.readFileSync(log, "utf8").trim().split("\n");

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(calls, ["run typecheck", "run lint", "test"]);
  assert.match(result.stdout, /Pre-commit checks passed\./);
});

test("pre-commit keeps running after a failure and exits 1", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-precommit-log-"));
  const log = path.join(dir, "npm.log");
  const result = runPreCommit(fakeNpm(log, "run lint"));
  const calls = fs.readFileSync(log, "utf8").trim().split("\n");

  assert.equal(result.status, 1);
  assert.deepEqual(calls, ["run typecheck", "run lint", "test"]);
  assert.match(result.stderr, /Pre-commit checks failed: npm run lint/);
});

test("check-links entry point delegates to the shared markdown checker", () => {
  const { main } = require("../scripts/check-links.js");
  const result = spawnSync(
    process.execPath,
    [path.join(root, "scripts", "check-links.js")],
    {
      encoding: "utf8",
    },
  );

  assert.equal(typeof main, "function");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No broken links found\./);
});

test("pre-commit script is executable", () => {
  const mode = fs.statSync(PRE_COMMIT).mode;

  assert.ok((mode & 0o111) !== 0, "scripts/pre-commit.sh must be executable");
});
