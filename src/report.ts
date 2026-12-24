// SPDX-License-Identifier: Apache-2.0

import * as core from "@actions/core";
import * as path from "path";

import { writeFileAtomically } from "./atomic-file";

export function benchmarkSummary(count: number): string {
  return `${count} ${count === 1 ? "benchmark" : "benchmarks"} measured`;
}

export function writeReportFile(
  reportPathInput: string,
  headWorkspace: string,
  body: string,
): void {
  if (!reportPathInput) return;
  const targetPath = path.resolve(headWorkspace, reportPathInput);
  try {
    writeFileAtomically(targetPath, body, {
      onCleanupError: (temporaryPath, error) =>
        core.warning(
          `Could not remove temporary report file ${temporaryPath}: ${error.message}`,
        ),
    });
    core.info(`Wrote Markdown report to ${targetPath}`);
  } catch (err: any) {
    throw new Error(
      `Failed to write WeighIn report to ${targetPath}: ${err.message}`,
    );
  }
}

/**
 * Machine-readable CLI output mode.
 *
 * When enabled, diagnostics are routed to stderr so stdout carries only the
 * serialized JSON payload.
 */
export function jsonOutputEnabled(argv: readonly string[]): boolean {
  return argv.includes("--json");
}

export function generateFailureReport(errorMessage: string): string {
  const normalizedErrorMessage = errorMessage.replace(/\r\n?/g, "\n");
  const backtickRuns = normalizedErrorMessage.match(/`+/g);
  const longestBacktickRun = backtickRuns
    ? Math.max(...backtickRuns.map((run) => run.length))
    : 0;
  const fence = "`".repeat(Math.max(3, longestBacktickRun + 1));

  return [
    "# WeighIn Resource Benchmark: Unsuccessful Comparison",
    "",
    "> **Status: FAILED** — A comparison or policy result could not be established due to an execution failure.",
    "",
    "## Failure Details",
    "",
    fence,
    normalizedErrorMessage,
    fence,
    "",
    "## Policy Result",
    "",
    "- **Policies established:** No",
    "- **Thresholds evaluated:** None",
    "- **Benchmark metrics:** None (not measured)",
    "",
    "No passing comparison, deltas, or resource consumption metrics were established.",
    "",
  ].join("\n");
}
