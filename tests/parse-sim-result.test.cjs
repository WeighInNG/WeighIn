"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

const {
  SimulationParseError,
  parseSimulationResult,
  parseSimulationText,
} = require("../scripts/parse-sim-result.js");

const SCRIPT = path.join(__dirname, "..", "scripts", "parse-sim-result.js");

test("extracts compute and resources from a legacy cost response", () => {
  const result = parseSimulationResult({
    cost: { cpuInsns: "1234", memBytes: "5678" },
    resources: { readBytes: 10, writeBytes: 20 },
  });

  assert.equal(result.schema_version, 5);
  assert.deepEqual(result.metrics.cpu_instructions, {
    availability: "measured",
    consumed: 1234,
    limit: null,
    source: "simulation.cost.cpuInsns",
  });
  assert.equal(result.metrics.memory_bytes.consumed, 5678);
  assert.equal(result.metrics.ledger_read_bytes.consumed, 10);
  assert.equal(result.metrics.ledger_write_bytes.consumed, 20);
});

test("unwraps a JSON-RPC envelope", () => {
  const result = parseSimulationResult({
    jsonrpc: "2.0",
    id: 1,
    result: {
      cost: { cpuInsns: 7, memBytes: 8 },
      transactionData: { resources: { writeBytes: 3 } },
    },
  });

  assert.equal(result.metrics.cpu_instructions.consumed, 7);
  assert.equal(result.metrics.memory_bytes.consumed, 8);
  assert.equal(result.metrics.ledger_read_bytes.availability, "unavailable");
  assert.equal(result.metrics.ledger_write_bytes.consumed, 3);
});

test("reports unavailable metrics for a protocol 22+ response", () => {
  const result = parseSimulationResult({
    transactionData: "AAAAAgAAAAB=",
    minResourceFee: "100",
    latestLedger: 42,
  });

  assert.deepEqual(Object.keys(result.metrics), [
    "cpu_instructions",
    "memory_bytes",
    "ledger_read_bytes",
    "ledger_write_bytes",
  ]);
  for (const entry of Object.values(result.metrics)) {
    assert.equal(entry.availability, "unavailable");
    assert.equal(entry.consumed, null);
    assert.equal(entry.limit, null);
    assert.match(entry.reason, /does not expose/);
  }
});

test("rejects malformed counts and payloads", () => {
  for (const cost of [
    { cpuInsns: "-1" },
    { cpuInsns: "1.5" },
    { memBytes: "abc" },
  ]) {
    assert.throws(
      () => parseSimulationResult({ cost }),
      SimulationParseError,
      JSON.stringify(cost),
    );
  }
  assert.throws(() => parseSimulationResult([]), SimulationParseError);
  assert.throws(() => parseSimulationResult(null), SimulationParseError);
  assert.throws(
    () => parseSimulationResult({ error: { message: "bad sequence" } }),
    /simulation failed: bad sequence/,
  );
  assert.throws(() => parseSimulationText("not json"), /not valid JSON/);
});

test("CLI prints records for stdin input", () => {
  const stdout = execFileSync(process.execPath, [SCRIPT], {
    input: JSON.stringify({
      cost: { cpuInsns: 5, memBytes: 6 },
      resources: { readBytes: 1 },
    }),
    encoding: "utf8",
  });

  const parsed = JSON.parse(stdout);
  assert.equal(parsed.metrics.cpu_instructions.consumed, 5);
  assert.equal(parsed.metrics.ledger_read_bytes.consumed, 1);
});

test("CLI explains its usage", () => {
  const stdout = execFileSync(process.execPath, [SCRIPT, "--help"], {
    encoding: "utf8",
  });

  assert.match(stdout, /Usage: node scripts\/parse-sim-result\.js/);
  assert.match(stdout, /--sim-only/);
});
