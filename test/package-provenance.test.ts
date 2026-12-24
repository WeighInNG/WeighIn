import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "package-provenance.cjs");
const dirs: string[] = [];

function run(scriptPath: string, cwd: string, args: string[] = []) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function tempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-prov-"));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.copyFileSync(script, path.join(dir, "scripts", "package-provenance.cjs"));
  fs.writeFileSync(path.join(dir, "package.json"), "{}\n");
  fs.writeFileSync(path.join(dir, "package-lock.json"), "{}\n");
  fs.writeFileSync(path.join(dir, "action.yml"), "name: test\n");
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src", "index.ts"), "export {};\n");
  fs.mkdirSync(path.join(dir, "native", "simulation", "src"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(dir, "native", "simulation", "Cargo.toml"),
    "[package]\n",
  );
  fs.writeFileSync(
    path.join(dir, "native", "simulation", "Cargo.lock"),
    "{}\n",
  );
  fs.writeFileSync(path.join(dir, "native", "simulation", "src", "lib.rs"), "");
  fs.mkdirSync(path.join(dir, "bundled"));
  fs.writeFileSync(path.join(dir, "bundled", "index.js"), "");
  fs.writeFileSync(path.join(dir, "bundled", "comment-action.js"), "");
  return dir;
}

afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

describe("package provenance", () => {
  it("verifies the current repository", () => {
    const result = run(script, root, ["--verify"]);
    expect(result.status).toBe(0);
    expect(result.stderr).toContain("Package provenance verified");
  });

  it("generates and verifies an isolated repository", () => {
    const dir = tempRepo();
    const copied = path.join(dir, "scripts", "package-provenance.cjs");
    expect(run(copied, dir).status).toBe(0);
    expect(run(copied, dir, ["--verify"]).status).toBe(0);
  });

  it("fails when the manifest is missing", () => {
    const dir = tempRepo();
    const copied = path.join(dir, "scripts", "package-provenance.cjs");
    expect(run(copied, dir).status).toBe(0);
    fs.unlinkSync(path.join(dir, "provenance-manifest.json"));
    expect(run(copied, dir, ["--verify"]).status).not.toBe(0);
  });

  it("fails when a tracked file is modified", () => {
    const dir = tempRepo();
    const copied = path.join(dir, "scripts", "package-provenance.cjs");
    expect(run(copied, dir).status).toBe(0);
    fs.appendFileSync(path.join(dir, "package.json"), "tampered");
    expect(run(copied, dir, ["--verify"]).status).not.toBe(0);
  });

  it("fails for an invalid source revision", () => {
    const dir = tempRepo();
    const copied = path.join(dir, "scripts", "package-provenance.cjs");
    expect(run(copied, dir).status).toBe(0);
    const manifestPath = path.join(dir, "provenance-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.source_revision = "not-a-sha";
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    expect(run(copied, dir, ["--verify"]).status).not.toBe(0);
  });
});
