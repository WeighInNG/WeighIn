#!/usr/bin/env node

/**
 * Monitor the compiled size of `bundled/index.js` to help catch dependency bloat.
 * Prints the bundle size in KB and emits a warning if it exceeds the threshold (10 MB).
 */

const fs = require("fs");
const path = require("path");

const BUNDLE_REL_PATH = path.join("bundled", "index.js");
const BUNDLE_PATH = path.resolve(__dirname, "..", BUNDLE_REL_PATH);
const THRESHOLD_MB = 10;
const THRESHOLD_BYTES = THRESHOLD_MB * 1024 * 1024;

function formatKB(bytes) {
  return (bytes / 1024).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMB(bytes) {
  return (bytes / (1024 * 1024)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function main() {
  const argv = process.argv.slice(2);
  let bundleRelPath = BUNDLE_REL_PATH;
  let thresholdMb = THRESHOLD_MB;
  let strict = false;
  let pathSeen = false;
  let maxMbSeen = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/check-bundle-size.js [--path <file>] [--max-mb <number>] [--strict]",
      );
      console.log(
        "  --path <file>       Bundle file to check (default: bundled/index.js)",
      );
      console.log(
        "  --max-mb <number>   Maximum bundle size in MB (default: 10)",
      );
      console.log(
        "  --strict            Exit 1 when the bundle exceeds the threshold",
      );
      console.log("  -h, --help          Show this help");
      process.exit(0);
    }
    if (arg === "--path") {
      if (pathSeen) {
        console.error("ERROR: --path specified more than once");
        process.exit(1);
      }
      pathSeen = true;
      const pathValue = argv[i + 1];
      if (pathValue === undefined || pathValue.startsWith("-")) {
        console.error("ERROR: --path requires a file");
        process.exit(1);
      }
      if (pathValue.trim() === "") {
        console.error("ERROR: --path value cannot be empty or whitespace-only");
        process.exit(1);
      }
      bundleRelPath = pathValue;
      i += 1;
    } else if (arg === "--max-mb") {
      if (maxMbSeen) {
        console.error("ERROR: --max-mb specified more than once");
        process.exit(1);
      }
      maxMbSeen = true;
      const maxMbValue = argv[i + 1];
      if (maxMbValue === undefined) {
        console.error("ERROR: --max-mb requires a number");
        process.exit(1);
      }
      if (maxMbValue.trim() === "") {
        console.error(
          "ERROR: --max-mb value cannot be empty or whitespace-only",
        );
        process.exit(1);
      }
      thresholdMb = Number(maxMbValue);
      if (!Number.isFinite(thresholdMb) || thresholdMb <= 0) {
        console.error("ERROR: --max-mb must be a finite number greater than 0");
        process.exit(1);
      }
      i += 1;
    } else if (arg === "--strict") {
      strict = true;
    } else {
      console.error(`ERROR: unknown option: ${arg}`);
      process.exit(1);
    }
  }

  const bundlePath = path.resolve(__dirname, "..", bundleRelPath);
  const thresholdBytes = thresholdMb * 1024 * 1024;
  let stats;
  try {
    stats = fs.statSync(bundlePath);
  } catch (err) {
    console.error(`ERROR: could not read ${bundleRelPath}: ${err.message}`);
    process.exit(1);
  }

  const sizeBytes = stats.size;
  const exceedsThreshold = sizeBytes > thresholdBytes;

  console.log(`Bundle size check: ${bundleRelPath}`);
  console.log(
    `  Size:      ${formatKB(sizeBytes)} KB (${formatMB(sizeBytes)} MB)`,
  );
  console.log(
    `  Threshold: ${formatKB(thresholdBytes)} KB (${formatMB(thresholdBytes)} MB)`,
  );

  if (exceedsThreshold) {
    console.warn(
      `WARNING: ${bundleRelPath} (${formatKB(sizeBytes)} KB) exceeds the ${thresholdMb} MB threshold.`,
    );
    if (strict) process.exit(1);
  } else {
    console.log("  Status:    OK");
  }
}

main();
