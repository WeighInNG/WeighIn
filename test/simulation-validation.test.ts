// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { xdr } from "@stellar/stellar-sdk";
import {
  validateFootprintKeys,
  validateLedgerHeaderHash,
} from "../src/simulation";

function fakeKey(seed: number): string {
  const bytes = Buffer.alloc(32, seed);
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new xdr.ScAddress.scAddressTypeContract(bytes),
      key: xdr.ScVal.scvU32(seed),
      durability: xdr.ContractDataDurability.persistent(),
    }),
  ).toXDR("base64");
}

function makeHeaderEntry(hashBytes?: Buffer): xdr.LedgerHeaderHistoryEntry {
  const header = new xdr.LedgerHeader({
    ledgerVersion: 21,
    previousLedgerHash: Buffer.alloc(32, 1),
    scpValue: new xdr.StellarValue({
      txSetHash: Buffer.alloc(32, 2),
      closeTime: xdr.Uint64.fromString("0"),
      upgrades: [],
      ext: xdr.StellarValueExt.stellarValueBasic(),
    }),
    txSetResultHash: Buffer.alloc(32, 3),
    bucketListHash: Buffer.alloc(32, 4),
    ledgerSeq: 123,
    totalCoins: xdr.Int64.fromString("1000"),
    feePool: xdr.Int64.fromString("0"),
    inflationSeq: 0,
    idPool: xdr.Uint64.fromString("0"),
    baseFee: 100,
    baseReserve: 1000000,
    maxTxSetSize: 100,
    skipList: [
      Buffer.alloc(32, 0),
      Buffer.alloc(32, 0),
      Buffer.alloc(32, 0),
      Buffer.alloc(32, 0),
    ],
    ext: new xdr.LedgerHeaderExt(0),
  });
  const computed = crypto.createHash("sha256").update(header.toXDR()).digest();
  return new xdr.LedgerHeaderHistoryEntry({
    hash: hashBytes ?? computed,
    header,
    ext: new xdr.LedgerHeaderHistoryEntryExt(0),
  });
}

describe("validateFootprintKeys", () => {
  it("accepts valid disjoint unique footprints", () => {
    expect(() =>
      validateFootprintKeys([fakeKey(1), fakeKey(2)], [fakeKey(3)]),
    ).not.toThrow();
  });

  it("rejects duplicates in read-only footprint", () => {
    const key = fakeKey(1);
    expect(() => validateFootprintKeys([key, key], [])).toThrow(
      /duplicate key\(s\) in read-only footprint/,
    );
  });

  it("rejects duplicates in read-write footprint", () => {
    const key = fakeKey(2);
    expect(() => validateFootprintKeys([], [key, key])).toThrow(
      /duplicate key\(s\) in read-write footprint/,
    );
  });

  it("rejects keys overlapping between read-only and read-write footprints", () => {
    const key = fakeKey(3);
    expect(() => validateFootprintKeys([key], [key])).toThrow(
      /present in both read-only and read-write footprints/,
    );
  });

  it("includes custom source label in error messages", () => {
    const key = fakeKey(4);
    expect(() =>
      validateFootprintKeys([key, key], [], "RPC simulation footprint"),
    ).toThrow(
      /Invalid RPC simulation footprint: duplicate key\(s\) in read-only footprint/,
    );
  });
});

describe("validateLedgerHeaderHash", () => {
  it("accepts when row hash is omitted and header hash matches decoded bytes", () => {
    const entry = makeHeaderEntry();
    const result = validateLedgerHeaderHash(entry);
    expect(result.recomputedHash).toBe(result.historyHash);
    expect(result.recomputedHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("accepts when row hash matches recomputed hash (exact-case)", () => {
    const entry = makeHeaderEntry();
    const hash = entry.hash().toString("hex");
    const result = validateLedgerHeaderHash(entry, hash);
    expect(result.recomputedHash).toBe(hash);
  });

  it("accepts when row hash matches recomputed hash (uppercase)", () => {
    const entry = makeHeaderEntry();
    const hash = entry.hash().toString("hex");
    const result = validateLedgerHeaderHash(entry, hash.toUpperCase());
    expect(result.recomputedHash).toBe(hash);
  });

  it("rejects mismatched history-entry hash", () => {
    const badHash = Buffer.alloc(32, 9);
    const entry = makeHeaderEntry(badHash);
    expect(() => validateLedgerHeaderHash(entry)).toThrow(
      /Ledger header hash mismatch: history-entry hash/,
    );
  });

  it("rejects mismatched RPC row hash", () => {
    const entry = makeHeaderEntry();
    const wrongRowHash = "00".repeat(32);
    expect(() => validateLedgerHeaderHash(entry, wrongRowHash)).toThrow(
      /RPC response hash/,
    );
  });
});
