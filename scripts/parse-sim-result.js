#!/usr/bin/env node

// SPDX-License-Identifier: Apache-2.0

"use strict";

// Converts a raw `stellar contract invoke --sim-only` (simulateTransaction)
// response into WeighIn metric records so a developer can inspect one
// invocation without running the full benchmark pipeline.
//
// Only the values the response actually exposes are reported. Protocol 22+
// removed the legacy `cost` object from simulateTransaction responses, so
// cpu_instructions and memory_bytes are reported as unavailable unless the
// response still carries them. Read/write bytes come from the transaction
// resources when the response exposes them as JSON; they cannot be decoded
// from bare base64 XDR without the Stellar SDK, so that case is unavailable.

const fs = require("node:fs");

const SCHEMA_VERSION = 5;

const METRIC_SOURCES = {
  cpu_instructions: "simulation.cost.cpuInsns",
  memory_bytes: "simulation.cost.memBytes",
  ledger_read_bytes: "simulation.resources.readBytes",
  ledger_write_bytes: "simulation.resources.writeBytes",
};

class SimulationParseError extends Error {}

function unwrapEnvelope(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new SimulationParseError("simulation output must be a JSON object");
  }
  if (raw.error !== undefined) {
    const message =
      raw.error && raw.error.message ? raw.error.message : "RPC error";
    throw new SimulationParseError(`simulation failed: ${message}`);
  }
  if (raw.jsonrpc !== undefined && raw.result !== undefined) {
    return unwrapEnvelope(raw.result);
  }
  return raw;
}

function readCount(value, label) {
  if (value === undefined || value === null) return null;
  const text = typeof value === "string" ? value.trim() : value;
  if (text === "") return null;
  const parsed = typeof text === "number" ? text : Number(text);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new SimulationParseError(
      `${label} must be a non-negative integer, got ${value}`,
    );
  }
  return parsed;
}

function pick(object, path) {
  let current = object;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = current[key];
  }
  return current;
}

function resolveResources(document) {
  const candidates = [
    ["resources"],
    ["resourceFee", "resources"],
    ["transactionData", "resources"],
  ];
  for (const path of candidates) {
    const value = pick(document, path);
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      return value;
    }
  }
  return null;
}

function metricEntry(key, consumed, reason) {
  if (consumed === null) {
    return {
      availability: "unavailable",
      consumed: null,
      limit: null,
      reason,
    };
  }
  return {
    availability: "measured",
    consumed,
    limit: null,
    source: METRIC_SOURCES[key],
  };
}

/**
 * Build WeighIn metric entries from one simulation response.
 * @param {unknown} raw parsed simulateTransaction output
 * @returns {{schema_version: number, metrics: Record<string, object>}}
 */
function parseSimulationResult(raw) {
  const document = unwrapEnvelope(raw);
  const resources = resolveResources(document);

  const consumed = {
    cpu_instructions: readCount(
      pick(document, ["cost", "cpuInsns"]),
      "cost.cpuInsns",
    ),
    memory_bytes: readCount(
      pick(document, ["cost", "memBytes"]),
      "cost.memBytes",
    ),
    ledger_read_bytes: readCount(
      resources ? resources.readBytes : undefined,
      "resources.readBytes",
    ),
    ledger_write_bytes: readCount(
      resources ? resources.writeBytes : undefined,
      "resources.writeBytes",
    ),
  };

  const missingCompute =
    "Response does not expose measured compute; use WeighIn measurement";
  const missingResources =
    "Response does not expose transaction resources as JSON";

  return {
    schema_version: SCHEMA_VERSION,
    metrics: {
      cpu_instructions: metricEntry(
        "cpu_instructions",
        consumed.cpu_instructions,
        missingCompute,
      ),
      memory_bytes: metricEntry(
        "memory_bytes",
        consumed.memory_bytes,
        missingCompute,
      ),
      ledger_read_bytes: metricEntry(
        "ledger_read_bytes",
        consumed.ledger_read_bytes,
        missingResources,
      ),
      ledger_write_bytes: metricEntry(
        "ledger_write_bytes",
        consumed.ledger_write_bytes,
        missingResources,
      ),
    },
  };
}

function parseSimulationText(text) {
  try {
    return parseSimulationResult(JSON.parse(text));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new SimulationParseError(
        `simulation output is not valid JSON: ${error.message}`,
      );
    }
    throw error;
  }
}

function printHelp() {
  process.stdout.write(
    "Usage: node scripts/parse-sim-result.js [FILE]\n\n" +
      "Reads a raw `stellar contract invoke --sim-only` JSON response from FILE\n" +
      "(or stdin) and prints WeighIn metric records as JSON.\n\n" +
      "Options:\n" +
      "  -h, --help   Show this help text\n\n" +
      "Example:\n" +
      "  stellar contract invoke --send=no --id 1 --fn hello --arg world \\\n" +
      "    | node scripts/parse-sim-result.js\n",
  );
}

function readInput(file) {
  if (file) return fs.readFileSync(file, "utf8");
  return fs.readFileSync(0, "utf8");
}

function main(argv) {
  const args = argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    printHelp();
    return 0;
  }
  if (args.length > 1) {
    process.stderr.write(
      `Error: expected at most one file argument, got ${args.length}\n`,
    );
    return 2;
  }
  try {
    const result = parseSimulationText(readInput(args[0]));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`Error: ${error.message}\n`);
    return 1;
  }
}

module.exports = {
  SCHEMA_VERSION,
  METRIC_SOURCES,
  SimulationParseError,
  parseSimulationResult,
  parseSimulationText,
};

if (require.main === module) {
  process.exitCode = main(process.argv);
}
