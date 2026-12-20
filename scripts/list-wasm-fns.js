#!/usr/bin/env node

// SPDX-License-Identifier: Apache-2.0
"use strict";

const fs = require("fs");
const path = require("path");

function printHelp() {
  process.stdout.write(
    "Usage: node scripts/list-wasm-fns.js <path-to-contract.wasm> [--json]\n\n" +
      "Inspects a compiled Soroban/WebAssembly module and prints its exported\n" +
      "callable function names.\n\n" +
      "Options:\n" +
      "  --json       Print exported function names as a JSON array\n" +
      "  -h, --help   Show this help message\n",
  );
}

/**
 * Compiles raw WebAssembly bytes and returns the sorted list of exported
 * function names.
 *
 * @param {Uint8Array | Buffer} bytes
 * @returns {Promise<string[]>}
 */
async function listWasmExportFunctionsFromBytes(bytes) {
  const mod = await WebAssembly.compile(bytes);
  return WebAssembly.Module.exports(mod)
    .filter((entry) => entry.kind === "function")
    .map((entry) => entry.name);
}

/**
 * Reads a `.wasm` file from disk and returns its exported function names.
 *
 * @param {string} wasmPath
 * @returns {Promise<string[]>}
 */
async function listWasmExportFunctions(wasmPath) {
  const resolved = path.resolve(wasmPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`WASM file not found: ${resolved}`);
  }
  const bytes = fs.readFileSync(resolved);
  return listWasmExportFunctionsFromBytes(bytes);
}

async function main(argv = process.argv.slice(2)) {
  let jsonOutput = false;
  const positional = [];

  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") {
      printHelp();
      return 0;
    }
    if (arg === "--json") {
      jsonOutput = true;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positional.push(arg);
  }

  if (positional.length !== 1) {
    throw new Error("Expected exactly one .wasm file path argument.");
  }

  const fns = await listWasmExportFunctions(positional[0]);
  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(fns, null, 2)}\n`);
  } else if (fns.length === 0) {
    process.stdout.write("No exported functions found.\n");
  } else {
    for (const fn of fns) {
      process.stdout.write(`${fn}\n`);
    }
  }
  return 0;
}

if (require.main === module) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      process.stderr.write(
        `Error: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      process.exitCode = 1;
    },
  );
}

module.exports = {
  listWasmExportFunctions,
  listWasmExportFunctionsFromBytes,
  main,
};
