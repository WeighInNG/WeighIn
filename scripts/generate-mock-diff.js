#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const VALID_LEVELS = new Set(["pass", "warning", "fail"]);

const DEFAULT_LIMITS = {
  cpu_instructions: 100_000_000,
  memory_bytes: 41_943_040,
  ledger_read_entries: 100,
  ledger_read_bytes: 200_000,
  ledger_write_entries: 50,
  ledger_write_bytes: 132_096,
  historical_data_read_bytes: 200_000,
  contract_data_hard_limit: 65_536,
  tx_size_bytes: 131_072,
  events_count: 100,
  event_data_bytes: 8_192,
};

const BASE_CONSUMED = {
  transfer: {
    cpu_instructions: 1_200_000,
    memory_bytes: 262_144,
    ledger_read_entries: 4,
    ledger_read_bytes: 1_024,
    ledger_write_entries: 2,
    ledger_write_bytes: 512,
    historical_data_read_bytes: 0,
    contract_data_hard_limit: 256,
    tx_size_bytes: 420,
    events_count: 1,
    event_data_bytes: 96,
  },
  balance: {
    cpu_instructions: 450_000,
    memory_bytes: 131_072,
    ledger_read_entries: 2,
    ledger_read_bytes: 512,
    ledger_write_entries: 0,
    ledger_write_bytes: 0,
    historical_data_read_bytes: 0,
    contract_data_hard_limit: 128,
    tx_size_bytes: 300,
    events_count: 0,
    event_data_bytes: 0,
  },
};

const LEVEL_MULTIPLIERS = {
  pass: {
    transfer: {
      cpu_instructions: 0.96,
      memory_bytes: 0.98,
    },
    balance: {
      cpu_instructions: 1.0,
      memory_bytes: 1.0,
    },
  },
  warning: {
    transfer: {
      cpu_instructions: 1.06,
      memory_bytes: 1.05,
      ledger_read_bytes: 1.04,
    },
    balance: {
      cpu_instructions: 1.0,
      memory_bytes: 1.0,
    },
  },
  fail: {
    transfer: {
      cpu_instructions: 1.35,
      memory_bytes: 1.28,
      ledger_write_bytes: 1.5,
      tx_size_bytes: 1.25,
    },
    balance: {
      cpu_instructions: 1.18,
      memory_bytes: 1.12,
    },
  },
};

const PREVIEW_THRESHOLD_CONFIG = {
  thresholds: {
    global: {
      max_allowed_cpu_increase_pct: 10,
      max_allowed_memory_increase_pct: 10,
    },
  },
};

function printHelp() {
  console.log(
    [
      "Usage: node scripts/generate-mock-diff.js [options]",
      "",
      "Generate mock base-metrics.json and head-metrics.json artifacts for",
      "testing WeighIn PR comment formatting without running WASM/RPC builds.",
      "",
      "Options:",
      "  --level <pass|warning|fail>  Regression severity to simulate (default: pass)",
      "  --out-dir <path>             Directory for output JSON files (default: .)",
      "  --preview                    Render and print the PR comment preview to stdout",
      "  --preview-out <path>         Write the rendered PR comment preview to a file",
      "  --base-ref <ref>             Base branch name for preview (default: main)",
      "  --head-sha <sha>             Head commit SHA for preview (default: deadbeef1234)",
      "  -h, --help                   Show this help message",
    ].join("\n"),
  );
}

