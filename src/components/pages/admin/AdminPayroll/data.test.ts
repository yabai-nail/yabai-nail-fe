import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/service";
import { formatPeriod, payrollErrorKey, pendingReportCount, shiftMonth } from "./data";

describe("payrollErrorKey", () => {
  it("names the refusals the screen explains itself", () => {
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_ALREADY_PAID" }))).toBe("alreadyPaid");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_NOT_PAID" }))).toBe("notPaid");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "FORBIDDEN" }))).toBe("forbidden");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "VERSION_CONFLICT" }))).toBe("conflict");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS" }))).toBe("pendingReports");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "VALIDATION_FAILED" }))).toBeNull();
    expect(payrollErrorKey(new Error("x"))).toBeNull();
  });
});

describe("pendingReportCount", () => {
  it("reads the count the API puts in error.details", () => {
    expect(pendingReportCount(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS", details: { pendingCount: 3 } }))).toBe(3);
  });
  it("falls back to 0 when the refusal carries no count", () => {
    expect(pendingReportCount(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS" }))).toBe(0);
    expect(pendingReportCount(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS", details: null }))).toBe(0);
    expect(pendingReportCount(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS", details: { pendingCount: "3" } }))).toBe(0);
    expect(pendingReportCount(new Error("x"))).toBe(0);
  });
});

describe("formatPeriod", () => {
  it("shows a month as MM/YYYY", () => {
    expect(formatPeriod("2026-09")).toBe("09/2026");
  });
});

describe("shiftMonth", () => {
  it("steps across year ends", () => {
    expect(shiftMonth("2026-09", 1)).toBe("2026-10");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
