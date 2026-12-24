import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/threshold";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "init-config.js");
const dirs: string[] = [];

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-init-"));
  dirs.push(dir);
  return dir;
}

function run(dir: string, args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: dir,
    encoding: "utf8",
  });
}

afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

describe("init-config", () => {
  it("creates the default config and it can be loaded", () => {
    const dir = tempDir();
    expect(run(dir, []).status).toBe(0);
    expect(fs.existsSync(path.join(dir, "weighin.toml"))).toBe(true);
    expect(loadConfig(path.join(dir, "weighin.toml"))).not.toBeNull();
  });

  it("refuses overwrite without --force and overwrites with --force", () => {
    const dir = tempDir();
    expect(run(dir, []).status).toBe(0);
    expect(run(dir, []).status).toBe(1);
    expect(run(dir, ["--force"]).status).toBe(0);
  });

  it("creates custom nested output", () => {
    const dir = tempDir();
    expect(run(dir, ["--output", "nested/dir/custom.toml"]).status).toBe(0);
    expect(fs.existsSync(path.join(dir, "nested", "dir", "custom.toml"))).toBe(
      true,
    );
  });

  it("handles help and invalid arguments", () => {
    const dir = tempDir();
    for (const arg of ["--help", "-h"]) {
      const result = run(dir, [arg]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Usage:");
    }
    expect(run(dir, ["--output"]).status).toBe(1);
    expect(run(dir, ["--unknown"]).status).toBe(1);
  });
});
