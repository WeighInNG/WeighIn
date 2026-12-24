#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { FixturesSpecSchema, formatZodError } = require("../dist/config");

function printHelp() {
  console.log(
    `Usage: node scripts/validate-fixtures.js <path-to-fixtures.json>

Validate a WeighIn fixture file against the Zod schema used by measurements.

Options:
  -h, --help   Show this help text
  --json       Emit machine-readable JSON

Exit codes:
  0  Fixture is valid
  1  Fixture is invalid, unreadable, or the wrong arguments were given`,
  );
}

function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  const jsonMode = args.includes("--json");
  const positional = args.filter((arg) => arg !== "--json");
  if (positional.length !== 1) {
    console.error(
      "Error: expected exactly one fixture file path. Use --help for usage.",
    );
    process.exitCode = 1;
    return;
  }

  const targetPath = path.resolve(process.cwd(), positional[0]);
  const displayPath = positional[0];
  let raw;
  try {
    raw = fs.readFileSync(targetPath, "utf8");
  } catch (error) {
    if (jsonMode) {
      console.log(JSON.stringify({ valid: false, file: displayPath, error: `Error reading ${displayPath}: ${error.message}` }));
    } else {
      console.error(`Error reading ${displayPath}: ${error.message}`);
    }
    process.exitCode = 1;
    return;
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    if (jsonMode) {
      console.log(JSON.stringify({ valid: false, file: displayPath, error: `Invalid JSON in ${displayPath}: ${error.message}` }));
    } else {
      console.error(`Invalid JSON in ${displayPath}: ${error.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const result = FixturesSpecSchema.safeParse(data);
  if (result.success) {
    if (jsonMode) {
      console.log(JSON.stringify({ valid: true, file: displayPath }));
    } else {
      console.log(`Valid fixture: ${displayPath}`);
    }
    return;
  }

  const error = formatZodError(result.error, displayPath);
  if (jsonMode) {
    console.log(JSON.stringify({ valid: false, file: displayPath, error }));
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}

main();
