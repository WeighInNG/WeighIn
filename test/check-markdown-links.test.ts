import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const {
  getAnchors,
  slugifyHeading,
  validateMarkdownFile,
} = require("../scripts/check-markdown-links.cjs");

const root = path.resolve(__dirname, "..");
const tempDirs: string[] = [];

function tempDir() {
  const dir = fs.mkdtempSync(path.join(root, ".check-markdown-links-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("slugifyHeading", () => {
  it("normalizes text while preserving Unicode letters and numbers", () => {
    expect(slugifyHeading("  Hello, <em>World</em>!  ")).toBe("hello-world");
    expect(slugifyHeading("Café 42")).toBe("café-42");
  });
});

describe("getAnchors", () => {
  it("extracts Markdown headings and HTML anchors", () => {
    const dir = tempDir();
    const file = path.join(dir, "anchors.md");
    fs.writeFileSync(
      file,
      '# Hello World #\n## Unicode Café\n<a id="html-anchor"></a>\n<div name="named-anchor"></div>\n',
    );
    const relative = path.relative(root, file).replace(/\\/g, "/");
    expect([...getAnchors(relative)]).toEqual(
      expect.arrayContaining([
        "hello-world",
        "unicode-café",
        "html-anchor",
        "named-anchor",
      ]),
    );
  });

  it("returns an empty set for nonexistent files", () => {
    expect(getAnchors(".missing.md").size).toBe(0);
  });
});

describe("validateMarkdownFile", () => {
  it("accepts valid relative, same-file, cross-file, and external links", () => {
    const dir = tempDir();
    const source = path.join(dir, "source.md");
    const target = path.join(dir, "target.md");
    fs.writeFileSync(target, "# Target Heading\n");
    fs.writeFileSync(
      source,
      "[relative](target.md)\n[same](#source-heading)\n[cross](target.md#target-heading)\n[web](https://example.com)\n[web2](http://example.com)\n[mail](mailto:test@example.com)\n# Source Heading\n",
    );
    expect(
      validateMarkdownFile(path.relative(root, source).replace(/\\/g, "/")),
    ).toEqual([]);
  });

  it("reports missing target files and anchors", () => {
    const dir = tempDir();
    const source = path.join(dir, "source.md");
    fs.writeFileSync(
      source,
      "[missing](missing.md)\n[bad anchor](target.md#missing-anchor)\n",
    );
    fs.writeFileSync(path.join(dir, "target.md"), "# Present\n");
    const errors = validateMarkdownFile(
      path.relative(root, source).replace(/\\/g, "/"),
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          error: expect.stringContaining("does not exist"),
        }),
        expect.objectContaining({
          error: expect.stringContaining("Anchor #missing-anchor"),
        }),
      ]),
    );
  });
});
