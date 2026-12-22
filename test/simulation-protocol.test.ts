import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { xdr } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it } from "vitest";
import { simulateSnapshot, type SimulationInput } from "../src/simulation";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-sim-proto-"));
  tempDirs.push(dir);
  return dir;
}

function writeStubHelper(scriptBody: string): string {
  const dir = createTempDir();
  const helperPath = path.join(dir, "stub-helper.js");
  fs.writeFileSync(helperPath, `#!${process.execPath}\n${scriptBody}\n`, {
    mode: 0o755,
  });
  return helperPath;
}

function createMinimalInput(): SimulationInput {
  return {
    schema_version: 1,
    header_xdr: "",
    network_passphrase: "Test SDF Network ; September 2015",
    host_function_xdr: "",
    source_account_xdr: "",
    entries: [],
    instruction_leeway: 0,
    seed: [0, 1, 2, 3],
  };
}

function createTransactionDataXdr(
  instructions: number,
  diskReadBytes: number,
  writeBytes: number,
): string {
  const txData = new xdr.SorobanTransactionData({
    ext: new xdr.SorobanTransactionDataExt(0),
    resources: new xdr.SorobanResources({
      footprint: new xdr.LedgerFootprint({
        readOnly: [],
        readWrite: [],
      }),
      instructions,
      diskReadBytes,
      writeBytes,
    }),
    resourceFee: xdr.Int64.fromString("0"),
  });
  return txData.toXDR("base64");
}

function createValidOutputPayload(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: 1,
    source: "soroban-simulation",
    source_version: "28.0.1",
    protocol: 28,
    host_features: ["recording_mode", "testutils"],
    auth_mode: "recording(true,true)",
    cpu_instructions_consumed: 1200,
    memory_bytes_consumed: 4096,
    cpu_limit: 100_000_000,
    memory_limit: 41_943_040,
    instruction_budget: 1500,
    disk_read_bytes: 256,
    write_bytes: 128,
    read_only_keys: [],
    read_write_keys: [],
    retval_xdr: xdr.ScVal.scvVoid().toXDR("base64"),
    transaction_data_xdr: createTransactionDataXdr(1500, 256, 128),
    contract_events_xdr: [],
    modified_entries: 0,
    ...overrides,
  };
}

function createDiagnosticEventXdr(): string {
  const event = new xdr.ContractEvent({
    ext: new xdr.ExtensionPoint(0),
    type: xdr.ContractEventType.diagnostic(),
    body: new xdr.ContractEventBody(
      0,
      new xdr.ContractEventV0({
        topics: [],
        data: xdr.ScVal.scvVoid(),
      }),
    ),
  });
  return event.toXDR("base64");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("simulateSnapshot failure protocol & output validation", () => {
  it.each([
    ["invalid_input", "missing host function XDR"],
    ["incomplete", "missing snapshot ledger entry"],
    ["host_failure", "host trapped during invocation"],
  ] as const)(
    "surfaces structured %s HelperFailureEnvelope errors",
    async (status, message) => {
      const helper = writeStubHelper(`
        process.stdout.write(JSON.stringify({
          protocol_version: 1,
          status: ${JSON.stringify(status)},
          message: ${JSON.stringify(message)}
        }));
        process.exit(1);
      `);

      await expect(
        simulateSnapshot(createMinimalInput(), helper),
      ).rejects.toThrow(`Native helper ${status}: ${message}`);
    },
  );

  it("rejects malformed failure JSON and invalid failure envelopes", async () => {
    const malformedJsonHelper = writeStubHelper(`
      process.stdout.write("{not-valid-json");
      process.exit(1);
    `);

    await expect(
      simulateSnapshot(createMinimalInput(), malformedJsonHelper),
    ).rejects.toThrow(/Invalid native helper failure protocol:/);

    const invalidVersionHelper = writeStubHelper(`
      process.stdout.write(JSON.stringify({
        protocol_version: 2,
        status: "host_failure",
        message: "bad version"
      }));
      process.exit(1);
    `);

    await expect(
      simulateSnapshot(createMinimalInput(), invalidVersionHelper),
    ).rejects.toThrow(
      "Invalid native helper failure protocol: invalid protocol envelope",
    );

    const uncapturedWithoutKeysHelper = writeStubHelper(`
      process.stdout.write(JSON.stringify({
        protocol_version: 1,
        status: "uncaptured",
        keys: [],
        message: "missing keys"
      }));
      process.exit(1);
    `);

    await expect(
      simulateSnapshot(createMinimalInput(), uncapturedWithoutKeysHelper),
    ).rejects.toThrow(
      "Invalid native helper failure protocol: uncaptured envelope has no keys",
    );
  });

  it("rejects mismatched transaction_data_xdr resource fields", async () => {
    const payload = createValidOutputPayload({
      transaction_data_xdr: createTransactionDataXdr(9999, 256, 128),
    });
    const helper = writeStubHelper(`
      process.stdout.write(JSON.stringify(${JSON.stringify(payload)}));
    `);

    await expect(
      simulateSnapshot(createMinimalInput(), helper),
    ).rejects.toThrow(
      "Invalid simulation helper output: resource fields disagree with transaction-data XDR",
    );
  });

  it("rejects diagnostic events in contract_events_xdr", async () => {
    const payload = createValidOutputPayload({
      contract_events_xdr: [createDiagnosticEventXdr()],
    });
    const helper = writeStubHelper(`
      process.stdout.write(JSON.stringify(${JSON.stringify(payload)}));
    `);

    await expect(
      simulateSnapshot(createMinimalInput(), helper),
    ).rejects.toThrow(
      "Invalid simulation helper output: diagnostic event is not a charged contract event",
    );
  });

  it("returns parsed SimulationOutput when helper response and XDR fields match", async () => {
    const payload = createValidOutputPayload();
    const helper = writeStubHelper(`
      process.stdout.write(JSON.stringify(${JSON.stringify(payload)}));
    `);

    const result = await simulateSnapshot(createMinimalInput(), helper);
    expect(result).toEqual(payload);
  });
});
