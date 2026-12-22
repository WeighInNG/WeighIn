import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "check-bundle-size.js");
const dirs: string[] = [];

function run(args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

describe("check-bundle-size", () => {
  it("runs the default bundle check", () => {
    const result = run([]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Bundle size check:");
  });

  it("checks a custom path", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-size-"));
    dirs.push(dir);
    const file = path.join(dir, "bundle.js");
    fs.writeFileSync(file, "x".repeat(1024));
    const result = run(["--path", file, "--max-mb", "1"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(file);
  });

  it("warns by default and fails in strict mode", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-size-"));
    dirs.push(dir);
    const file = path.join(dir, "bundle.js");
    fs.writeFileSync(file, "x".repeat(2048));
    const warning = run(["--path", file, "--max-mb", "0.000001"]);
    expect(warning.status).toBe(0);
    expect(warning.stderr).toContain("WARNING:");
    const strict = run(["--path", file, "--max-mb", "0.000001", "--strict"]);
    expect(strict.status).toBe(1);
  });

  it("rejects invalid thresholds", () => {
    for (const value of ["0", "-1", "abc", "Infinity"]) {
      expect(run(["--max-mb", value]).status).toBe(1);
    }
  });

  it("prints help", () => {
    const result = run(["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("--strict");
  });

  it("rejects empty --path value", () => {
    const result = run(["--path", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only");
  });

  it("rejects whitespace-only --path value", () => {
    const result = run(["--path", "   "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only");
  });

  it("rejects empty --max-mb value", () => {
    const result = run(["--max-mb", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only");
  });

  it("rejects whitespace-only --max-mb value", () => {
    const result = run(["--max-mb", "  "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only");
  });

  it("rejects duplicate --path flags", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-size-"));
    dirs.push(dir);
    const file = path.join(dir, "bundle.js");
    fs.writeFileSync(file, "x");
    const result = run(["--path", file, "--path", file]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--path specified more than once");
  });

  it("rejects duplicate --max-mb flags", () => {
    const result = run(["--max-mb", "5", "--max-mb", "10"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--max-mb specified more than once");
  });

  it("accepts valid --path and --max-mb arguments", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-size-"));
    dirs.push(dir);
    const file = path.join(dir, "bundle.js");
    fs.writeFileSync(file, "x".repeat(1024));
    const result = run(["--path", file, "--max-mb", "1"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Status:    OK");
  });
});
