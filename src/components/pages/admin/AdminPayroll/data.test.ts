import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/service";
import { changedPayable, formatPeriod, paidOnDate, payrollErrorKey, pendingReportCount, shiftMonth } from "./data";

describe("payrollErrorKey", () => {
  it("names the refusals the screen explains itself", () => {
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_ALREADY_PAID" }))).toBe("alreadyPaid");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_NOT_PAID" }))).toBe("notPaid");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "FORBIDDEN" }))).toBe("forbidden");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "VERSION_CONFLICT" }))).toBe("conflict");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_HAS_PENDING_REPORTS" }))).toBe("pendingReports");
    expect(payrollErrorKey(new ApiClientError({ message: "x", code: "PAYROLL_AMOUNT_CHANGED" }))).toBe("amountChanged");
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

describe("changedPayable (C10)", () => {
  it("reads the current payable a PAYROLL_AMOUNT_CHANGED refusal carries", () => {
    expect(changedPayable(new ApiClientError({ message: "x", code: "PAYROLL_AMOUNT_CHANGED", details: { payable: 12000 } }))).toBe(12000);
    expect(changedPayable(new ApiClientError({ message: "x", code: "PAYROLL_AMOUNT_CHANGED" }))).toBeNull();
    expect(changedPayable(new Error("x"))).toBeNull();
  });
});

describe("paidOnDate (CLIENT-45)", () => {
  it("shows the salon's day of the payout, not the UTC day", () => {
    // Paid at 08:30 in Japan on 1 Oct: the UTC instant still reads 30 Sep.
    expect(paidOnDate({ paidOn: "2026-10-01", paidAt: "2026-09-30T23:30:00.000Z" })).toBe("2026-10-01");
  });
  it("falls back to the branch date on an API without paidOn", () => {
    const row = { paidAt: "2026-09-30T15:30:00.000Z" };
    expect(paidOnDate(row)).toBe("2026-10-01");
    expect(paidOnDate(row, "Asia/Ho_Chi_Minh")).toBe("2026-09-30");
    expect(paidOnDate({ paidAt: "invalid" })).toBeNull();
    expect(paidOnDate({ paidOn: null, paidAt: null })).toBeNull();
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
