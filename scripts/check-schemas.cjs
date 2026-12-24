const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const defaultSchemaDir = path.join(root, "docs/schemas");

// Tests can point the script at an isolated directory without touching the
// committed schemas. Relative overrides resolve against the repository root,
// matching the default path's repo-relative behavior.
const schemaDir = process.env.WEIGHIN_SCHEMA_DIR
  ? path.resolve(root, process.env.WEIGHIN_SCHEMA_DIR)
  : defaultSchemaDir;

function failUsage(message) {
  console.error(`Error: ${message}`);
  console.error("Usage: node scripts/check-schemas.cjs [--write]");
  process.exitCode = 1;
}

function loadSchemas() {
  let config;
  let recordSchema;
  try {
    config = require("../dist/config");
    recordSchema = require("../dist/record-schema");
  } catch (error) {
    throw new Error(
      `Failed to load compiled schema generators from dist/. Run "npm run build" first. (${error.message})`,
    );
  }
  if (typeof config.getFixturesJsonSchema !== "function") {
    throw new Error(
      "dist/config does not export getFixturesJsonSchema(); run \"npm run build\" and verify the runtime module.",
    );
  }
  if (
    !config.WEIGHIN_FIXTURES_JSON_SCHEMA ||
    typeof config.WEIGHIN_FIXTURES_JSON_SCHEMA !== "object"
  ) {
    throw new Error(
      "dist/config does not export WEIGHIN_FIXTURES_JSON_SCHEMA; run \"npm run build\" and verify the runtime module.",
    );
  }
  if (typeof recordSchema.getMeasurementRecordJsonSchema !== "function") {
    throw new Error(
      "dist/record-schema does not export getMeasurementRecordJsonSchema(); run \"npm run build\" and verify the runtime module.",
    );
  }
  return [
    {
      name: "weighin-fixtures.schema.json",
      schema: config.WEIGHIN_FIXTURES_JSON_SCHEMA,
    },
    {
      name: "measurement-records.schema.json",
      schema: recordSchema.getMeasurementRecordJsonSchema(),
    },
  ];
}

function formatSchema(schema) {
  return `${JSON.stringify(schema, null, 2)}\n`;
}

function displayPath(filePath) {
  const relative = path.relative(root, filePath);
  if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) {
    return relative.split(path.sep).join("/");
  }
  return filePath;
}

function describeDifference(actual, expected) {
  const actualLines = actual.split("\n");
  const expectedLines = expected.split("\n");
  const shared = Math.min(actualLines.length, expectedLines.length);
  let prefix = 0;
  while (prefix < shared && actualLines[prefix] === expectedLines[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < shared - prefix &&
    actualLines[actualLines.length - 1 - suffix] ===
      expectedLines[expectedLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const actualChanged = actualLines.slice(
    prefix,
    actualLines.length - suffix,
  );
  const expectedChanged = expectedLines.slice(
    prefix,
    expectedLines.length - suffix,
  );
  const lines = [`  First difference at line ${prefix + 1}:`];
  const limit = 16;
  for (const line of actualChanged.slice(0, limit)) {
    lines.push(`  - ${line}`);
  }
  if (actualChanged.length > limit) {
    lines.push(
      `  ... (${actualChanged.length - limit} more committed line(s) omitted)`,
    );
  }
  for (const line of expectedChanged.slice(0, limit)) {
    lines.push(`  + ${line}`);
  }
  if (expectedChanged.length > limit) {
    lines.push(
      `  ... (${expectedChanged.length - limit} more expected line(s) omitted)`,
    );
  }
  if (!actual.endsWith("\n")) {
    lines.push("  (committed file is missing a trailing newline)");
  }
  return lines.join("\n");
}

function checkSchemas(schemas) {
  let failures = 0;
  for (const { name, schema } of schemas) {
    const filePath = path.join(schemaDir, name);
    const shown = displayPath(filePath);
    const expected = formatSchema(schema);
    let actual;
    try {
      actual = fs.readFileSync(filePath, "utf8");
    } catch (error) {
      if (error && error.code === "ENOENT") {
        console.error(`Missing committed schema: ${shown}`);
        console.error(
          `  Regenerate it with: node scripts/check-schemas.cjs --write`,
        );
        failures += 1;
        continue;
      }
      console.error(`Failed to read committed schema ${shown}: ${error.message}`);
      failures += 1;
      continue;
    }
    if (actual === expected) {
      console.log(`Schema is up to date: ${shown}`);
      continue;
    }
    console.error(`Stale committed schema: ${shown}`);
    console.error(describeDifference(actual, expected));
    console.error(
      `  Regenerate it with: node scripts/check-schemas.cjs --write`,
    );
    failures += 1;
  }
  if (failures > 0) {
    console.error(
      `Schema verification failed: ${failures} committed schema file(s) need attention.`,
    );
    return 1;
  }
  console.log("All committed JSON schemas match the runtime generators.");
  return 0;
}

function writeSchemas(schemas) {
  let failures = 0;
  let written = 0;
  for (const { name, schema } of schemas) {
    const filePath = path.join(schemaDir, name);
    const shown = displayPath(filePath);
    const expected = formatSchema(schema);
    let existing = null;
    try {
      existing = fs.readFileSync(filePath, "utf8");
    } catch (error) {
      if (!error || error.code !== "ENOENT") {
        console.error(`Failed to read ${shown}: ${error.message}`);
        failures += 1;
        continue;
      }
    }
    if (existing === expected) {
      console.log(`Unchanged: ${shown}`);
      continue;
    }
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, expected);
    } catch (error) {
      console.error(`Failed to write ${shown}: ${error.message}`);
      failures += 1;
      continue;
    }
    written += 1;
    console.log(`${existing === null ? "Created" : "Updated"}: ${shown}`);
  }
  if (failures > 0) {
    console.error(`Schema generation failed for ${failures} file(s).`);
    return 1;
  }
  console.log(`Wrote ${written} schema file(s); all committed schemas are current.`);
  return 0;
}

function main() {
  const args = process.argv.slice(2);
  let write = false;
  for (const arg of args) {
    if (arg === "--write") {
      write = true;
    } else {
      failUsage(`Unsupported argument: ${arg}`);
      return;
    }
  }

  let schemas;
  try {
    schemas = loadSchemas();
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  process.exitCode = write ? writeSchemas(schemas) : checkSchemas(schemas);
}

main();
