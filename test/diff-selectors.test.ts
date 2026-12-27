// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from "vitest";
import { contractLabel, formatSelector, matchesSelector } from "../src/diff";

describe("benchmark selector helpers", () => {
  const candidate = {
    fixture_id: "fixture-a",
    logical_id: "contract-a",
    function_name: "transfer",
    case_id: "case-1",
  };

  it("matches exact selectors and treats omitted optional fields as wildcards", () => {
    expect(matchesSelector({ ...candidate }, candidate)).toBe(true);
    expect(matchesSelector({ function_name: "transfer" }, candidate)).toBe(
      true,
    );
    expect(
      matchesSelector(
        { fixture_id: "fixture-a", function_name: "transfer" },
        candidate,
      ),
    ).toBe(true);
    expect(
      matchesSelector(
        {
          logical_id: "contract-a",
          case_id: "case-1",
          function_name: "transfer",
        },
        candidate,
      ),
    ).toBe(true);
  });

  it("rejects mismatched selector fields", () => {
    expect(matchesSelector({ function_name: "read" }, candidate)).toBe(false);
    expect(
      matchesSelector(
        { fixture_id: "fixture-b", function_name: "transfer" },
        candidate,
      ),
    ).toBe(false);
    expect(
      matchesSelector(
        { logical_id: "contract-b", function_name: "transfer" },
        candidate,
      ),
    ).toBe(false);
    expect(
      matchesSelector(
        { case_id: "case-2", function_name: "transfer" },
        candidate,
      ),
    ).toBe(false);
  });

  it("formats selectors in a stable, readable order", () => {
    expect(formatSelector(candidate)).toBe(
      "fixture:fixture-a / contract:contract-a / fn:transfer / case:case-1",
    );
    expect(formatSelector({ function_name: "transfer" })).toBe("fn:transfer");
  });

  it("labels legacy and scoped contract records", () => {
    expect(
      contractLabel({
        contract_id: "legacy",
        fixture_id: "fixture-a",
        logical_id: undefined,
      }),
    ).toBe("legacy");
    expect(
      contractLabel({
        contract_id: "legacy",
        fixture_id: "fixture-a",
        logical_id: "contract-a",
      }),
    ).toBe("fixture-a / contract-a");
  });
});
