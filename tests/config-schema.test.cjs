"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const schema = JSON.parse(
  fs.readFileSync(path.join(root, "schemas/config.schema.json"), "utf8"),
);

function metricKeysFromSource() {
  const source = fs.readFileSync(
    path.join(root, "src/record-schema.ts"),
    "utf8",
  );
  const block = source.match(/METRIC_KEYS = \[([\s\S]*?)\] as const/);
  assert.ok(block, "METRIC_KEYS not found in src/record-schema.ts");
  return [...block[1].matchAll(/"([a-z_]+)"/g)].map((match) => match[1]);
}

test("schema is Draft-07 and rejects unknown top-level keys", () => {
  assert.equal(schema.$schema, "http://json-schema.org/draft-07/schema#");
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(Object.keys(schema.properties), [
    "thresholds",
    "limits",
    "aggregates",
  ]);
});

test("global thresholds document every supported key", () => {
  const global = schema.properties.thresholds.properties.global;

  assert.equal(global.additionalProperties, false);
  assert.deepEqual(Object.keys(global.properties), [
    "fail_on_any_regression",
    "max_allowed_cpu_increase_pct",
    "max_allowed_memory_increase_pct",
  ]);
  assert.equal(global.properties.fail_on_any_regression.type, "boolean");
  for (const key of [
    "max_allowed_cpu_increase_pct",
    "max_allowed_memory_increase_pct",
  ]) {
    assert.equal(global.properties[key].type, "number");
    assert.equal(global.properties[key].minimum, 0);
  }
});

test("per-metric sections list exactly the runtime metric keys", () => {
  const expected = metricKeysFromSource();
  const sections = [
    schema.properties.limits.properties.global,
    schema.properties.limits.properties.functions.additionalProperties,
    schema.properties.limits.properties.aggregates.additionalProperties,
    schema.properties.thresholds.properties.functions.additionalProperties,
    schema.properties.thresholds.properties.aggregates.additionalProperties,
  ];

  for (const section of sections) {
    assert.equal(section.additionalProperties, false);
    assert.deepEqual(Object.keys(section.properties), expected);
  }
});

test("rule values accept the supported policies and percentages", () => {
  const rule =
    schema.properties.thresholds.properties.functions.additionalProperties
      .properties;
  const [percentage, named, pattern] = rule.cpu_instructions.oneOf;

  assert.deepEqual(percentage, {
    type: "number",
    minimum: 0,
    description: percentage.description,
  });
  assert.deepEqual(named.enum, ["ignore", "strict_zero_tolerance"]);

  const allowPattern = new RegExp(pattern.pattern);
  for (const value of [
    "allow_5_percent_increase",
    "allow_12.5_percent_increase",
  ]) {
    assert.match(value, allowPattern);
  }
  for (const value of [
    "allow_percent",
    "allow_5_percent",
    "strict",
    "ignore_10",
  ]) {
    assert.doesNotMatch(value, allowPattern);
  }
});

test("aggregate definitions require at least one member", () => {
  const aggregate = schema.properties.aggregates.additionalProperties;

  assert.deepEqual(aggregate.required, ["members"]);
  assert.equal(aggregate.properties.members.minItems, 1);
  assert.deepEqual(aggregate.properties.members.items.required, [
    "function_name",
  ]);
});

test("documented $schema header points at this file", () => {
  const docs = fs.readFileSync(
    path.join(root, "docs/CONFIGURATION.md"),
    "utf8",
  );

  assert.match(docs, /#:schema \.\/schemas\/config\.schema\.json/);
});
