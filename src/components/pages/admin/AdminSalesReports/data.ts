import { ApiClientError, type AdminSalesReport, type AdminSalesReportTotals } from "@/service";
import { SALES_PLATFORMS } from "@/lib/sales-report-engine";
import { todayAtSalon } from "@/lib/salon-date";

export const REPORT_PAGE_SIZE = 20;
/** The API caps a page at 100; the screen asks for the most it can and pages further by cursor. */
export const REPORT_FETCH_LIMIT = 100;

export { parseWholeYen as parseReportAmount } from "@/lib/admin-format";

/** `YYYY-MM` of today in the branch's zone. */
export function currentMonth(timeZone?: string): string {
  return todayAtSalon(timeZone).slice(0, 7);
}

/** A report date is a calendar day, independent of the viewer's time zone. */
export function formatReportDate(value: string, locale: string): string {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? "\u2014" : date.toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" });
}

export function isMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** First and last calendar day of a `YYYY-MM` month, both inclusive, for the API's from/to filter. */
export function monthBounds(period: string): { readonly from: string; readonly to: string } {
  const [year, month] = period.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${period}-01`, to: `${period}-${String(last).padStart(2, "0")}` };
}

export interface ReportSummary {
  readonly count: number;
  readonly grossTotal: number;
  readonly feeTotal: number;
  readonly staffTotal: number;
  readonly salonTotal: number;
}

export function summarize(items: ReadonlyArray<AdminSalesReport>): ReportSummary {
  return items.reduce<ReportSummary>(
    (sum, item) => ({
      count: sum.count + (item.refundOfReportId ? 0 : 1),
      grossTotal: sum.grossTotal + item.grossAmount,
      feeTotal: sum.feeTotal + item.platformFee,
      staffTotal: sum.staffTotal + item.staffAmount,
      salonTotal: sum.salonTotal + item.salonAmount,
    }),
    { count: 0, grossTotal: 0, feeTotal: 0, staffTotal: 0, salonTotal: 0 },
  );
}

/**
 * The money a header shows: approved reports only, the ones that reach payroll (CLIENT-38).
 * Taken from the list's totals, which cover the whole filtered range (CLIENT-15); an older API
 * without them falls back to the loaded rows.
 */
export function approvedSummary(items: ReadonlyArray<AdminSalesReport>, totals?: AdminSalesReportTotals): ReportSummary {
  const approved = totals?.APPROVED;
  if (!approved) return summarize(items.filter((item) => item.status === "APPROVED"));
  return { count: approved.count, grossTotal: approved.grossAmount, feeTotal: approved.platformFee, staffTotal: approved.staffAmount, salonTotal: approved.salonAmount };
}

/** How many reports a batch decision left alone because they are the manager's own (C8). */
export function selfApprovalSkips(skipped: ReadonlyArray<{ readonly id: string; readonly reason: string }>): number {
  return skipped.filter((entry) => entry.reason === "SELF_APPROVAL_FORBIDDEN").length;
}

/** How many reports the filters match, whatever their status. */
export function listedCount(items: ReadonlyArray<AdminSalesReport>, totals?: AdminSalesReportTotals): number {
  return totals ? totals.APPROVED.count + totals.PENDING.count + totals.REJECTED.count : summarize(items).count;
}

export { paginate } from "@/lib/admin-pagination";

/** The selected reports a batch approval can actually take: pending and not locked. */
export function decidableIds(items: ReadonlyArray<AdminSalesReport>, selected: ReadonlySet<string>): string[] {
  return items.filter((item) => selected.has(item.id) && item.status === "PENDING" && !item.locked && !item.refundOfReportId).map((item) => item.id);
}

/** Payment-generated entries are immutable; corrections belong to the refund ledger. */
export function isReportEditable(item: AdminSalesReport): boolean {
  return !item.locked && !item.paymentId && !item.refundOfReportId;
}

/**
 * The platforms a report can be entered by hand for. APP reports are filed by the system when
 * a payment is recorded (the API refuses a manual one), so only the list and filter show APP.
 */
export const MANUAL_PLATFORMS = SALES_PLATFORMS.filter((code) => code !== "APP");

export type ReportErrorKey = "locked" | "conflict" | "forbidden" | "dateOutOfRange" | "platformAutomatic" | "notPending";

/**
 * A refusal that means the list on screen is out of date: the report was decided, edited or
 * deleted elsewhere. The screen reloads the list so the row shows what it is now.
 */
export function isStaleReportRefusal(error: unknown): boolean {
  const key = reportErrorKey(error);
  return key === "notPending" || key === "conflict";
}

/** The API refusals the screen explains in its own words; anything else shows the API's message. */
export function reportErrorKey(error: unknown): ReportErrorKey | null {
  if (!(error instanceof ApiClientError)) return null;
  switch (error.code) {
    case "SALES_REPORT_LOCKED":
      return "locked";
    case "VERSION_CONFLICT":
    case "PRECONDITION_REQUIRED":
      return "conflict";
    case "FORBIDDEN":
      return "forbidden";
    case "REPORT_DATE_OUT_OF_RANGE":
      return "dateOutOfRange";
    case "SALES_REPORT_PLATFORM_AUTOMATIC":
      return "platformAutomatic";
    case "SALES_REPORT_NOT_PENDING":
      return "notPending";
    default:
      return null;
  }
}
