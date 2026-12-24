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

  it("rejects empty --cpu value", () => {
    const result = run(["--cpu", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects whitespace-only --cpu value", () => {
    const result = run(["--cpu", "   "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects empty --memory value", () => {
    const result = run(["--memory", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects whitespace-only --memory value", () => {
    const result = run(["--memory", "  "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects empty --bytes value", () => {
    const result = run(["--bytes", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects whitespace-only --bytes value", () => {
    const result = run(["--bytes", " "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects empty --id value", () => {
    const result = run(["--id", ""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects whitespace-only --id value", () => {
    const result = run(["--id", "   "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects empty positional numeric argument", () => {
    const result = run([""]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("rejects whitespace-only positional numeric argument", () => {
    const result = run(["  "]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("empty or whitespace-only string");
  });

  it("accepts valid numeric arguments", () => {
    const result = run(["--cpu", "100", "--memory", "200", "--bytes", "50"]);
    expect(result.status).toBe(0);
    const response = JSON.parse(result.stdout);
    expect(response.result.cost.cpuInsns).toBe("100");
    expect(response.result.cost.memBytes).toBe("200");
    expect(response.result.resourceConsumption.transactionBytes).toBe("50");
  });

  it("accepts valid positional arguments", () => {
    const result = run(["100", "200", "50"]);
    expect(result.status).toBe(0);
    const response = JSON.parse(result.stdout);
    expect(response.result.cost.cpuInsns).toBe("100");
    expect(response.result.cost.memBytes).toBe("200");
    expect(response.result.resourceConsumption.transactionBytes).toBe("50");
  });
});
