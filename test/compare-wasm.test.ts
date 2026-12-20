import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "compare-wasm.sh");
const dirs: string[] = [];

afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

function encodeUint(value: number): number[] {
  const bytes: number[] = [];
  do {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (value !== 0);
  return bytes;
}

function section(id: number, payload: number[]): number[] {
  return [id, ...encodeUint(payload.length), ...payload];
}

/** Build a minimal valid WASM module exporting the given function names. */
function wasmModule(exportNames: string[]): Buffer {
  const typeSection = section(1, [0x01, 0x60, 0x00, 0x00]);
  const functionSection = section(3, [
    ...encodeUint(exportNames.length),
    ...exportNames.map(() => 0),
  ]);

  const exportPayload = [...encodeUint(exportNames.length)];
  exportNames.forEach((name, index) => {
    const nameBytes = [...Buffer.from(name, "utf8")];
    exportPayload.push(
      ...encodeUint(nameBytes.length),
      ...nameBytes,
      0x00,
      ...encodeUint(index),
    );
  });
  const exportSection = section(7, exportPayload);

  const codePayload = [...encodeUint(exportNames.length)];
  for (let i = 0; i < exportNames.length; i += 1)
    codePayload.push(0x02, 0x00, 0x0b);
  const codeSection = section(10, codePayload);

  return Buffer.from([
    0x00,
    0x61,
    0x73,
    0x6d,
    0x01,
    0x00,
    0x00,
    0x00,
    ...typeSection,
    ...functionSection,
    ...exportSection,
    ...codeSection,
  ]);
}

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-compare-wasm-"));
  dirs.push(dir);
  return dir;
}

function run(args: string[]) {
  return spawnSync("bash", [script, ...args], { cwd: root, encoding: "utf8" });
}

describe("scripts/compare-wasm.sh", () => {
  it("reports added and removed exported functions", () => {
    const dir = makeTempDir();
    const base = path.join(dir, "base.wasm");
    const head = path.join(dir, "head.wasm");
    fs.writeFileSync(base, wasmModule(["shared_entry", "base_only"]));
    fs.writeFileSync(head, wasmModule(["shared_entry", "head_only"]));

    const result = run([base, head]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Added contract entrypoints:");
    expect(result.stdout).toContain("  + head_only");
    expect(result.stdout).toContain("Removed contract entrypoints:");
    expect(result.stdout).toContain("  - base_only");
    expect(result.stdout).not.toContain("  + base_only");
    expect(result.stdout).not.toContain("  - head_only");
  });

  it("reports no changes when exports match", () => {
    const dir = makeTempDir();
    const base = path.join(dir, "base.wasm");
    const head = path.join(dir, "head.wasm");
    fs.writeFileSync(base, wasmModule(["same_entry"]));
    fs.writeFileSync(head, wasmModule(["same_entry"]));

    const result = run([base, head]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Added contract entrypoints:\n  (none)");
    expect(result.stdout).toContain("Removed contract entrypoints:\n  (none)");
  });

  it("exits 2 on wrong argument counts", () => {
    const dir = makeTempDir();
    const base = path.join(dir, "base.wasm");
    fs.writeFileSync(base, wasmModule(["shared_entry"]));

    for (const args of [[], [base], [base, base, base]]) {
      const result = run(args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("Usage:");
    }
  });

  it("exits 1 when an input file does not exist", () => {
    const dir = makeTempDir();
    const base = path.join(dir, "base.wasm");
    const missing = path.join(dir, "missing.wasm");
    fs.writeFileSync(base, wasmModule(["shared_entry"]));

    const missingBase = run([missing, base]);
    expect(missingBase.status).toBe(1);
    expect(missingBase.stderr).toContain("Error: file not found:");

    const missingHead = run([base, missing]);
    expect(missingHead.status).toBe(1);
    expect(missingHead.stderr).toContain("Error: file not found:");
  });
});
