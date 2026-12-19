#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { FixturesSpecSchema, formatZodError } = require("../dist/config");

function printHelp() {
  console.log(
    `Usage: node scripts/validate-fixtures.js [--json] <path-to-fixtures.json>

Validate a WeighIn fixture file against the Zod schema used by measurements.

Options:
  -h, --help   Show this help text
  --json       Print the result as JSON on stdout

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
  const file = positional.length === 1 ? positional[0] : null;

  function fail(message) {
    if (jsonMode) {
      console.log(JSON.stringify({ valid: false, file, error: message }));
    } else {
      console.error(message);
    }
    process.exitCode = 1;
  }

  if (positional.length !== 1) {
    fail("Error: expected exactly one fixture file path. Use --help for usage.");
    return;
  }

  const targetPath = path.resolve(process.cwd(), file);
  let raw;
  try {
    raw = fs.readFileSync(targetPath, "utf8");
  } catch (error) {
    fail(`Error reading ${file}: ${error.message}`);
    return;
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    fail(`Invalid JSON in ${file}: ${error.message}`);
    return;
  }

  const result = FixturesSpecSchema.safeParse(data);
  if (result.success) {
    if (jsonMode) {
      console.log(JSON.stringify({ valid: true, file }));
    } else {
      console.log(`Valid fixture: ${file}`);
    }
    return;
  }

  fail(formatZodError(result.error, file));
}

main();
