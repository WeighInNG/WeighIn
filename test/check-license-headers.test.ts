import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "check-license-headers.js");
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

describe("check-license-headers", () => {
  it("exports checkFile for module use", () => {
    const { checkFile } = require("../scripts/check-license-headers.js");
    expect(typeof checkFile).toBe("function");
  });

  it("accepts passing files and nested directories", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-license-"));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, "nested"));
    fs.writeFileSync(
      path.join(dir, "one.ts"),
      "// SPDX-License-Identifier: Apache-2.0\n",
    );
    fs.writeFileSync(
      path.join(dir, "nested", "two.ts"),
      "// SPDX-License-Identifier: Apache-2.0\n",
    );
    expect(run(["--dir", dir]).status).toBe(0);
  });

  it("rejects a file missing its header", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-license-"));
    dirs.push(dir);
    fs.writeFileSync(path.join(dir, "bad.ts"), "export {};\n");
    expect(run(["--dir", dir]).status).toBe(1);
  });

  it("rejects empty and nonexistent directories", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-license-"));
    dirs.push(dir);
    expect(run(["--dir", dir]).status).toBe(1);
    expect(run(["--dir", path.join(dir, "missing")]).status).toBe(1);
  });

  it("prints help and rejects unknown flags", () => {
    expect(run(["--help"]).status).toBe(0);
    expect(run(["--unknown"]).status).toBe(1);
  });
});
