// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { Keypair, xdr } from "@stellar/stellar-sdk";
import { validateLedgerKeyEntryCorrespondence } from "../src/simulation";

function hash32(seed: number): Buffer {
  return crypto.createHash("sha256").update(String(seed)).digest();
}

function accountId() {
  return Keypair.random().xdrPublicKey();
}

function trustlineAsset(): xdr.TrustLineAsset {
  return xdr.TrustLineAsset.assetTypeNative();
}

function ledgerKeyAccount(id = accountId()) {
  return xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: id }));
}

function ledgerDataAccount(id: xdr.PublicKey) {
  return xdr.LedgerEntryData.account(
    new xdr.AccountEntry({
      accountId: id,
      balance: xdr.Int64.fromString("100"),
      seqNum: xdr.SequenceNumber.fromString("1"),
      numSubEntries: 0,
      inflationDest: null,
      flags: 0,
      homeDomain: "",
      thresholds: Buffer.from([1, 0, 0, 0]),
      signers: [],
      ext: new xdr.AccountEntryExt(0),
    }),
  );
}

function ledgerKeyTrustline(id = accountId()) {
  return xdr.LedgerKey.trustline(
    new xdr.LedgerKeyTrustLine({ accountId: id, asset: trustlineAsset() }),
  );
}

function ledgerDataTrustline(id: xdr.PublicKey) {
  return xdr.LedgerEntryData.trustline(
    new xdr.TrustLineEntry({
      accountId: id,
      asset: trustlineAsset(),
      balance: xdr.Int64.fromString("10"),
      limit: xdr.Int64.fromString("100"),
      flags: 0,
      ext: new xdr.TrustLineEntryExt(0),
    }),
  );
}

function ledgerKeyOffer(id = accountId(), offerId = xdr.Int64.fromString("7")) {
  return xdr.LedgerKey.offer(new xdr.LedgerKeyOffer({ sellerId: id, offerId }));
}

function ledgerDataOffer(
  id: xdr.PublicKey,
  offerId = xdr.Int64.fromString("7"),
) {
  return xdr.LedgerEntryData.offer(
    new xdr.OfferEntry({
      sellerId: id,
      offerId,
      selling: xdr.Asset.assetTypeNative(),
      buying: xdr.Asset.assetTypeNative(),
      amount: xdr.Int64.fromString("1"),
      price: new xdr.Price({ n: 1, d: 1 }),
      flags: 0,
      ext: new xdr.OfferEntryExt(0),
    }),
  );
}

function ledgerKeyData(id = accountId(), name = "hello") {
  return xdr.LedgerKey.data(
    new xdr.LedgerKeyData({ accountId: id, dataName: name }),
  );
}

function ledgerDataData(id: xdr.PublicKey, name = "hello") {
  return xdr.LedgerEntryData.data(
    new xdr.DataEntry({
      accountId: id,
      dataName: name,
      dataValue: Buffer.from([1, 2, 3]),
      ext: new xdr.DataEntryExt(0),
    }),
  );
}

function balanceId(seed = 1): xdr.ClaimableBalanceId {
  return xdr.ClaimableBalanceId.claimableBalanceIdTypeV0(hash32(seed));
}

function ledgerKeyClaimableBalance(id = balanceId()) {
  return xdr.LedgerKey.claimableBalance(
    new xdr.LedgerKeyClaimableBalance({ balanceId: id }),
  );
}

function ledgerDataClaimableBalance(id: xdr.ClaimableBalanceId) {
  const claimant = xdr.Claimant.claimantTypeV0(
    new xdr.ClaimantV0({
      destination: accountId(),
      predicate: xdr.ClaimPredicate.claimPredicateUnconditional(),
    }),
  );
  return xdr.LedgerEntryData.claimableBalance(
    new xdr.ClaimableBalanceEntry({
      balanceId: id,
      claimants: [claimant],
      asset: xdr.Asset.assetTypeNative(),
      amount: xdr.Int64.fromString("5"),
      ext: new xdr.ClaimableBalanceEntryExt(0),
    }),
  );
}

function contractAddress(seed = 11): xdr.ScAddress {
  return new xdr.ScAddress.scAddressTypeContract(hash32(seed));
}

