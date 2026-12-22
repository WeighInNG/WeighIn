import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  assertContractInputsNotMutated,
  snapshotContractInputs,
  validateCargoMetadata,
} from "../src/build";

const temporaryDirectories: string[] = [];

function makeTempDir(): string {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "weighin-build-validation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe("build source", () => {
  it("does not contain the unrelated facilitator script block", () => {
    const source = fs.readFileSync(
      path.join(__dirname, "..", "src", "build.ts"),
      "utf8",
    );

    expect(source).not.toContain("languages.json");
    expect(source).not.toContain("startFacilitator");
  });
});

describe("validateCargoMetadata", () => {
  it("accepts valid workspace metadata with existing manifests", () => {
    const directory = makeTempDir();
    const manifest = path.join(directory, "Cargo.toml");
    fs.writeFileSync(manifest, "[package]\nname = 'sample'\n");

    const result = validateCargoMetadata(
      {
        packages: [
          {
            id: "sample 0.1.0 (path+file:///sample)",
            name: "sample",
            manifest_path: manifest,
            targets: [{ crate_types: ["lib"] }],
          },
        ],
        workspace_members: ["sample 0.1.0 (path+file:///sample)"],
      },
      manifest,
    );

    expect(result.packages[0].manifest_path).toBe(manifest);
  });

  it.each([
    ["missing id", { name: "sample", manifest_path: "manifest", targets: [] }],
    [
      "empty id",
      { id: "", name: "sample", manifest_path: "manifest", targets: [] },
    ],
    ["missing name", { id: "sample", manifest_path: "manifest", targets: [] }],
    [
      "empty name",
      { id: "sample", name: "", manifest_path: "manifest", targets: [] },
    ],
    ["missing manifest_path", { id: "sample", name: "sample", targets: [] }],
    [
      "empty manifest_path",
      { id: "sample", name: "sample", manifest_path: "", targets: [] },
    ],
  ])("rejects %s as invalid metadata", (_label, pkg) => {
    expect(() =>
      validateCargoMetadata(
        { packages: [pkg], workspace_members: [] },
        "Cargo.toml",
      ),
    ).toThrow(/Invalid Cargo metadata/);
  });

  it("rejects nonexistent manifest paths and foreign workspace members", () => {
    const directory = makeTempDir();
    const metadata = (manifestPath: string, members: string[]) => ({
      packages: [
        {
          id: "sample",
          name: "sample",
          manifest_path: manifestPath,
          targets: [],
        },
      ],
      workspace_members: members,
    });

    expect(() =>
      validateCargoMetadata(
        metadata(path.join(directory, "missing.toml"), []),
        "Cargo.toml",
      ),
    ).toThrow(/unusable manifest_path/);
    expect(() =>
      validateCargoMetadata(metadata("", ["foreign"]), "Cargo.toml"),
    ).toThrow(/Invalid Cargo metadata/);

    const manifest = path.join(directory, "Cargo.toml");
    fs.writeFileSync(manifest, "[package]\n");
    expect(() =>
      validateCargoMetadata(metadata(manifest, ["foreign"]), manifest),
    ).toThrow(/foreign workspace member/);
  });
});

describe("contract input snapshots", () => {
  function createPackage(directory: string): string {
    const packageDir = path.join(directory, "contract");
    fs.mkdirSync(path.join(packageDir, "src"), { recursive: true });
    fs.writeFileSync(path.join(packageDir, "Cargo.toml"), "manifest\n");
    fs.writeFileSync(path.join(packageDir, "Cargo.lock"), "lock\n");
    fs.writeFileSync(path.join(packageDir, "src", "lib.rs"), "source\n");
    return packageDir;
  }

  it("accepts unchanged manifests, lockfiles, and Rust sources", () => {
    const packageDir = createPackage(makeTempDir());
    const snapshot = snapshotContractInputs(packageDir);

    expect(() => assertContractInputsNotMutated(snapshot)).not.toThrow();
  });

  it("ignores files under target, node_modules, and .git", () => {
    const packageDir = createPackage(makeTempDir());
    const ignored = ["target", "node_modules", ".git"];
    for (const directory of ignored) {
      const file = path.join(packageDir, directory, "generated.rs");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "before\n");
    }

    const snapshot = snapshotContractInputs(packageDir);
    for (const directory of ignored) {
      fs.writeFileSync(
        path.join(packageDir, directory, "generated.rs"),
        "after\n",
      );
    }

    expect(() => assertContractInputsNotMutated(snapshot)).not.toThrow();
  });

  it("detects modifications and deletions of snapshotted files", () => {
    const packageDir = createPackage(makeTempDir());
    const sourcePath = path.join(packageDir, "src", "lib.rs");

    const modifiedSnapshot = snapshotContractInputs(packageDir);
    fs.writeFileSync(sourcePath, "changed\n");
    expect(() => assertContractInputsNotMutated(modifiedSnapshot)).toThrow(
      /lib\.rs was modified during build/,
    );

    fs.writeFileSync(sourcePath, "source\n");
    const deletedSnapshot = snapshotContractInputs(packageDir);
    fs.rmSync(sourcePath);
    expect(() => assertContractInputsNotMutated(deletedSnapshot)).toThrow(
      /was deleted during build/,
    );
  });

  it("includes ancestor workspace manifests and lockfiles up to the .git root", () => {
    const directory = makeTempDir();
    const workspaceRoot = path.join(directory, "workspace");
    const packageDir = createPackage(path.join(workspaceRoot, "members"));
    fs.writeFileSync(path.join(workspaceRoot, "Cargo.toml"), "workspace\n");
    fs.writeFileSync(
      path.join(workspaceRoot, "Cargo.lock"),
      "workspace lock\n",
    );
    fs.mkdirSync(path.join(workspaceRoot, ".git"));
    fs.writeFileSync(path.join(directory, "Cargo.toml"), "outside workspace\n");
    fs.writeFileSync(path.join(directory, "Cargo.lock"), "outside lock\n");

    const snapshot = snapshotContractInputs(packageDir);

    expect(snapshot.hashes.has(path.join(workspaceRoot, "Cargo.toml"))).toBe(
      true,
    );
    expect(snapshot.hashes.has(path.join(workspaceRoot, "Cargo.lock"))).toBe(
      true,
    );
    expect(snapshot.hashes.has(path.join(directory, "Cargo.toml"))).toBe(false);
    expect(snapshot.hashes.has(path.join(directory, "Cargo.lock"))).toBe(false);
  });
});
