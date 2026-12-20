import { describe, expect, it } from "vitest";
import {
  auditExitCodeShouldFail,
  auditReportHasAdvisories,
} from "../src/audit-policy";

describe("auditReportHasAdvisories", () => {
  it("returns false for missing or invalid vulnerability data", () => {
    expect(auditReportHasAdvisories(null)).toBe(false);
    expect(auditReportHasAdvisories(undefined)).toBe(false);
    expect(auditReportHasAdvisories("report")).toBe(false);
    expect(auditReportHasAdvisories({})).toBe(false);
    expect(auditReportHasAdvisories({ vulnerabilities: null })).toBe(false);
    expect(auditReportHasAdvisories({ vulnerabilities: {} })).toBe(false);
    expect(auditReportHasAdvisories({ error: { code: "ENOTFOUND" } })).toBe(
      false,
    );
  });

  it("returns true when package vulnerabilities are present", () => {
    expect(
      auditReportHasAdvisories({
        vulnerabilities: { "example-package": { severity: "moderate" } },
      }),
    ).toBe(true);
  });
});

describe("auditExitCodeShouldFail", () => {
  it("fails only for non-zero exit codes", () => {
    expect(auditExitCodeShouldFail(0)).toBe(false);
    expect(auditExitCodeShouldFail(1)).toBe(true);
    expect(auditExitCodeShouldFail(2)).toBe(true);
    expect(auditExitCodeShouldFail(-1)).toBe(true);
  });
});
