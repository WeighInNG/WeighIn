import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const script = path.join(root, "scripts", "compare-wasm.sh");
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-compare-wasm-"));
  tempDirs.push(dir);
  return dir;
}

function encodeSection(id: number, payload: number[]): number[] {
  return [id, payload.length, ...payload];
}

/**
 * Build a minimal valid WASM binary exporting empty `() -> ()` functions
 * for each name in `exportNames`.
 */
function buildWasmModule(exportNames: string[]): Buffer {
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  if (exportNames.length === 0) {
    return Buffer.from(header);
  }

  const typeSection = encodeSection(0x01, [0x01, 0x60, 0x00, 0x00]);
  const funcSection = encodeSection(0x03, [
    exportNames.length,
    ...exportNames.map(() => 0x00),
  ]);

  const exportPayload: number[] = [exportNames.length];
  exportNames.forEach((name, index) => {
    const nameBytes = Buffer.from(name, "utf8");
    exportPayload.push(nameBytes.length, ...nameBytes, 0x00, index);
  });
  const exportSection = encodeSection(0x07, exportPayload);

  const codePayload: number[] = [exportNames.length];
  for (let i = 0; i < exportNames.length; i += 1) {
    codePayload.push(0x02, 0x00, 0x0b);
  }
  const codeSection = encodeSection(0x0a, codePayload);

  return Buffer.from([
    ...header,
    ...typeSection,
    ...funcSection,
    ...exportSection,
    ...codeSection,
  ]);
}

function runCompareWasm(args: string[]) {
  return spawnSync("bash", [script, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("scripts/compare-wasm.sh", () => {
  it("exits 0 and reports added (+) and removed (-) exported functions", () => {
    const dir = createTempDir();
    const baseWasm = path.join(dir, "base.wasm");
    const headWasm = path.join(dir, "head.wasm");

    fs.writeFileSync(baseWasm, buildWasmModule(["shared", "legacy_fn"]));
    fs.writeFileSync(headWasm, buildWasmModule(["shared", "new_fn"]));

    const result = runCompareWasm([baseWasm, headWasm]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("WASM export comparison");
    expect(result.stdout).toContain("  + new_fn");
    expect(result.stdout).toContain("  - legacy_fn");
    expect(result.stdout).not.toContain("+ shared");
    expect(result.stdout).not.toContain("- shared");
  });

  it("reports (none) when both WASM modules export the same functions", () => {
    const dir = createTempDir();
    const baseWasm = path.join(dir, "base.wasm");
    const headWasm = path.join(dir, "head.wasm");

    fs.writeFileSync(baseWasm, buildWasmModule(["alpha", "beta"]));
    fs.writeFileSync(headWasm, buildWasmModule(["alpha", "beta"]));

    const result = runCompareWasm([baseWasm, headWasm]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Added contract entrypoints:\n  (none)");
    expect(result.stdout).toContain("Removed contract entrypoints:\n  (none)");
  });

  it("exits 2 when called with the wrong number of arguments", () => {
    const noArgs = runCompareWasm([]);
    expect(noArgs.status).toBe(2);
    expect(noArgs.stderr).toContain("Usage:");

    const oneArg = runCompareWasm(["only-one.wasm"]);
    expect(oneArg.status).toBe(2);
    expect(oneArg.stderr).toContain("Usage:");

    const threeArgs = runCompareWasm(["a.wasm", "b.wasm", "c.wasm"]);
    expect(threeArgs.status).toBe(2);
    expect(threeArgs.stderr).toContain("Usage:");
  });

  it("exits 1 when either input WASM file does not exist", () => {
    const dir = createTempDir();
    const existingWasm = path.join(dir, "existing.wasm");
    const missingWasm = path.join(dir, "missing.wasm");
    fs.writeFileSync(existingWasm, buildWasmModule(["ping"]));

    const missingBase = runCompareWasm([missingWasm, existingWasm]);
    expect(missingBase.status).toBe(1);
    expect(missingBase.stderr).toContain(
      `Error: file not found: ${missingWasm}`,
    );

    const missingHead = runCompareWasm([existingWasm, missingWasm]);
    expect(missingHead.status).toBe(1);
    expect(missingHead.stderr).toContain(
      `Error: file not found: ${missingWasm}`,
    );
  });
});
