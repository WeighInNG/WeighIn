#!/usr/bin/env node

/**
 * Check that every file under the `src` directory carries a recognized
 * license header (Apache-2.0 or MIT).  Exits with status 1 when any file
 * is missing a header.
 */

const fs = require("fs");
const path = require("path");

const SRC_DIR = path.resolve(__dirname, "..", "src");
const LICENSES = [
  /^\/\/ SPDX-License-Identifier: Apache-2\.0\r?$/m,
  // Apache-2.0 (project's LICENSE)
  /Copyright \(c\) \d{4} .*[\r\n]+[\s\S]*?Apache License[^\n]*Version 2\.0/,
  // MIT
  /Copyright \(c\) \d{4}[^\n]*MIT License|Copyright \(c\) \d{4}[^\n]*Permission is hereby granted, be described as follows/,
];

function checkFile(filePath) {
  let content;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    console.error(`ERROR: cannot read ${filePath}: ${err.message}`);
    return false;
  }

  const hasLicense = LICENSES.some((re) => re.test(content));
  if (!hasLicense) {
    console.error(`MISSING HEADER: ${filePath}`);
  }
  return hasLicense;
}

function main() {
  const argv = process.argv.slice(2);
  let dirRelPath = "src";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/check-license-headers.js [--dir <path>] [--help]");
      process.exit(0);
    }
    if (arg === "--dir") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        console.error("ERROR: --dir requires a path");
        process.exit(1);
      }
      dirRelPath = value;
      i += 1;
    } else {
      console.error(`ERROR: unknown option: ${arg}`);
      process.exit(1);
    }
  }

  const targetDir = path.resolve(__dirname, "..", dirRelPath);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    console.error(`ERROR: source directory not found: ${targetDir}`);
    process.exit(1);
  }

  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  }
  walk(targetDir);

  if (files.length === 0) {
    console.error(`ERROR: no files found under ${targetDir}`);
    process.exit(1);
  }

  const missingHeaders = files.filter((file) => !checkFile(file));
  if (missingHeaders.length) {
    console.error(
      `\n${missingHeaders.length} file(s) missing a license header`,
    );
    process.exit(1);
  }

  console.log(
    `OK: all ${files.length} file(s) under ${targetDir} have a recognized license header`,
  );
}

module.exports = { checkFile, main };

if (require.main === module) {
  main();
}
