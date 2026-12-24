#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { diffBenchmarks } = require("../dist/diff");
const { loadConfig, enforceThresholds } = require("../dist/threshold");
const { renderComment } = require("../dist/comment");

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

function printHelp() {
  process.stdout.write(
    "Usage: node scripts/diff-records.cjs <base.json> <head.json> [options]\\n\\n" +
      "Options:\\n" +
      "  --config <weighin.toml>\\n" +
      "  --format json|markdown|table\\n" +
      "  --base-ref <label>\\n" +
      "  --head-sha <label>\\n" +
      "  --help\\n",
  );
}

function parseArgs(argv) {
  const opts = { format: "markdown", baseRef: "base", headSha: "head" };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--config" || arg === "--format" || arg === "--base-ref" || arg === "--head-sha") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) throw new UsageError(`${arg} requires a value`);
      i += 1;
      if (arg === "--config") opts.config = value;
      if (arg === "--format") opts.format = value;
      if (arg === "--base-ref") opts.baseRef = value;
      if (arg === "--head-sha") opts.headSha = value;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (!["json", "markdown", "table"].includes(opts.format)) {
    throw new UsageError(`invalid --format value: ${opts.format}`);
  }
  if (!opts.help && positional.length !== 2) {
    throw new UsageError("expected <base.json> <head.json>");
  }
  opts.base = positional[0];
  opts.head = positional[1];
  return opts;
}

function readRecords(file) {
  if (!fs.existsSync(file)) throw new Error(`record file not found: ${file}`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function formatTable(diff) {
  const lines = ["Function | Metric | BASE | HEAD | Delta"];
  lines.push("--- | --- | --- | --- | ---");
  for (const contract of diff.contracts ?? []) {
    for (const fn of contract.functions ?? []) {
      for (const metric of fn.metrics ?? []) {
        lines.push(`${fn.function_name} | ${metric.key} | ${metric.base?.consumed ?? "Unavailable"} | ${metric.head?.consumed ?? "Unavailable"} | ${metric.delta ?? "Unavailable"}`);
      }
    }
  }
  return lines.join("\n");
}

function execute(argv) {
  const opts = parseArgs(argv);
  if (opts.help) {
    printHelp();
    return { status: 0, output: "" };
  }
  const base = readRecords(opts.base);
  const head = readRecords(opts.head);
  const diff = diffBenchmarks(
    Array.isArray(base) ? base : [base],
    Array.isArray(head) ? head : [head],
  );
  let violations = [];
  if (opts.config) {
    const configPath = path.resolve(opts.config);
    if (!fs.existsSync(configPath)) throw new Error(`config file not found: ${opts.config}`);
    const config = loadConfig(configPath);
    if (config) violations = enforceThresholds(diff, config);
  }
  let output;
  if (opts.format === "json") {
    output = JSON.stringify({ diff, violations }, null, 2);
  } else if (opts.format === "table") {
    output = formatTable(diff);
  } else {
    output = renderComment(diff, violations, opts.baseRef, opts.headSha);
  }
  return { status: violations.length === 0 ? 0 : 1, output };
}

module.exports = { execute, parseArgs, formatTable };

if (require.main === module) {
  try {
    const result = execute(process.argv.slice(2));
    process.stdout.write(`${result.output}${result.output ? "\n" : ""}`);
    process.exitCode = result.status;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = error instanceof UsageError ? 2 : 1;
  }
}
