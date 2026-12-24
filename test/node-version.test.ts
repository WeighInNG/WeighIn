import { describe, expect, it } from "vitest";
import { MINIMUM_NODE_MAJOR_VERSION, nodeVersionError } from "../src/cli";

describe("nodeVersionError", () => {
  it("requires Node.js 20 or higher", () => {
    expect(MINIMUM_NODE_MAJOR_VERSION).toBe(20);
  });

  it("rejects mocked versions below 20 with the exact startup message", () => {
    expect(nodeVersionError("18.19.0")).toBe(
      "Error: WeighIn requires Node.js version 20 or higher. Current version is 18.19.0.",
    );
    expect(nodeVersionError("19.9.0")).toBe(
      "Error: WeighIn requires Node.js version 20 or higher. Current version is 19.9.0.",
    );
  });

  it("accepts mocked versions at or above 20", () => {
    expect(nodeVersionError("20.0.0")).toBeNull();
    expect(nodeVersionError("20.19.5")).toBeNull();
    expect(nodeVersionError("22.14.0")).toBeNull();
    expect(nodeVersionError("24.22.1")).toBeNull();
  });

  it("rejects an unparseable mocked version", () => {
    expect(nodeVersionError("unknown")).toBe(
      "Error: WeighIn requires Node.js version 20 or higher. Current version is unknown.",
    );
  });

  it("defaults to the current runtime version", () => {
    // The test suite itself runs on a supported runtime.
    expect(nodeVersionError()).toBeNull();
  });
});
