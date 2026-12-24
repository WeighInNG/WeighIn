import { describe, it, expect, vi, afterEach } from "vitest";
import { Account, Address, Keypair, StrKey, rpc } from "@stellar/stellar-sdk";
import {
  commitSetupInvocations,
  ensureContractDeployed,
} from "../src/measurement";

const TEST_WASM = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));

const diagnosticCases = [
  {
    name: "preserves query parameter keys while redacting values",
    rpcUrl:
      "https://rpc.example.invalid/rpc?api_key=query-secret&network=testnet",
    transportMessage: "transport failed",
    expectedEndpoint:
      "https://rpc.example.invalid/rpc?api_key=REDACTED&network=REDACTED",
    expectedDiagnostic: "transport failed",
    forbidden: ["query-secret", "testnet"],
  },
  {
    name: "removes URL userinfo credentials",
    rpcUrl: "https://rpc-user:rpc-password@rpc.example.invalid/rpc",
    transportMessage: "connection refused",
    expectedEndpoint: "https://rpc.example.invalid/rpc",
    expectedDiagnostic: "connection refused",
    forbidden: ["rpc-user", "rpc-password"],
  },
  {
    name: "removes URL fragments",
    rpcUrl: "https://rpc.example.invalid/rpc#fragment-secret",
    transportMessage: "connection refused",
    expectedEndpoint: "https://rpc.example.invalid/rpc",
    expectedDiagnostic: "connection refused",
    forbidden: ["fragment-secret"],
  },
  {
    name: "redacts standalone credential tokens echoed by transport errors",
    rpcUrl:
      "https://rpc-user:standalone-password@rpc.example.invalid/rpc?token=standalone-query-token",
    transportMessage:
      "transport echoed rpc-user, standalone-password, and standalone-query-token",
    expectedEndpoint: "https://rpc.example.invalid/rpc?token=REDACTED",
    expectedDiagnostic: "transport echoed REDACTED, REDACTED, and REDACTED",
    forbidden: ["rpc-user", "standalone-password", "standalone-query-token"],
  },
  {
    name: "redacts URL-encoded password and query secrets echoed by transport errors",
    rpcUrl:
      "https://rpc-user:p%40ss%3Aword@rpc.example.invalid/rpc?token=top%2Fsecret%3D",
    transportMessage: "transport echoed p%40ss%3Aword and top%2Fsecret%3D",
    expectedEndpoint: "https://rpc.example.invalid/rpc?token=REDACTED",
    expectedDiagnostic: "transport echoed REDACTED and REDACTED",
    forbidden: ["p%40ss%3Aword", "top%2Fsecret%3D", "p@ss:word"],
  },
];

type SubmissionPath = {
  name: string;
  phasePrefix: string;
  submit: (
    server: rpc.Server,
    rpcUrl: string,
    deployer: Keypair,
  ) => Promise<unknown>;
};

const submissionPaths: SubmissionPath[] = [
  {
    name: "submitAndConfirm (WASM upload)",
    phasePrefix: "WASM upload submission failed at ",
    submit: (server, rpcUrl, deployer) =>
      ensureContractDeployed({
        server,
        deployer,
        deployerAddress: Address.fromString(deployer.publicKey()),
        wasmBytes: TEST_WASM,
        wasmHash: Buffer.alloc(32, 1),
        salt: Buffer.alloc(32, 2),
        contractId: CONTRACT_ID,
        rpcUrl,
      }),
  },
  {
    name: "submitSetupAndConfirmWithHash (setup invocation)",
    phasePrefix:
      "setup invocation step (hello) on contract-logical submission failed at ",
    submit: (server, rpcUrl, deployer) =>
      commitSetupInvocations({
        server,
        deployer,
        contractId: CONTRACT_ID,
        logicalId: "contract-logical",
        setupInvocations: [
          {
            id: "step",
            function_name: "hello",
            args: [],
          },
        ],
        rpcUrl,
      }),
  },
];

async function createMockedServer(transportMessage: string) {
  const server = new rpc.Server("https://rpc.example.invalid");
  vi.spyOn(server, "getLedgerEntries").mockResolvedValue({
    entries: [],
    latestLedger: 1,
  } as any);
  vi.spyOn(server, "getAccount").mockImplementation(
    async (publicKey: string) => new Account(publicKey, "1") as any,
  );
  vi.spyOn(server, "prepareTransaction").mockImplementation(
    async (transaction: any) => transaction,
  );
  vi.spyOn(server, "sendTransaction").mockRejectedValue(
    new Error(transportMessage),
  );
  return server;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(submissionPaths)("$name submission diagnostics", (path) => {
  it.each(diagnosticCases)("$name", async (diagnosticCase) => {
    const server = await createMockedServer(diagnosticCase.transportMessage);
    const deployer = Keypair.random();

    let caught: unknown;
    try {
      await path.submit(server, diagnosticCase.rpcUrl, deployer);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message).toBe(
      `${path.phasePrefix}${diagnosticCase.expectedEndpoint}: ${diagnosticCase.expectedDiagnostic}`,
    );
    for (const secret of diagnosticCase.forbidden) {
      expect(message).not.toContain(secret);
    }
  });
});
