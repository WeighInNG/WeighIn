// SPDX-License-Identifier: Apache-2.0

"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const YAML = require("yaml");
const { parseFixtures } = require("../dist/identity");
const { toScVal } = require("../dist/measurement");
const { lintMarkdownContent } = require("../scripts/check-markdown.js");

const root = path.resolve(__dirname, "..");

test("examples/sep41-fixtures.json validates and encodes SEP-41 invocations", () => {
  const fixturePath = path.join(root, "examples", "sep41-fixtures.json");
  const raw = fs.readFileSync(fixturePath, "utf8");

  const validateResult = spawnSync(
    process.execPath,
    [path.join(root, "scripts", "validate-fixtures.js"), fixturePath],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(validateResult.status, 0, validateResult.stderr);

  const parsed = parseFixtures(raw, "examples/sep41-fixtures.json");
  assert.equal(parsed.contracts.length, 1);

  const invocations = parsed.contracts[0].invocations;
  assert.deepEqual(
    invocations.map((inv) => inv.function_name),
    ["balance", "transfer", "approve"],
  );

  const [balanceInv, transferInv, approveInv] = invocations;

  assert.equal(balanceInv.args.length, 1);
  assert.equal(toScVal(balanceInv.args[0]).switch().name, "scvAddress");

  assert.equal(transferInv.args.length, 3);
  assert.equal(toScVal(transferInv.args[0]).switch().name, "scvAddress");
  assert.equal(toScVal(transferInv.args[1]).switch().name, "scvAddress");
  assert.equal(toScVal(transferInv.args[2]).switch().name, "scvI128");

  assert.equal(approveInv.args.length, 4);
  assert.equal(toScVal(approveInv.args[0]).switch().name, "scvAddress");
  assert.equal(toScVal(approveInv.args[1]).switch().name, "scvAddress");
  assert.equal(toScVal(approveInv.args[2]).switch().name, "scvI128");
  assert.equal(toScVal(approveInv.args[3]).switch().name, "scvU32");
});

test("weighin.yml configures PR concurrency cancellation and 20-minute benchmark timeout", () => {
  const workflow = YAML.parse(
    fs.readFileSync(
      path.join(root, ".github", "workflows", "weighin.yml"),
      "utf8",
    ),
  );
  assert.deepEqual(workflow.concurrency, {
    group: "${{ github.workflow }}-${{ github.ref }}",
    "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
  });
  assert.equal(workflow.jobs.benchmark["timeout-minutes"], 20);
});

test("weighin-comment.yml configures 10-minute post-comment timeout", () => {
  const workflow = YAML.parse(
    fs.readFileSync(
      path.join(root, ".github", "workflows", "weighin-comment.yml"),
      "utf8",
    ),
  );
  assert.equal(workflow.jobs["post-comment"]["timeout-minutes"], 10);
});

test("verify-pr.yml runs markdown formatting and spellcheck checks", () => {
  const workflow = YAML.parse(
    fs.readFileSync(
      path.join(root, ".github", "workflows", "verify-pr.yml"),
      "utf8",
    ),
  );
  const runCommands = workflow.jobs.verify.steps
    .map((step) => step.run)
    .filter((cmd) => typeof cmd === "string");

  assert.ok(
    runCommands.some((cmd) => cmd.includes("node scripts/check-markdown.js")),
    "verify-pr.yml must run scripts/check-markdown.js",
  );
  assert.ok(
    runCommands.some((cmd) => cmd.includes("npm run spellcheck")),
    "verify-pr.yml must run npm run spellcheck",
  );
});

test("scripts/check-markdown.js passes on docs/ and detects standard markdown violations", () => {
  const docsResult = spawnSync(
    process.execPath,
    [path.join(root, "scripts", "check-markdown.js")],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(docsResult.status, 0, docsResult.stderr);

  const badDoc = [
    "##BrokenHeading",
    "",
    "",
    "Line with trailing spaces   ",
    "\tTabbed line",
    "[empty]()",
    "```yaml",
    "key: value",
  ].join("\n");

  const rules = new Set(
    lintMarkdownContent("bad.md", badDoc).map((issue) => issue.rule),
  );
  assert.ok(rules.has("top-level-heading"));
  assert.ok(rules.has("heading-syntax"));
  assert.ok(rules.has("no-multiple-blanks"));
  assert.ok(rules.has("no-trailing-whitespace"));
  assert.ok(rules.has("no-hard-tabs"));
  assert.ok(rules.has("no-empty-link"));
  assert.ok(rules.has("closed-code-fence"));

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-md-"));
  try {
    fs.writeFileSync(path.join(tempDir, "broken.md"), badDoc);
    const failResult = spawnSync(
      process.execPath,
      [path.join(root, "scripts", "check-markdown.js"), "--dir", tempDir],
      { cwd: root, encoding: "utf8" },
    );
    assert.equal(failResult.status, 1);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
