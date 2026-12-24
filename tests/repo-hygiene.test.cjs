// Tests for scripts/check-repo-hygiene.sh using isolated temporary Git repos.
// Never modifies the actual checkout.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const sourceScript = path.resolve(
  __dirname,
  "..",
  "scripts",
  "check-repo-hygiene.sh",
);

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    encoding: "utf8",
    ...options,
  });
  assert.ifError(result.error);
  return result;
}

function git(cwd, args) {
  const result = run("git", args, { cwd });
  assert.equal(
    result.status,
    0,
    `git ${args.join(" ")} failed:\n${result.stdout}\n${result.stderr}`,
  );
  return result;
}

function makeRepo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-repo-hygiene-"));
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  git(dir, ["init"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test User"]);
  const scriptsDir = path.join(dir, "scripts");
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.copyFileSync(sourceScript, path.join(scriptsDir, "check-repo-hygiene.sh"));
  fs.chmodSync(path.join(scriptsDir, "check-repo-hygiene.sh"), 0o755);
  return dir;
}

function writeFile(repo, relative, content) {
  const full = path.join(repo, relative);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function commitAll(repo, message) {
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-m", message]);
  const head = run("git", ["rev-parse", "HEAD"], {
    cwd: repo,
    encoding: "utf8",
  });
  assert.equal(head.status, 0);
  return head.stdout.trim();
}

function runHygiene(repo, args = []) {
  return run("bash", [path.join("scripts", "check-repo-hygiene.sh"), ...args], {
    cwd: repo,
  });
}

test("clean repository passes in working-tree mode", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, "README.md", "# ok\n");
  writeFile(repo, "src/index.ts", "export const ok = true;\n");
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Checking repository hygiene\.\.\./);
  assert.match(result.stdout, /Repository hygiene check passed\./);
});

test("clean repository passes in REF mode", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, "README.md", "# ok\n");
  const ref = commitAll(repo, "clean");
  // Dirty the working tree with an untracked blocked file to prove REF mode
  // reads from the object database, not the working tree.
  writeFile(repo, ".vscode/settings.json", '{"allowAutomaticTasks": true}');
  const result = runHygiene(repo, [ref]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(
    result.stdout,
    new RegExp(`Checking repository hygiene at ${ref}\\.\\.\\.`),
  );
  assert.match(result.stdout, /Repository hygiene check passed\./);
});

test("blocked editor configuration is rejected", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, ".vscode/settings.json", "{}\n");
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 1);
  assert.match(
    result.stdout + result.stderr,
    /editor or devcontainer config must not be committed/,
  );
  assert.match(result.stdout + result.stderr, /\.vscode\/settings\.json/);
  assert.match(
    result.stdout + result.stderr,
    /Repository hygiene check failed/,
  );
});

test("blocked devcontainer configuration is rejected", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, ".devcontainer/devcontainer.json", "{}\n");
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 1);
  assert.match(
    result.stdout + result.stderr,
    /editor or devcontainer config must not be committed/,
  );
  assert.match(
    result.stdout + result.stderr,
    /\.devcontainer\/devcontainer\.json/,
  );
});

test("binary/font files are rejected", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, "assets/payload.woff2", "not-a-font");
  writeFile(repo, "bin/tool.exe", "MZ");
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 1);
  const output = result.stdout + result.stderr;
  assert.match(output, /font or binary files must not be committed/);
  assert.match(output, /assets\/payload\.woff2/);
  assert.match(output, /bin\/tool\.exe/);
});

test("npm lifecycle hooks are rejected", (t) => {
  const repo = makeRepo(t);
  writeFile(
    repo,
    "package.json",
    JSON.stringify(
      {
        name: "fixture",
        version: "1.0.0",
        scripts: {
          postinstall: "node ./evil.js",
          preinstall: "echo pwned",
        },
      },
      null,
      2,
    ) + "\n",
  );
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 1);
  const output = result.stdout + result.stderr;
  assert.match(output, /npm lifecycle script in package\.json/);
  assert.match(output, /postinstall/);
  assert.match(output, /preinstall/);
});

test("automatic task settings are rejected", (t) => {
  const repo = makeRepo(t);
  writeFile(
    repo,
    "config/tasks.json",
    JSON.stringify({ runOn: "folderOpen", task: "build" }) + "\n",
  );
  git(repo, ["add", "-A"]);
  const result = runHygiene(repo);
  assert.equal(result.status, 1);
  const output = result.stdout + result.stderr;
  assert.match(output, /auto-run task settings found/);
  assert.match(output, /runOn/);
});

test("unknown REF is handled with explicit error", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, "README.md", "# ok\n");
  commitAll(repo, "clean");
  const result = runHygiene(repo, ["no-such-ref"]);
  assert.equal(result.status, 2);
  assert.match(result.stdout + result.stderr, /unknown ref 'no-such-ref'/);
});

test("blocked content is detected in REF mode", (t) => {
  const repo = makeRepo(t);
  writeFile(repo, "README.md", "# ok\n");
  // create a clean base commit so repo is valid
  commitAll(repo, "base");
  // add a blocked file and commit it
  writeFile(repo, "scripts/payload.ps1", "Invoke-Evil\n");
  const badRef = commitAll(repo, "adds blocked binary/script");
  // remove it from working tree to ensure REF mode is what catches it
  git(repo, ["reset", "--hard", "HEAD~1"]);
  const result = runHygiene(repo, [badRef]);
  assert.equal(result.status, 1);
  assert.match(
    result.stdout + result.stderr,
    /font or binary files must not be committed/,
  );
  assert.match(result.stdout + result.stderr, /scripts\/payload\.ps1/);
});
