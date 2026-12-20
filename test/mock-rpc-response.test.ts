import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "mock-rpc-response.js");

function run(args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

describe("mock-rpc-response CLI", () => {
  it.each(["--help", "-h"])("prints usage for %s", (arg) => {
    const result = run([arg]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("--cpu");
    expect(result.stdout).toContain("[cpu] [memory] [bytes]");
  });

  it("rejects more than three positional arguments", () => {
    const result = run(["1", "2", "3", "4"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("at most 3 positional arguments");
  });
});