function parseArgs(argv) {
  const options = {
    level: "pass",
    outDir: ".",
    preview: false,
    previewOut: null,
    baseRef: "main",
    headSha: "deadbeef1234",
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--preview") {
      options.preview = true;
    } else if (arg === "--level") {
      const next = argv[++i];
      if (!next || !VALID_LEVELS.has(next)) {
        throw new Error(
          `Invalid --level value "${next ?? ""}". Expected one of: pass, warning, fail.`,
        );
      }
      options.level = next;
    } else if (arg.startsWith("--level=")) {
      const value = arg.slice("--level=".length);
      if (!VALID_LEVELS.has(value)) {
        throw new Error(
          `Invalid --level value "${value}". Expected one of: pass, warning, fail.`,
        );
      }
      options.level = value;
    } else if (arg === "--out-dir") {
      const next = argv[++i];
      if (!next) throw new Error("--out-dir requires a directory path.");
      options.outDir = next;
    } else if (arg.startsWith("--out-dir=")) {
      options.outDir = arg.slice("--out-dir=".length);
    } else if (arg === "--preview-out") {
      const next = argv[++i];
      if (!next) throw new Error("--preview-out requires a file path.");
      options.previewOut = next;
      options.preview = true;
    } else if (arg.startsWith("--preview-out=")) {
      options.previewOut = arg.slice("--preview-out=".length);
      options.preview = true;
    } else if (arg === "--base-ref") {
      const next = argv[++i];
      if (!next) throw new Error("--base-ref requires a value.");
      options.baseRef = next;
    } else if (arg === "--head-sha") {
      const next = argv[++i];
      if (!next) throw new Error("--head-sha requires a value.");
      options.headSha = next;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function buildMetricRecord(consumedMap, multipliers = {}) {
  const metrics = {};
  for (const [key, limit] of Object.entries(DEFAULT_LIMITS)) {
    const baseVal = consumedMap[key] ?? 0;
    const factor = multipliers[key] ?? 1.0;
    metrics[key] = {
      consumed: Math.round(baseVal * factor),
      limit,
    };
  }
  return metrics;
}

function buildMockMetrics(level = "pass", opts = {}) {
  if (!VALID_LEVELS.has(level)) {
    throw new Error(
      `Invalid level "${level}". Expected one of: pass, warning, fail.`,
    );
  }

  const baseCommit = opts.baseCommit || "1111111aaaaaaa";
  const headCommit = opts.headSha || "deadbeef1234";
  const nowSec = Math.floor(Date.now() / 1000);
  const levelFactors = LEVEL_MULTIPLIERS[level];

  const baseBenchmarks = Object.entries(BASE_CONSUMED).map(
    ([fnName, consumed]) => ({
      function_name: fnName,
      wasm_sha256: "0".repeat(64),
      metrics: buildMetricRecord(consumed),
    }),
  );

  const headBenchmarks = Object.entries(BASE_CONSUMED).map(
    ([fnName, consumed]) => ({
      function_name: fnName,
      wasm_sha256: level === "pass" ? "0".repeat(64) : "f".repeat(64),
      metrics: buildMetricRecord(consumed, levelFactors[fnName] || {}),
    }),
  );

  const base = [
    {
      contract_id: "mock-token-contract",
      git_commit: baseCommit,
      soroban_sdk_version: "22.0.0",
      timestamp: nowSec - 60,
      benchmarks: baseBenchmarks,
    },
  ];

  const head = [
    {
      contract_id: "mock-token-contract",
      git_commit: headCommit,
      soroban_sdk_version: "22.0.0",
      timestamp: nowSec,
      benchmarks: headBenchmarks,
    },
  ];

  return { base, head };
}

function generateMockArtifacts(options) {
  const { base, head } = buildMockMetrics(options.level, {
    headSha: options.headSha,
  });

  const outDir = path.resolve(options.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  const basePath = path.join(outDir, "base-metrics.json");
  const headPath = path.join(outDir, "head-metrics.json");

  fs.writeFileSync(basePath, JSON.stringify(base, null, 2) + "\n", "utf8");
  fs.writeFileSync(headPath, JSON.stringify(head, null, 2) + "\n", "utf8");

  return { base, head, basePath, headPath };
}

function renderMockPreview(base, head, options = {}) {
  const repoRoot = path.resolve(__dirname, "..");
  const distDiffPath = path.join(repoRoot, "dist", "diff.js");
  const distThresholdPath = path.join(repoRoot, "dist", "threshold.js");
  const distCommentPath = path.join(repoRoot, "dist", "comment.js");

  if (
    !fs.existsSync(distDiffPath) ||
    !fs.existsSync(distThresholdPath) ||
    !fs.existsSync(distCommentPath)
  ) {
    throw new Error(
      'Compiled dist/ modules not found. Run "npm run build" before using --preview.',
    );
  }

  const { diffBenchmarks } = require(distDiffPath);
  const { enforceThresholds, resolveEffectivePolicy } =
    require(distThresholdPath);
  const { renderComment } = require(distCommentPath);

  const diff = diffBenchmarks(base, head);
  const violations = enforceThresholds(diff, PREVIEW_THRESHOLD_CONFIG);
  const policyReport = resolveEffectivePolicy(PREVIEW_THRESHOLD_CONFIG, diff);

  return renderComment(
    diff,
    violations,
    options.baseRef || "main",
    options.headSha || "deadbeef1234",
    policyReport,
  );
}

function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    printHelp();
    return 0;
  }

  const { base, head, basePath, headPath } = generateMockArtifacts(options);

  if (options.preview) {
    const markdown = renderMockPreview(base, head, options);
    if (options.previewOut) {
      const previewPath = path.resolve(options.previewOut);
      fs.mkdirSync(path.dirname(previewPath), { recursive: true });
      fs.writeFileSync(previewPath, markdown + "\n", "utf8");
      console.error(`Wrote preview markdown to ${previewPath}`);
    } else {
      console.log(markdown);
    }
  } else {
    console.log(
      `Generated "${options.level}" mock metrics:\n  base: ${basePath}\n  head: ${headPath}`,
    );
  }

  return 0;
}

if (require.main === module) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

module.exports = {
  VALID_LEVELS,
  PREVIEW_THRESHOLD_CONFIG,
  parseArgs,
  buildMockMetrics,
  generateMockArtifacts,
  renderMockPreview,
  main,
};