function ledgerKeyContractData(
  contract = contractAddress(),
  key = xdr.ScVal.scvSymbol("k"),
  durability = xdr.ContractDataDurability.persistent(),
) {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({ contract, key, durability }),
  );
}

function ledgerDataContractData(
  contract: xdr.ScAddress,
  key: xdr.ScVal,
  durability: xdr.ContractDataDurability,
) {
  return xdr.LedgerEntryData.contractData(
    new xdr.ContractDataEntry({
      ext: new xdr.ExtensionPoint(0),
      contract,
      key,
      durability,
      val: xdr.ScVal.scvU32(1),
    }),
  );
}

function ledgerKeyContractCode(hash = hash32(22)) {
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }));
}

function ledgerDataContractCode(hash: Buffer) {
  return xdr.LedgerEntryData.contractCode(
    new xdr.ContractCodeEntry({
      ext: new xdr.ContractCodeEntryExt(0),
      hash,
      code: Buffer.from([0x00, 0x61, 0x73, 0x6d]),
    }),
  );
}

function ledgerKeyConfigSetting(
  id = xdr.ConfigSettingId.configSettingContractExecutionLanes(),
) {
  return xdr.LedgerKey.configSetting(
    new xdr.LedgerKeyConfigSetting({ configSettingId: id }),
  );
}

function ledgerDataConfigSetting() {
  return xdr.LedgerEntryData.configSetting(
    new xdr.ConfigSettingEntry.configSettingContractExecutionLanes(
      new xdr.ConfigSettingContractExecutionLanesV0({
        ledgerMaxTxCount: 1,
      }),
    ),
  );
}

function ledgerKeyTtl(hash = hash32(33)) {
  return xdr.LedgerKey.ttl(new xdr.LedgerKeyTtl({ keyHash: hash }));
}

function ledgerDataTtl(hash: Buffer) {
  return xdr.LedgerEntryData.ttl(
    new xdr.TtlEntry({ keyHash: hash, liveUntilLedgerSeq: 999 }),
  );
}

function expectMatch(key: xdr.LedgerKey, data: xdr.LedgerEntryData) {
  expect(() =>
    validateLedgerKeyEntryCorrespondence(
      key.toXDR("base64"),
      data.toXDR("base64"),
    ),
  ).not.toThrow();
}

function expectMismatch(
  key: xdr.LedgerKey,
  data: xdr.LedgerEntryData,
  message: RegExp,
) {
  expect(() =>
    validateLedgerKeyEntryCorrespondence(
      key.toXDR("base64"),
      data.toXDR("base64"),
    ),
  ).toThrow(message);
}

