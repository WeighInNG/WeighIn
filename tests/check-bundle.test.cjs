"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const checker = path.resolve(__dirname, "../scripts/check-bundle.sh");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-bundle-check-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, "project with spaces");
  const temporary = path.join(root, "temporary output");
  for (const directory of [
    "src",
    "scripts",
    "bundled",
    "node_modules/typescript/bin",
    "node_modules/esbuild/bin",
  ]) {
    fs.mkdirSync(path.join(project, directory), { recursive: true });
  }
  fs.mkdirSync(temporary);
  fs.copyFileSync(checker, path.join(project, "scripts/check-bundle.sh"));
  for (const [source, bundle] of [
    ["action.ts", "index.js"],
    ["comment-action.ts", "comment-action.js"],
  ]) {
    const content = `exports.entry = ${JSON.stringify(source)};\n`;
    fs.writeFileSync(path.join(project, "src", source), content);
    fs.writeFileSync(path.join(project, "bundled", bundle), content);
  }
  fs.writeFileSync(
    path.join(project, "provenance-manifest.json"),
    "unchanged\n",
  );
  fs.writeFileSync(
    path.join(project, "node_modules/typescript/bin/tsc"),
    `if (process.env.CHECK_BUNDLE_FAILURE === "typecheck") {
  process.stderr.write("typecheck failed\\n");
  process.exit(42);
}
`,
  );
  fs.writeFileSync(
    path.join(project, "node_modules/esbuild/bin/esbuild"),
    `const fs = require("node:fs");
const args = process.argv.slice(2);
const output = args.find((arg) => arg.startsWith("--outfile=")).slice(10);
fs.writeFileSync(output, fs.readFileSync(args[0]));
if (process.env.CHECK_BUNDLE_FAILURE === "bundle") {
  process.stderr.write("bundling failed after partial output\\n");
  process.exit(43);
}
`,
  );
  const snapshots = new Map(
    [
      "bundled/index.js",
      "bundled/comment-action.js",
      "provenance-manifest.json",
    ].map((file) => [file, fs.readFileSync(path.join(project, file))]),
  );

  return {
    project,
    run(failure = "") {
      const result = spawnSync(
        process.env.BASH || "bash",
        [path.join(project, "scripts/check-bundle.sh").replace(/\\/g, "/")],
        {
          cwd: root,
          encoding: "utf8",
          timeout: 15000,
          env: {
            ...process.env,
            TMPDIR: temporary.replace(/\\/g, "/"),
            CHECK_BUNDLE_FAILURE: failure,
          },
        },
      );
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.deepEqual(
        fs.readdirSync(temporary),
        [],
        "temporary output leaked",
      );
      assert.equal(fs.existsSync(path.join(project, "dist")), false);
      for (const [file, contents] of snapshots) {
        if (fs.existsSync(path.join(project, file))) {
          assert.deepEqual(fs.readFileSync(path.join(project, file)), contents);
        }
      }
      return result;
    },
  };
}

test("matching bundles pass from outside the project, including paths with spaces", (t) => {
  const result = fixture(t).run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Action bundles are up to date/);
});

for (const [source, bundle] of [
  ["action.ts", "index.js"],
  ["comment-action.ts", "comment-action.js"],
]) {
  test(`a change to ${source} rejects the stale ${bundle} without replacing it`, (t) => {
    const project = fixture(t);
    fs.appendFileSync(
      path.join(project.project, "src", source),
      "exports.changed = true;\n",
    );
    const result = project.run();
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(`bundled/${bundle} is out of date`));
    assert.match(result.stderr, /npm run bundle/);
  });
}

test("reports both stale bundles in one run", (t) => {
  const project = fixture(t);
  for (const source of ["action.ts", "comment-action.ts"]) {
    fs.appendFileSync(path.join(project.project, "src", source), "changed\n");
  }
  const result = project.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bundled\/index\.js is out of date/);
  assert.match(result.stderr, /bundled\/comment-action\.js is out of date/);
});

test("a missing checked-in bundle is reported and never created", (t) => {
  const project = fixture(t);
  const missing = path.join(project.project, "bundled/index.js");
  fs.unlinkSync(missing);
  const result = project.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bundled\/index\.js is missing/);
  assert.equal(fs.existsSync(missing), false);
});

test("typecheck failures propagate and clean up temporary output", (t) => {
  const result = fixture(t).run("typecheck");
  assert.equal(result.status, 42);
  assert.match(result.stderr, /typecheck failed/);
  assert.doesNotMatch(result.stdout, /up to date/);
});

test("bundling failures propagate and clean up partial temporary output", (t) => {
  const result = fixture(t).run("bundle");
  assert.equal(result.status, 43);
  assert.match(result.stderr, /bundling failed/);
  assert.doesNotMatch(result.stdout, /up to date/);
});

test("missing build dependencies fail with installation instructions", (t) => {
  const project = fixture(t);
  fs.unlinkSync(path.join(project.project, "node_modules/esbuild/bin/esbuild"));
  const result = project.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /npm ci/);
  assert.doesNotMatch(result.stdout, /up to date/);
});
