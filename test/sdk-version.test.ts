import { afterEach, describe, expect, it } from "vitest";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  findOwningLock,
  formatSdkVersions,
  parseSdkVersionsFromLock,
  readSdkVersionsFromLock,
} from "../src/sdk-version";

const temporaryDirectories: string[] = [];

function makeTempDirectory(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-sdk-"));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("SDK version lockfile helpers", () => {
  it("parses one package and distinct versions in lock order", () => {
    const single = parseSdkVersionsFromLock(
      '[[package]]\nname = "soroban-sdk"\nversion = "23.0.0"\n',
    );
    expect(single).toEqual(["23.0.0"]);

    const lock = `
[[package]]
name = "soroban-sdk"
version = "23.0.0"

[[package]]
name = "other"
version = "1.0.0"
dependencies = [
 "soroban-sdk",
]

[[package]]
name = "soroban-sdk"
version = "24.0.0"

[[package]]
name = "soroban-sdk"
version = "23.0.0"
`;
    expect(parseSdkVersionsFromLock(lock)).toEqual(["23.0.0", "24.0.0"]);
  });

  it("returns no versions when the lockfile does not exist", () => {
    const missingLock = path.join(makeTempDirectory(), "missing", "Cargo.lock");
    expect(readSdkVersionsFromLock(missingLock)).toEqual([]);
  });

  it("formats empty, single, and multiple version lists", () => {
    expect(formatSdkVersions([])).toBe("unknown");
    expect(formatSdkVersions(["23.0.0"])).toBe("23.0.0");
    expect(formatSdkVersions(["23.0.0", "24.0.0"])).toBe("23.0.0, 24.0.0");
  });

  it("prefers a nested crate lock and falls back to the workspace lock", () => {
    const root = makeTempDirectory();
    const nestedCrate = path.join(root, "contract");
    const workspaceMember = path.join(root, "crates", "member");
    fs.mkdirSync(nestedCrate, { recursive: true });
    fs.mkdirSync(workspaceMember, { recursive: true });
    fs.writeFileSync(path.join(root, "Cargo.toml"), "[workspace]\n");
    fs.writeFileSync(path.join(root, "Cargo.lock"), "");
    fs.writeFileSync(path.join(nestedCrate, "Cargo.toml"), "[package]\n");
    fs.writeFileSync(path.join(nestedCrate, "Cargo.lock"), "");
    fs.writeFileSync(path.join(workspaceMember, "Cargo.toml"), "[package]\n");

    expect(
      findOwningLock(path.join(nestedCrate, "target", "token.wasm")),
    ).toEqual({
      manifestPath: path.join(nestedCrate, "Cargo.toml"),
      lockPath: path.join(nestedCrate, "Cargo.lock"),
    });
    expect(
      findOwningLock(path.join(workspaceMember, "target", "member.wasm")),
    ).toEqual({
      manifestPath: path.join(workspaceMember, "Cargo.toml"),
      lockPath: path.join(root, "Cargo.lock"),
    });
  });
});
