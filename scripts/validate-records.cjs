#!/usr/bin/env node

"use strict";

const fs = require("node:fs");
const { inspectMeasurementRecords } = require("../dist/record-schema");

const USAGE =
  "Usage: node scripts/validate-records.cjs [--json] <record.json> [<record.json> ...]\n       node scripts/validate-records.cjs --help";

function parseArgs(args) {
  let json = false;
  const files = [];
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      if (args.length !== 1) {
        throw new Error("--help cannot be combined with other arguments");
      }
      return { help: true, json, files };
    }
    if (arg === "--json") {
      if (json) throw new Error("Duplicate option: --json");
      json = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      files.push(arg);
    }
  }
  if (files.length === 0) throw new Error("At least one JSON file is required");
  return { help: false, json, files };
}

function validateRecordFile(file) {
  let contents;
  try {
    contents = fs.readFileSync(file, "utf8");
  } catch (error) {
    return {
      file,
      valid: false,
      version: "unknown",
      count: null,
      diagnostics: [
        {
          path: "$",
          code: "FILE_READ_ERROR",
          message: `Cannot read file: ${error.message}`,
        },
      ],
    };
  }

  let value;
  try {
    value = JSON.parse(contents);
  } catch (error) {
    return {
      file,
      valid: false,
      version: "unknown",
      count: null,
      diagnostics: [
        {
          path: "$",
          code: "INVALID_JSON",
          message: `Cannot parse JSON: ${error.message}`,
        },
      ],
    };
  }

  const inspection = inspectMeasurementRecords(value);
  return {
    file,
    valid: inspection.valid,
    version: inspection.version,
    count: inspection.valid ? inspection.records.length : null,
    diagnostics: inspection.diagnostics.map(({ path, code, message }) => ({
      path,
      code,
      message,
    })),
  };
}

function formatTextResult(result) {
  if (result.valid) {
    return `${result.file}: valid (envelope ${result.version}, ${result.count} records)`;
  }
  return result.diagnostics
    .map(
      (diagnostic) =>
        `${result.file}: ${diagnostic.path} [${diagnostic.code}] ${diagnostic.message}`,
    )
    .join("\n");
}

function formatJsonResult(results) {
  return JSON.stringify(
    {
      valid: results.every((result) => result.valid),
      files: results,
    },
    null,
    2,
  );
}

function run(args, io = process) {
  let options;
  try {
    options = parseArgs(args);
  } catch (error) {
    io.stderr.write(`${error.message}\n${USAGE}\n`);
    return 2;
  }

  if (options.help) {
    io.stdout.write(`${USAGE}\n`);
    return 0;
  }

  const results = options.files.map(validateRecordFile);
  if (options.json) {
    io.stdout.write(`${formatJsonResult(results)}\n`);
  } else {
    for (const result of results) {
      io.stdout.write(`${formatTextResult(result)}\n`);
    }
  }
  return results.every((result) => result.valid) ? 0 : 1;
}

if (require.main === module) {
  process.exitCode = run(process.argv.slice(2));
}

module.exports = {
  formatJsonResult,
  formatTextResult,
  parseArgs,
  run,
  validateRecordFile,
};
