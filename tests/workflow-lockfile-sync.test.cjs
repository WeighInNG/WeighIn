const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const YAML = require("yaml");

const WORKFLOWS_DIR = path.join(__dirname, "..", ".github/workflows");

function readWorkflow(file) {
  return YAML.parse(fs.readFileSync(path.join(WORKFLOWS_DIR, file), "utf8"));
}

function workflowFiles() {
  return fs
    .readdirSync(WORKFLOWS_DIR)
    .filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"))
    .sort();
}

test("ci.yml and verify-pr.yml are valid YAML workflows", () => {
  for (const file of ["ci.yml", "verify-pr.yml"]) {
    const workflow = readWorkflow(file);
    assert.equal(typeof workflow, "object", `${file} must parse to a mapping`);
    assert.ok(workflow.jobs, `${file} must declare jobs`);
  }
});

test("ci.yml lint-and-test uses npm ci to validate the lockfile", () => {
  const steps = readWorkflow("ci.yml").jobs["lint-and-test"].steps;
  const ciIndex = steps.findIndex(
    (step) => typeof step.run === "string" && /^npm ci\b/m.test(step.run),
  );

  assert.notEqual(ciIndex, -1, "lint-and-test must install with npm ci");
  assert.ok(
    steps.every(
      (step) =>
        typeof step.run !== "string" ||
        !/npm install --package-lock-only/.test(step.run),
    ),
    "workflow must not rewrite the lockfile with runner-specific npm versions",
  );
});

test("workflows install with npm ci, never npm install", () => {
  const offenders = [];
  for (const file of workflowFiles()) {
    const workflow = readWorkflow(file);
    for (const [jobId, job] of Object.entries(workflow.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        if (typeof step.run !== "string") continue;
        if (/\bnpm (install|i)\b/.test(step.run)) {
          offenders.push(`${file} > ${jobId} > ${step.name ?? step.run}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, []);
});
