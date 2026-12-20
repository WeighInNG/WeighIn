// SPDX-License-Identifier: Apache-2.0

import { describe, it, expect, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { diffBenchmarks } from "../src/diff";
import { enforceThresholds } from "../src/threshold";
import { renderComment, COMMENT_MARKER } from "../src/comment";

const SCRIPT_PATH = path.resolve(__dirname, "../scripts/generate-mock-diff.js");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weighin-mock-diff-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("scripts/generate-mock-diff.js (#394)", () => {
  it("generates valid pass, warning, and fail base/head metric artifacts", () => {
    for (const level of ["pass", "warning", "fail"] as const) {
      const outDir = makeTempDir();
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, "--level", level, "--out-dir", outDir],
        { encoding: "utf8" },
      );

      const basePath = path.join(outDir, "base-metrics.json");
      const headPath = path.join(outDir, "head-metrics.json");
      expect(fs.existsSync(basePath)).toBe(true);
      expect(fs.existsSync(headPath)).toBe(true);

      const base = JSON.parse(fs.readFileSync(basePath, "utf8"));
      const head = JSON.parse(fs.readFileSync(headPath, "utf8"));
      const diff = diffBenchmarks(base, head);
      const violations = enforceThresholds(diff, {
        thresholds: {
          global: {
            max_allowed_cpu_increase_pct: 10,
            max_allowed_memory_increase_pct: 10,
          },
        },
      });
      const comment = renderComment(diff, violations, "main", "deadbeef1234");
      expect(comment).toContain(COMMENT_MARKER);

      if (level === "pass") {
        expect(diff.hasRegression).toBe(false);
        expect(violations).toHaveLength(0);
      } else if (level === "warning") {
        expect(diff.hasRegression).toBe(true);
        expect(violations).toHaveLength(0);
      } else {
        expect(diff.hasRegression).toBe(true);
        expect(violations.length).toBeGreaterThan(0);
      }
    }
  });

  it("renders a full PR comment preview directly via --preview", () => {
    const outDir = makeTempDir();
    const preview = execFileSync(
      process.execPath,
      [SCRIPT_PATH, "--level", "fail", "--out-dir", outDir, "--preview"],
      { encoding: "utf8" },
    );

    expect(preview).toContain(COMMENT_MARKER);
    expect(preview).toContain("mock-token-contract");
    expect(preview).toContain("### ❌ Violations");
    expect(preview).toContain("🔴");
  });

  it("rejects an invalid --level argument with a non-zero exit code", () => {
    const outDir = makeTempDir();
    let failed = false;
    try {
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, "--level", "invalid", "--out-dir", outDir],
        { encoding: "utf8", stdio: "pipe" },
      );
    } catch (err: unknown) {
      failed = true;
      const e = err as { status?: number; stderr?: string };
      expect(e.status).not.toBe(0);
      expect(e.stderr).toContain("Invalid --level");
    }
    expect(failed).toBe(true);
  });
});
