#!/usr/bin/env node

// SPDX-License-Identifier: Apache-2.0

"use strict";

// Validates relative links and heading anchors in the maintained markdown
// files (README.md and docs/). Link parsing and anchor rules live in
// check-markdown-links.cjs; this entry point prints one line per broken link
// with the source file and line number.

const { validateAllMaintainedDocs } = require("./check-markdown-links.cjs");

function main() {
  const { docs, allErrors } = validateAllMaintainedDocs();
  console.log(`Checked ${docs.length} maintained markdown files.`);

  if (allErrors.length === 0) {
    console.log("No broken links found.");
    return 0;
  }

  for (const error of allErrors) {
    console.error(
      `${error.source}:${error.line}: ${error.link} -> ${error.error}`,
    );
  }
  console.error(`Found ${allErrors.length} broken link(s).`);
  return 1;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = { main };
