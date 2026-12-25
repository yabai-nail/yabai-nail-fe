import { describe, expect, it } from "vitest";
import { resolveSelection } from "./admin-selection";

const records = [
  { id: "first", label: "First" },
  { id: "second", label: "Second" },
];

describe("resolveSelection", () => {
  it("reads the opened record's current row", () => {
    expect(resolveSelection(records, { id: "second", label: "Second, as clicked" })).toBe(records[1]);
  });

  it("stays on the opened record when it leaves the list", () => {
    expect(resolveSelection(records.slice(1), records[0])).toBe(records[0]);
  });

  it("selects nothing by itself", () => {
    expect(resolveSelection(records, null)).toBeNull();
  });
});
