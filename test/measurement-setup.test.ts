import { describe, it, expect, vi } from "vitest";
import { Account, Keypair, StrKey, xdr } from "@stellar/stellar-sdk";
import {
  buildInvocationTransaction,
  preflightSetupArguments,
} from "../src/measurement";

describe("preflightSetupArguments (#631)", () => {
  it("passes for valid literal setup arguments and skips bound arguments", () => {
    expect(() =>
      preflightSetupArguments("fixture-1", [
        {
          id: "token",
          wasm_path: "token.wasm",
          setup_invocations: [
            {
              id: "init",
              function_name: "initialize",
              args: [
                { type: "u32", value: 42 },
                {
                  type: "address",
                  binding: { contract: "admin", source: "address" },
                },
              ],
            },
          ],
        },
      ]),
    ).not.toThrow();
  });

  it("aggregates invalid literal argument errors across multiple contracts and setup steps while skipping bound arguments", () => {
    const fn = () =>
      preflightSetupArguments("fixture-1", [
        {
          logical_id: "contract-a",
          wasm_path: "a.wasm",
          setup_invocations: [
            {
              id: "step-1",
              function_name: "set_amount",
              args: [
                {
                  type: "address",
                  binding: { contract: "other", source: "address" },
                },
                { type: "u64", value: "not-a-number" },
              ],
            },
            {
              function_name: "set_owner",
              args: [{ type: "address", value: "bad-address" }],
            },
          ],
        },
        {
          id: "contract-b",
          wasm_path: "b.wasm",
          setup_invocations: [
            {
              function_name: "set_bytes",
              args: [{ type: "bytes", value: "abc" }],
            },
          ],
        },
      ]);

    expect(fn).toThrow(
      /Preflight validation failed for configured setup invocations:/,
    );
    try {
      fn();
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      expect(msg).toContain(
        "[fixture-1 / contract-a / id:step-1 (set_amount) arg 1]",
      );
      expect(msg).toContain(
        "[fixture-1 / contract-a / setup[1] (set_owner) arg 0]",
      );
      expect(msg).toContain(
        "[fixture-1 / id:contract-b / setup[0] (set_bytes) arg 0]",
      );
      expect(msg).not.toContain("id:step-1 (set_amount) arg 0]"); // bound arg in step-1 was skipped
    }
  });
});

describe("buildInvocationTransaction (#631)", () => {
  const sourcePublicKey = Keypair.random().publicKey();
  const contractId = StrKey.encodeContract(Buffer.alloc(32, 1));

  it("rejects pre-aborted signals before calling getAccount", async () => {
    const controller = new AbortController();
    controller.abort(new Error("aborted early"));
    const getAccount = vi.fn();

    await expect(
      buildInvocationTransaction({
        server: { getAccount } as any,
        sourceAccount: sourcePublicKey,
        contractId,
        invocation: { function_name: "ping", args: [] },
        rpcUrl: "https://rpc.example.invalid",
        signal: controller.signal,
      }),
    ).rejects.toThrow("aborted early");
    expect(getAccount).not.toHaveBeenCalled();
  });

  it("redacts RPC credentials on getAccount failures", async () => {
    const rpcUrl =
      "https://user:supersecret@rpc.example.invalid/soroban/rpc?apiKey=secret123";
    const getAccount = vi
      .fn()
      .mockRejectedValue(
        new Error(
          "request to https://user:supersecret@rpc.example.invalid/soroban/rpc?apiKey=secret123 failed",
        ),
      );

    let thrown: Error | undefined;
    try {
      await buildInvocationTransaction({
        server: { getAccount } as any,
        sourceAccount: sourcePublicKey,
        contractId,
        invocation: { function_name: "ping", args: [] },
        rpcUrl,
      });
    } catch (err: any) {
      thrown = err;
    }

    expect(thrown).toBeDefined();
    expect(thrown!.message).toContain(
      `Invocation source account is not available on the network: ${sourcePublicKey}`,
    );
    expect(thrown!.message).not.toContain("supersecret");
    expect(thrown!.message).not.toContain("secret123");
  });

  it("builds an invokeContractFunction transaction for valid literal arguments", async () => {
    const getAccount = vi
      .fn()
      .mockResolvedValue(new Account(sourcePublicKey, "10"));

    const tx = await buildInvocationTransaction({
      server: { getAccount } as any,
      sourceAccount: sourcePublicKey,
      contractId,
      invocation: {
        function_name: "add",
        args: [
          { type: "u32", value: 3 },
          { type: "u32", value: 4 },
        ],
      },
      rpcUrl: "https://rpc.example.invalid",
    });

    expect(getAccount).toHaveBeenCalledWith(sourcePublicKey);
    expect(tx.operations).toHaveLength(1);
    const op = tx.operations[0] as unknown as {
      type: string;
      func?: xdr.HostFunction;
    };
    expect(op.type).toBe("invokeHostFunction");
    expect(op.func?.switch()).toBe(
      xdr.HostFunctionType.hostFunctionTypeInvokeContract(),
    );
    const invokeArgs = op.func?.invokeContract();
    expect(invokeArgs?.functionName().toString()).toBe("add");
    expect(invokeArgs?.args()).toHaveLength(2);
  });
});
