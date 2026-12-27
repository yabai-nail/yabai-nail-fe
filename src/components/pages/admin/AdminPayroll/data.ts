import { isoDateInTimeZone } from "@/lib/salon-date";
import { ApiClientError } from "@/service";

export { currentMonth, isMonth } from "../AdminSalesReports/data";

export type PayrollErrorKey = "alreadyPaid" | "notPaid" | "forbidden" | "conflict" | "pendingReports" | "amountChanged";

/** The API refusals the screen explains in its own words; anything else shows the API's message. */
export function payrollErrorKey(error: unknown): PayrollErrorKey | null {
  if (!(error instanceof ApiClientError)) return null;
  switch (error.code) {
    case "PAYROLL_ALREADY_PAID":
      return "alreadyPaid";
    case "PAYROLL_NOT_PAID":
      return "notPaid";
    case "FORBIDDEN":
      return "forbidden";
    case "VERSION_CONFLICT":
      return "conflict";
    case "PAYROLL_HAS_PENDING_REPORTS":
      return "pendingReports";
    case "PAYROLL_AMOUNT_CHANGED":
      return "amountChanged";
    default:
      return null;
  }
}

/** How many reports a PAYROLL_HAS_PENDING_REPORTS refusal says are still pending (`error.details.pendingCount`); 0 when it doesn't say. */
export function pendingReportCount(error: unknown): number {
  if (!(error instanceof ApiClientError)) return 0;
  const details = error.details as { readonly pendingCount?: unknown } | null | undefined;
  return typeof details?.pendingCount === "number" ? details.pendingCount : 0;
}

/** The payable a PAYROLL_AMOUNT_CHANGED refusal says is current (`error.details.payable`); null when it doesn't say. */
export function changedPayable(error: unknown): number | null {
  if (!(error instanceof ApiClientError)) return null;
  const details = error.details as { readonly payable?: unknown } | null | undefined;
  return typeof details?.payable === "number" ? details.payable : null;
}

/**
 * The day a payout was made, as the salon counts days (CLIENT-45). `paidAt` is a UTC instant, so
 * its first ten characters named the day before for a payout between 00:00 and 09:00 in Japan.
 */
export function paidOnDate(row: { readonly paidOn?: string | null; readonly paidAt: string | null }, timeZone?: string): string | null {
  if (row.paidOn) return row.paidOn;
  if (!row.paidAt) return null;
  const instant = new Date(row.paidAt);
  return Number.isNaN(instant.getTime()) ? null : isoDateInTimeZone(instant, timeZone);
}

/** The month label shown to people: "09/2026" from "2026-09". */
export function formatPeriod(period: string): string {
  const [year, month] = period.split("-");
  return year && month ? `${month}/${year}` : period;
}

/** The previous and next month of a `YYYY-MM`, for the month stepper. */
export function shiftMonth(period: string, delta: number): string {
  const [year, month] = period.split("-").map(Number);
  const moved = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${moved.getUTCFullYear()}-${String(moved.getUTCMonth() + 1).padStart(2, "0")}`;
}
