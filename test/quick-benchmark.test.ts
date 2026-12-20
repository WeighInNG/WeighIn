// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import * as net from "node:net";
import * as path from "node:path";

const SCRIPT_PATH = path.resolve(__dirname, "../scripts/quick-benchmark.sh");

function findUnusedPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close(() => reject(new Error("Unexpected server address")));
        return;
      }
      const { port } = addr;
      server.close(() => resolve(port));
    });
  });
}

describe("scripts/quick-benchmark.sh (#390)", () => {
  it("passes bash syntax verification", () => {
    const result = spawnSync("bash", ["-n", SCRIPT_PATH], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
  });

  it("fails fast with a Docker Quickstart hint when the RPC port is closed", async () => {
    const closedPort = await findUnusedPort();
    const result = spawnSync("bash", [SCRIPT_PATH], {
      encoding: "utf8",
      env: {
        ...process.env,
        WEIGHIN_RPC_HOST: "127.0.0.1",
        WEIGHIN_RPC_PORT: String(closedPort),
      },
    });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("WeighIn Quick Benchmark");
    expect(result.stderr).toContain("not listening");
    expect(result.stderr).toContain("stellar/quickstart");
  });

  it("verifies an open RPC port, runs build, and invokes the CLI with fixtures and config", async () => {
    const server = net.createServer();
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });

    try {
      const addr = server.address() as net.AddressInfo;
      const stdout = execFileSync("bash", [SCRIPT_PATH, "--extra-flag"], {
        encoding: "utf8",
        env: {
          ...process.env,
          WEIGHIN_RPC_HOST: "127.0.0.1",
          WEIGHIN_RPC_PORT: String(addr.port),
          WEIGHIN_BUILD_CMD: "echo STUB_BUILD_RAN",
          WEIGHIN_CLI_CMD: "echo STUB_CLI_RAN",
        },
      });

      expect(stdout).toContain("WeighIn Quick Benchmark");
      expect(stdout).toContain(`Local RPC port ${addr.port} is listening.`);
      expect(stdout).toContain("STUB_BUILD_RAN");
      expect(stdout).toContain(
        "STUB_CLI_RAN --fixtures weighin-fixtures.json --config weighin.toml --extra-flag",
      );
      expect(stdout).toContain("Quick benchmark finished.");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
