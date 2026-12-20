// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const SCRIPT_PATH = path.resolve(__dirname, "../scripts/list-wasm-fns.js");

/**
 * Builds a minimal valid WebAssembly module exporting two functions
 * (`transfer` and `balance`) plus a non-function memory export (`memory`).
 */
function buildSampleWasmModule(): Buffer {
  // Section 1 (Type): 1 type: () -> ()
  const typeSection = [0x01, 0x04, 0x01, 0x60, 0x00, 0x00];
  // Section 3 (Function): 2 functions of type index 0
  const funcSection = [0x03, 0x03, 0x02, 0x00, 0x00];
  // Section 5 (Memory): 1 memory with min=1 page
  const memSection = [0x05, 0x03, 0x01, 0x00, 0x01];
  // Section 7 (Export): "transfer" (func 0), "balance" (func 1), "memory" (mem 0)
  const enc = (s: string) => [s.length, ...Buffer.from(s, "utf8")];
  const exportEntries = [
    ...enc("transfer"),
    0x00,
    0x00,
    ...enc("balance"),
    0x00,
    0x01,
    ...enc("memory"),
    0x02,
    0x00,
  ];
  const exportBody = [0x03, ...exportEntries];
  const exportSection = [0x07, exportBody.length, ...exportBody];
  // Section 10 (Code): 2 empty function bodies (size 2: 0 locals, end 0x0b)
  const codeSection = [0x0a, 0x07, 0x02, 0x02, 0x00, 0x0b, 0x02, 0x00, 0x0b];

  return Buffer.from([
    0x00,
    0x61,
    0x73,
    0x6d, // magic \0asm
    0x01,
    0x00,
    0x00,
    0x00, // version 1
    ...typeSection,
    ...funcSection,
    ...memSection,
    ...exportSection,
    ...codeSection,
  ]);
}

describe("scripts/list-wasm-fns.js (#391)", () => {
  it("lists exported callable function names from a compiled WASM file and excludes non-function exports", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-wasm-fns-"));
    const wasmFile = path.join(tmpDir, "sample.wasm");
    try {
      fs.writeFileSync(wasmFile, buildSampleWasmModule());

      const textOut = execFileSync(process.execPath, [SCRIPT_PATH, wasmFile], {
        encoding: "utf8",
      });
      expect(textOut.trim().split("\n")).toEqual(["transfer", "balance"]);

      const jsonOut = execFileSync(
        process.execPath,
        [SCRIPT_PATH, wasmFile, "--json"],
        { encoding: "utf8" },
      );
      expect(JSON.parse(jsonOut)).toEqual(["transfer", "balance"]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("exits non-zero when the WASM file does not exist", () => {
    let failed = false;
    try {
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, "/nonexistent/contract.wasm"],
        { stdio: "pipe" },
      );
    } catch (error: any) {
      failed = true;
      expect(error.status).toBe(1);
      expect(String(error.stderr)).toContain("WASM file not found");
    }
    expect(failed).toBe(true);
  });
});
