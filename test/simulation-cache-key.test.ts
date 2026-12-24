import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { computeHelperCacheKey } from "../src/simulation";

const tempDirs: string[] = [];

function fixtureFiles() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-cache-key-"));
  tempDirs.push(dir);
  const manifestPath = path.join(dir, "Cargo.toml");
  const lockPath = path.join(dir, "Cargo.lock");
  const sourcePath = path.join(dir, "main.rs");
  fs.writeFileSync(manifestPath, "manifest-v1");
  fs.writeFileSync(lockPath, "lock-v1");
  fs.writeFileSync(sourcePath, "source-v1");
  return { dir, manifestPath, lockPath, sourcePath };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("computeHelperCacheKey", () => {
  it("matches the deterministic platform-toolchain-target key format", () => {
    const files = fixtureFiles();
    const key = computeHelperCacheKey({
      os: "linux",
      arch: "x64",
      toolchain: "1.95.0",
      target: "x86_64-unknown-linux-gnu",
      ...files,
      features: [],
      flags: [],
    });

    expect(key).toMatch(
      /^linux-x64-cargo-simulation-helper-1\.95\.0-x86_64-unknown-linux-gnu-[a-f0-9]{64}$/,
    );
  });

  it("sorts features and flags independently of input array order", () => {
    const files = fixtureFiles();
    const forward = computeHelperCacheKey({
      ...files,
      features: ["testutils", "alloc"],
      flags: ["--locked", "--release"],
    });
    const reverse = computeHelperCacheKey({
      ...files,
      features: ["alloc", "testutils"],
      flags: ["--release", "--locked"],
    });

    expect(reverse).toBe(forward);
  });

  it("invalidates when any compatibility input or file content changes", () => {
    const files = fixtureFiles();
    const base = computeHelperCacheKey({
      ...files,
      os: "linux",
      arch: "x64",
      toolchain: "1.95.0",
      target: "x86_64-unknown-linux-gnu",
      features: ["testutils"],
      flags: ["--release"],
    });

    expect(computeHelperCacheKey({ ...files, os: "darwin" })).not.toBe(base);
    expect(computeHelperCacheKey({ ...files, arch: "arm64" })).not.toBe(base);
    expect(computeHelperCacheKey({ ...files, toolchain: "1.96.0" })).not.toBe(
      base,
    );
    expect(
      computeHelperCacheKey({ ...files, target: "aarch64-unknown-linux-gnu" }),
    ).not.toBe(base);
    expect(computeHelperCacheKey({ ...files, features: ["alloc"] })).not.toBe(
      base,
    );
    expect(computeHelperCacheKey({ ...files, flags: ["--debug"] })).not.toBe(
      base,
    );

    fs.writeFileSync(files.manifestPath, "manifest-v2");
    expect(computeHelperCacheKey(files)).not.toBe(base);
    fs.writeFileSync(files.lockPath, "lock-v2");
    expect(computeHelperCacheKey(files)).not.toBe(base);
    fs.writeFileSync(files.sourcePath, "source-v2");
    expect(computeHelperCacheKey(files)).not.toBe(base);
  });

  it("handles missing compatibility files without throwing", () => {
    const files = fixtureFiles();
    const populated = computeHelperCacheKey(files);

    fs.rmSync(files.manifestPath);
    const missingManifest = computeHelperCacheKey(files);
    fs.rmSync(files.lockPath);
    const missingLock = computeHelperCacheKey(files);
    fs.rmSync(files.sourcePath);
    const missingSource = computeHelperCacheKey(files);

    expect(missingManifest).not.toBe(populated);
    expect(missingLock).not.toBe(missingManifest);
    expect(missingSource).not.toBe(missingLock);
  });
});
