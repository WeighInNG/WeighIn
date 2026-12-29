import { Keypair, StrKey, xdr } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";
import { calculateContractId, metricsFromSimulation } from "../src/measurement";
import type { SimulationOutput } from "../src/simulation";

it("derives a stable contract ID from both deployer and salt", () => {
  const deployer = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();
  const other = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2)).publicKey();
  const salt = Buffer.alloc(32, 3);
  const id = calculateContractId(deployer, salt);
  expect(id).toMatch(/^C/);
  expect(StrKey.isValidContract(id)).toBe(true);
  expect(calculateContractId(deployer, salt)).toBe(id);
  expect(calculateContractId(other, salt)).not.toBe(id);
  expect(calculateContractId(deployer, Buffer.alloc(32, 4))).not.toBe(id);
});

const event = new xdr.ContractEvent({
  ext: new xdr.ExtensionPoint(0),
  type: xdr.ContractEventType.contract(),
  body: new xdr.ContractEventBody(
    0,
    new xdr.ContractEventV0({ topics: [], data: xdr.ScVal.scvU32(7) }),
  ),
}).toXDR("base64");
const result = xdr.ScVal.scvU32(42).toXDR("base64");
const output: SimulationOutput = {
  schema_version: 1,
  source: "soroban-simulation",
  source_version: "28.0.1",
  protocol: 28,
  host_features: ["recording_mode", "testutils"],
  auth_mode: "recording(true,true)",
  cpu_instructions_consumed: 1200,
  memory_bytes_consumed: 4096,
  cpu_limit: 100000,
  memory_limit: 100000,
  instruction_budget: 1500,
  disk_read_bytes: 256,
  write_bytes: 128,
  read_only_keys: ["read"],
  read_write_keys: ["write"],
  retval_xdr: result,
  transaction_data_xdr: new xdr.SorobanTransactionData({
    ext: new xdr.SorobanTransactionDataExt(0),
    resources: new xdr.SorobanResources({
      footprint: new xdr.LedgerFootprint({ readOnly: [], readWrite: [] }),
      instructions: 1500,
      diskReadBytes: 256,
      writeBytes: 128,
    }),
    resourceFee: xdr.Int64.fromString("0"),
  }).toXDR("base64"),
  contract_events_xdr: [event, event],
  modified_entries: 1,
};
const limits = {
  cpu_instructions: 100000,
  memory_bytes: 100000,
  footprint_entries: 10,
  disk_read_bytes: 1024,
  write_entries: 5,
  write_bytes: 512,
  events_and_return_bytes: 4096,
};

it("reports the eleven schema-5 metrics and counts raw XDR bytes", () => {
  const metrics = metricsFromSimulation(output, limits);
  const measured = {
    cpu_instructions: 1200,
    memory_bytes: 4096,
    ledger_read_entries: 2,
    ledger_read_bytes: 256,
    ledger_write_entries: 1,
    ledger_write_bytes: 128,
    events_count: 2,
    event_data_bytes:
      2 * Buffer.from(event, "base64").length +
      Buffer.from(result, "base64").length,
  };
  expect(Object.keys(metrics)).toHaveLength(11);
  for (const [key, consumed] of Object.entries(measured)) {
    expect(metrics[key as keyof typeof metrics]).toMatchObject({
      availability: "measured",
      consumed,
    });
  }
  for (const key of [
    "historical_data_read_bytes",
    "contract_data_hard_limit",
    "tx_size_bytes",
  ] as const) {
    expect(metrics[key]).toMatchObject({
      availability: "unavailable",
      consumed: null,
      limit: null,
    });
  }
  expect(metrics.events_count).toMatchObject({
    limit: null,
    limit_reason: expect.stringMatching(/.+/),
  });
  expect(metrics.event_data_bytes.limit).toBe(limits.events_and_return_bytes);
});

it("rejects a footprint key present in both sets", () => {
  expect(() =>
    metricsFromSimulation({ ...output, read_write_keys: ["read"] }, limits),
  ).toThrow(/both read-only and read-write/);
});
