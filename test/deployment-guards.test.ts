import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import {
  assertReusableTtl,
  assertValidMinTtl,
  DEFAULT_DEPLOYMENT_TIMEOUT_SECONDS,
  DEFAULT_MIN_CONTRACT_TTL_LEDGERS,
  normalizeSourceAccount,
  parseDeploymentTimeoutSeconds,
  validateDeploymentTimeoutSeconds,
} from "../src/measurement";

describe("deployment timeout guards", () => {
  it("uses the default timeout for an empty string", () => {
    expect(parseDeploymentTimeoutSeconds("")).toBe(
      DEFAULT_DEPLOYMENT_TIMEOUT_SECONDS,
    );
  });

  it("accepts timeout boundaries", () => {
    expect(parseDeploymentTimeoutSeconds("1")).toBe(1);
    expect(parseDeploymentTimeoutSeconds("600")).toBe(600);
    expect(() => validateDeploymentTimeoutSeconds(1)).not.toThrow();
    expect(() => validateDeploymentTimeoutSeconds(600)).not.toThrow();
  });

  it.each(["0", "601", "-1", "10.5", " 30", "NaN", "not-a-number"])(
    "rejects invalid timeout string %s",
    (raw) => {
      expect(() => parseDeploymentTimeoutSeconds(raw)).toThrow();
    },
  );

  it.each([0, 601, -1, 10.5, NaN, Infinity])(
    "rejects invalid timeout number %s",
    (seconds) => {
      expect(() => validateDeploymentTimeoutSeconds(seconds)).toThrow();
    },
  );

  it.each([" 30", "NaN", "not-a-number"])(
    "rejects non-numeric timeout value %s passed to validation",
    (value) => {
      expect(() =>
        validateDeploymentTimeoutSeconds(value as unknown as number),
      ).toThrow();
    },
  );
});

describe("minimum TTL guards", () => {
  it("accepts zero and positive integers", () => {
    expect(() => assertValidMinTtl(0)).not.toThrow();
    expect(() =>
      assertValidMinTtl(DEFAULT_MIN_CONTRACT_TTL_LEDGERS),
    ).not.toThrow();
  });

  it.each([-1, 1.5, NaN, "100", null, undefined])(
    "rejects invalid minimum TTL %s",
    (value) => {
      expect(() => assertValidMinTtl(value)).toThrow();
    },
  );
});

describe("reusable TTL guards", () => {
  const args = {
    label: "instance",
    contractId: "C".repeat(56),
    liveUntilLedgerSeq: 1100,
    latestLedger: 1000,
    minTtlLedgers: 100,
  };

  it("accepts a remaining TTL equal to the minimum", () => {
    expect(() => assertReusableTtl(args)).not.toThrow();
  });

  it("reports remaining and minimum counts when TTL is too short", () => {
    expect(() =>
      assertReusableTtl({
        ...args,
        liveUntilLedgerSeq: 1099,
      }),
    ).toThrow(/99 ledgers remaining, minimum 100/);
  });

  it.each([
    { liveUntilLedgerSeq: undefined, latestLedger: 1000 },
    { liveUntilLedgerSeq: "1100", latestLedger: 1000 },
    { liveUntilLedgerSeq: 1100, latestLedger: undefined },
    { liveUntilLedgerSeq: 1100, latestLedger: "1000" },
    { liveUntilLedgerSeq: NaN, latestLedger: 1000 },
    { liveUntilLedgerSeq: 1100, latestLedger: NaN },
  ])("rejects missing or non-numeric TTL metadata", (metadata) => {
    expect(() =>
      assertReusableTtl({
        ...args,
        ...metadata,
      }),
    ).toThrow(/no TTL metadata/);
  });
});

describe("source account guard", () => {
  it("normalizes a valid Ed25519 public key", () => {
    const publicKey = Keypair.random().publicKey();
    expect(normalizeSourceAccount(publicKey)).toBe(publicKey);
    expect(normalizeSourceAccount(`  ${publicKey}  `)).toBe(publicKey);
  });

  it.each(["", "   ", "C".repeat(56), "not-an-account"])(
    "rejects invalid source account %s",
    (publicKey) => {
      expect(() => normalizeSourceAccount(publicKey)).toThrow(
        /Invalid invocation source account/,
      );
    },
  );
});
