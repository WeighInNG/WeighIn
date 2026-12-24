#!/usr/bin/env node

// SPDX-License-Identifier: Apache-2.0

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  FROZEN_EVIDENCE_EXCLUSIONS,
  validateMarkdownFile,
} = require("./check-markdown-links.cjs");

const ROOT = path.resolve(__dirname, "..");

function printHelp() {
  console.log(`Usage: node scripts/check-markdown.js [--dir <path>]

Lint maintained Markdown files for formatting rules and broken relative links.

Options:
  --dir <path>  Directory to scan (defaults to docs)
  -h, --help    Show this help text`);
}

function collectMarkdownFiles(targetDir, rootDir) {
  const files = [];

  function walk(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      const relFromRoot = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      if (
        !relFromRoot.startsWith("..") &&
        FROZEN_EVIDENCE_EXCLUSIONS.some(
          (excluded) =>
            relFromRoot === excluded || relFromRoot.startsWith(`${excluded}/`),
        )
      ) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push(fullPath);
      }
    }
  }

  walk(targetDir);
  return files.sort();
}

function lintMarkdownContent(fileLabel, raw) {
  const issues = [];

  if (raw.includes("\r\n")) {
    issues.push({
      file: fileLabel,
      line: 1,
      rule: "no-crlf",
      message: "File must use LF line endings",
    });
  }

  const lines = raw.split(/\r?\n/);
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceStartLine = 0;
  let blankRun = 0;
  let hasTopHeading = false;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const line = lines[i];

    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[2];
      const rest = fenceMatch[3];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        fenceStartLine = lineNum;
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLen &&
        rest.trim() === ""
      ) {
        inFence = false;
      }
      blankRun = 0;
      continue;
    }

    if (inFence) {
      continue;
    }

    if (/^#\s+\S/.test(line)) {
      hasTopHeading = true;
    }

    if (/^#{1,6}[ \t]*$/.test(line)) {
      issues.push({
        file: fileLabel,
        line: lineNum,
        rule: "heading-syntax",
        message: "Heading must not be empty",
      });
    } else if (/^#{1,6}[^#\s]/.test(line) && !/^#(?:\d+|!)/.test(line)) {
      issues.push({
        file: fileLabel,
        line: lineNum,
        rule: "heading-syntax",
        message: "ATX heading requires a space after '#'",
      });
    }

    if (/\t/.test(line)) {
      issues.push({
        file: fileLabel,
        line: lineNum,
        rule: "no-hard-tabs",
        message: "Hard tab character outside fenced code block",
      });
    }

    if (/[ \t]+$/.test(line) && !/(?<! ) {2}$/.test(line)) {
      issues.push({
        file: fileLabel,
        line: lineNum,
        rule: "no-trailing-whitespace",
        message: "Trailing whitespace outside fenced code block",
      });
    }

    if (/\[[^\]]+\]\(\s*\)/.test(line)) {
      issues.push({
        file: fileLabel,
        line: lineNum,
        rule: "no-empty-link",
        message: "Markdown link has an empty destination",
      });
    }

    if (line === "") {
      blankRun += 1;
      if (blankRun >= 2) {
        issues.push({
          file: fileLabel,
          line: lineNum,
          rule: "no-multiple-blanks",
          message: "Multiple consecutive blank lines",
        });
      }
    } else {
      blankRun = 0;
    }
  }

  if (inFence) {
    issues.push({
      file: fileLabel,
      line: fenceStartLine,
      rule: "closed-code-fence",
      message: "Unclosed fenced code block",
    });
  }

  if (!hasTopHeading) {
    issues.push({
      file: fileLabel,
      line: 1,
      rule: "top-level-heading",
      message: "Document must contain a top-level '# ' heading",
    });
  }

  return issues;
}

function lintMarkdownDirectory(targetDir, options = {}) {
  const rootDir = options.rootDir ?? ROOT;
  const checkLinks = options.checkLinks ?? true;
  const files = collectMarkdownFiles(targetDir, rootDir);
  const issues = [];

  for (const fullPath of files) {
    const relFromRoot = path.relative(rootDir, fullPath).replace(/\\/g, "/");
    const label = relFromRoot.startsWith("..") ? fullPath : relFromRoot;
    const content = fs.readFileSync(fullPath, "utf8");
    issues.push(...lintMarkdownContent(label, content));

    if (checkLinks && !relFromRoot.startsWith("..")) {
      for (const linkError of validateMarkdownFile(relFromRoot)) {
        issues.push({
          file: linkError.source,
          line: linkError.line,
          rule: "valid-links",
          message: `[${linkError.link}] ${linkError.error}`,
        });
      }
    }
  }

  return { files, issues };
}

function main(argv = process.argv.slice(2)) {
  let dirArg = "docs";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      return 0;
    }
    if (arg === "--dir") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        console.error("Error: --dir requires a directory path");
        return 1;
      }
      dirArg = value;
      i += 1;
    } else {
      console.error(`Error: unknown option: ${arg}`);
      return 1;
    }
  }

  const targetDir = path.resolve(ROOT, dirArg);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    console.error(`Error: markdown directory not found: ${targetDir}`);
    return 1;
  }

  const { files, issues } = lintMarkdownDirectory(targetDir, { rootDir: ROOT });
  if (files.length === 0) {
    console.error(`Error: no markdown files found under ${dirArg}`);
    return 1;
  }

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(
        `${issue.file}:${issue.line}: [${issue.rule}] ${issue.message}`,
      );
    }
    console.error(
      `Found ${issues.length} markdown issue(s) across ${files.length} file(s).`,
    );
    return 1;
  }

  console.log(`Checked ${files.length} markdown file(s) in ${dirArg}: OK.`);
  return 0;
}

module.exports = {
  lintMarkdownContent,
  lintMarkdownDirectory,
  main,
};

if (require.main === module) {
  process.exitCode = main();
}