describe("validateLedgerKeyEntryCorrespondence", () => {
  it("accepts matching account key/data", () => {
    const id = accountId();
    expectMatch(ledgerKeyAccount(id), ledgerDataAccount(id));
  });
  it("rejects mismatched account identity", () => {
    expectMismatch(
      ledgerKeyAccount(accountId()),
      ledgerDataAccount(accountId()),
      /account identity/,
    );
  });

  it("accepts matching trustline key/data", () => {
    const id = accountId();
    expectMatch(ledgerKeyTrustline(id), ledgerDataTrustline(id));
  });
  it("rejects mismatched trustline identity", () => {
    expectMismatch(
      ledgerKeyTrustline(accountId()),
      ledgerDataTrustline(accountId()),
      /trustline identity/,
    );
  });

  it("accepts matching offer key/data", () => {
    const id = accountId();
    expectMatch(ledgerKeyOffer(id), ledgerDataOffer(id));
  });
  it("rejects mismatched offer identity", () => {
    expectMismatch(
      ledgerKeyOffer(accountId()),
      ledgerDataOffer(accountId()),
      /offer identity/,
    );
  });

  it("accepts matching data key/data", () => {
    const id = accountId();
    expectMatch(ledgerKeyData(id, "name"), ledgerDataData(id, "name"));
  });
  it("rejects mismatched data identity", () => {
    expectMismatch(
      ledgerKeyData(accountId(), "a"),
      ledgerDataData(accountId(), "b"),
      /data identity/,
    );
  });

  it("accepts matching claimable balance key/data", () => {
    const id = balanceId(1);
    expectMatch(ledgerKeyClaimableBalance(id), ledgerDataClaimableBalance(id));
  });
  it("rejects mismatched claimable balance identity", () => {
    expectMismatch(
      ledgerKeyClaimableBalance(balanceId(1)),
      ledgerDataClaimableBalance(balanceId(2)),
      /claimable-balance identity/,
    );
  });

  it("accepts matching contract data key/data", () => {
    const contract = contractAddress(11);
    const key = xdr.ScVal.scvSymbol("counter");
    expectMatch(
      ledgerKeyContractData(
        contract,
        key,
        xdr.ContractDataDurability.persistent(),
      ),
      ledgerDataContractData(
        contract,
        key,
        xdr.ContractDataDurability.persistent(),
      ),
    );
  });
  it("rejects mismatched contract data identity", () => {
    const contract = contractAddress(11);
    expectMismatch(
      ledgerKeyContractData(
        contract,
        xdr.ScVal.scvSymbol("a"),
        xdr.ContractDataDurability.persistent(),
      ),
      ledgerDataContractData(
        contract,
        xdr.ScVal.scvSymbol("b"),
        xdr.ContractDataDurability.persistent(),
      ),
      /contract-data identity/,
    );
  });
  it("rejects contract data durability mismatch", () => {
    const contract = contractAddress(11);
    const key = xdr.ScVal.scvSymbol("k");
    expectMismatch(
      ledgerKeyContractData(
        contract,
        key,
        xdr.ContractDataDurability.persistent(),
      ),
      ledgerDataContractData(
        contract,
        key,
        xdr.ContractDataDurability.temporary(),
      ),
      /contract-data identity/,
    );
  });

  it("accepts matching contract code key/data", () => {
    const hash = hash32(22);
    expectMatch(ledgerKeyContractCode(hash), ledgerDataContractCode(hash));
  });
  it("rejects mismatched contract code hash", () => {
    expectMismatch(
      ledgerKeyContractCode(hash32(1)),
      ledgerDataContractCode(hash32(2)),
      /contract-code hash/,
    );
  });

  it("accepts matching config setting key/data", () => {
    expectMatch(ledgerKeyConfigSetting(), ledgerDataConfigSetting());
  });
  it("rejects mismatched config setting identity", () => {
    const key = ledgerKeyConfigSetting(
      xdr.ConfigSettingId.configSettingContractExecutionLanes(),
    );
    const data = xdr.LedgerEntryData.configSetting(
      xdr.ConfigSettingEntry.configSettingContractComputeV0(
        new xdr.ConfigSettingContractComputeV0({
          ledgerMaxInstructions: xdr.Int64.fromString("1"),
          txMaxInstructions: xdr.Int64.fromString("1"),
          feeRatePerInstructionsIncrement: xdr.Int64.fromString("1"),
          txMemoryLimit: 1,
        }),
      ),
    );
    expectMismatch(key, data, /config-setting identity/);
  });

  it("accepts matching ttl key/data", () => {
    const hash = hash32(33);
    expectMatch(ledgerKeyTtl(hash), ledgerDataTtl(hash));
  });
  it("rejects mismatched ttl identity", () => {
    expectMismatch(
      ledgerKeyTtl(hash32(1)),
      ledgerDataTtl(hash32(2)),
      /TTL identity/,
    );
  });

  it("rejects cross-variant mismatch (account key with ttl data)", () => {
    const id = accountId();
    expectMismatch(
      ledgerKeyAccount(id),
      ledgerDataTtl(hash32(9)),
      /account identity/,
    );
  });

  it("rejects unsupported ledger key variants", () => {
    // liquidityPool is a LedgerKey variant not supported by validateLedgerKeyEntryCorrespondence
    const poolId = hash32(77);
    const key = xdr.LedgerKey.liquidityPool(
      new xdr.LedgerKeyLiquidityPool({ liquidityPoolId: poolId }),
    );
    const data = ledgerDataTtl(hash32(1)); // data type doesn't matter; key variant is checked
    expect(() =>
      validateLedgerKeyEntryCorrespondence(
        key.toXDR("base64"),
        data.toXDR("base64"),
      ),
    ).toThrow(/Unsupported LedgerKey variant/);
  });
});
