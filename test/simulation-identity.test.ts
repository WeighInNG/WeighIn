import { describe, it, expect } from "vitest";
import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { captureHelperIdentity } from "../src/simulation";

describe("captureHelperIdentity (#632)", () => {
  it("returns the exact lowercase SHA-256 hex digest for a regular file", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-id-test-"));
    try {
      const helperFile = path.join(tmpDir, "helper-bin");
      const content = Buffer.from("weighin-simulation-helper-binary-content");
      fs.writeFileSync(helperFile, content);

      const expectedDigest = crypto
        .createHash("sha256")
        .update(content)
        .digest("hex");

      const actualDigest = captureHelperIdentity(helperFile);
      expect(actualDigest).toBe(expectedDigest);
      expect(actualDigest).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("throws an explicit error when the path is a directory", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-id-dir-"));
    try {
      expect(() => captureHelperIdentity(tmpDir)).toThrow(
        `Simulation helper at ${tmpDir} is not a regular file`,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("throws an explicit error when the path does not exist", () => {
    const missingPath = path.join(
      os.tmpdir(),
      `weighin-missing-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    );
    expect(() => captureHelperIdentity(missingPath)).toThrow(
      new RegExp(
        `Failed to capture simulation helper identity for ${missingPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
      ),
    );
  });
});
