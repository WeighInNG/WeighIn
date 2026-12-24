import { spawnSync } from "child_process";
import * as fs from "fs";
import * as net from "net";
import * as os from "os";
import * as path from "path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.resolve(
  __dirname,
  "..",
  "scripts",
  "quick-benchmark.sh",
);

const tempDirs: string[] = [];
const servers: net.Server[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** Copy the script into a temp repo root with stubbed npm/node on PATH. */
function makeStubbedRoot(): { root: string; logPath: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-quick-"));
  tempDirs.push(root);
  fs.mkdirSync(path.join(root, "scripts"));
  fs.mkdirSync(path.join(root, "bin"));
  fs.copyFileSync(scriptPath, path.join(root, "scripts", "quick-benchmark.sh"));

  const logPath = path.join(root, "calls.log");
  for (const name of ["npm", "node"]) {
    const stub = path.join(root, "bin", name);
    fs.writeFileSync(
      stub,
      `#!/usr/bin/env bash\necho "${name} $*" >> "${logPath}"\n`,
    );
    fs.chmodSync(stub, 0o755);
  }
  return { root, logPath };
}

function runScript(root: string, port: number) {
  return spawnSync("bash", [path.join(root, "scripts", "quick-benchmark.sh")], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${path.join(root, "bin")}:${process.env.PATH ?? ""}`,
      WEIGHIN_RPC_PORT: String(port),
      NO_COLOR: "1",
    },
  });
}

async function listenOnEphemeralPort(): Promise<number> {
  const server = net.createServer();
  servers.push(server);
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  return (server.address() as net.AddressInfo).port;
}

async function closedPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const port = (server.address() as net.AddressInfo).port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

describe("scripts/quick-benchmark.sh", () => {
  it("is a bash script with a shebang", () => {
    expect(fs.readFileSync(scriptPath, "utf8")).toContain(
      "#!/usr/bin/env bash",
    );
  });

  it("checks the RPC port, builds, then runs WeighIn in order", async () => {
    const { root, logPath } = makeStubbedRoot();
    const port = await listenOnEphemeralPort();

    const result = runScript(root, port);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("WeighIn quick benchmark");
    expect(result.stdout).toContain(`Local RPC port ${port} is listening.`);
    expect(result.stdout).toContain("WeighIn quick benchmark complete");
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toEqual([
      "npm run build",
      "node dist/cli.js --fixtures weighin-fixtures.json --config weighin.toml",
    ]);
  });

  it("fails before building when the RPC port is not listening", async () => {
    const { root, logPath } = makeStubbedRoot();
    const port = await closedPort();

    const result = runScript(root, port);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Local RPC port ${port} is not listening`);
    expect(fs.existsSync(logPath)).toBe(false);
  });
});
