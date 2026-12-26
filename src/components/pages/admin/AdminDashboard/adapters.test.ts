// The dashboard panels are thin: each one picks a hook, then hands the payload
// to a pure adapter. These tests lock the adapters — especially the "backend
// does not carry this field" branches, which are the whole reason the fixtures
// were removed.

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MISSING,
  buildActivityItems,
  buildDashboardMetrics,
  buildMonthlyNet,
  buildMonthlyRows,
  buildPaymentMethodRows,
  buildRangeRevenueRows,
  buildRevenueTrend,
  branchToday,
  buildStaffCards,
  buildTodayRevenueRows,
  workingStaffIds,
  currentMonthPeriod,
  formatClock,
  monthRange,
  pendingAppointmentCount,
  revenueRange,
  toInitials,
} from "./adapters";
import type { AdminDashboardKpi, RevenueReport } from "@/service";
import type { Translator } from "@/i18n/config";
/**
 * Echoes the key it was handed, with any interpolations appended. These tests are about
 * the adapters reaching for the right key and passing the right numbers into it; what a
 * key says in three languages is the catalogue's business, and key parity guards that.
 */
const t = Object.assign(
  (key: string, values?: Record<string, string | number>) =>
    values
      ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(",")})`
      : key,
  { has: (key: string) => KNOWN_METHODS.has(key) },
) as unknown as Translator;

const tStatus = Object.assign((key: string) => `status.${key}`, { has: () => true });

/** Only the payment methods the catalogue actually names. */
const KNOWN_METHODS = new Set(["cash", "card", "paypay", "bank_transfer", "transfer", "other"]);


const fullKpi: AdminDashboardKpi = {
  total: 12,
  confirmed: 8,
  inService: 1,
  completed: 1,
  revenue: 7_860_000,
  previousRevenue: 6_630_000,
  revenueChangePercent: 18.55,
  customerCount: 10,
  newCustomerCount: 2,
  workingStaffCount: 3,
  offStaffCount: 1,
  expenses: 1_230_000,
  refundTotal: 100_000,
  commission: 3_548_000,
  salonShare: 2_982_000,
};

// The four counters are all an older deploy is guaranteed to return.
const bareKpi: AdminDashboardKpi = { total: 4, confirmed: 2, inService: 1, completed: 1 };

function amountOf(rows: ReadonlyArray<{ id: string; value: string }>, id: string): string {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`missing row: ${id}`);
  return row.value;
}

describe("buildDashboardMetrics", () => {
  it("puts every card in a loading state while the request is in flight", () => {
    const metrics = buildDashboardMetrics(undefined, true, false, t);
    expect(metrics).toHaveLength(4);
    expect(metrics.every((metric) => metric.value === "…")).toBe(true);
    expect(metrics.every((metric) => metric.detail === "loadingDetail")).toBe(true);
  });

  it("puts every card in an error state when the request fails", () => {
    const metrics = buildDashboardMetrics(fullKpi, false, true, t);
    expect(metrics.every((metric) => metric.value === MISSING)).toBe(true);
    expect(metrics[0].detail).toBe("loadFailed");
  });

  it("renders the four live KPI cards from the branch dashboard payload", () => {
    const [appointments, revenue, customers, staff] = buildDashboardMetrics(fullKpi, false, false, t, [{ status: "PENDING_CONFIRMATION" }, { status: "PENDING_CONFIRMATION" }]);

    expect(appointments.value).toBe("12");
    expect(appointments.detail).toBe("breakdown.line(confirmed=8,inService=1,completed=1,tail=breakdown.pendingTail(count=2))");
    expect(revenue.value).toContain("7.860.000");
    expect(revenue.detail).toContain("yesterdayRevenue");
    expect(revenue.trend).toBe("18,6%");
    expect(revenue.trendDirection).toBe("up");
    expect(customers.value).toBe("10");
    expect(customers.detail).toBe("newCustomers(count=2)");
    expect(staff.value).toBe("3 / 4");
    expect(staff.detail).toBe("offStaff(count=1)");
  });

  it("flags a revenue drop as a downward trend", () => {
    const [, revenue] = buildDashboardMetrics({ ...fullKpi, revenueChangePercent: -12.34 }, false, false, t);
    expect(revenue.trend).toBe("12,3%");
    expect(revenue.trendDirection).toBe("down");
  });

  it("never invents a number when the payload omits the field", () => {
    const [appointments, revenue, customers, staff] = buildDashboardMetrics(bareKpi, false, false, t);

    expect(appointments.value).toBe("4");
    expect(appointments.detail).toBe("breakdown.line(confirmed=2,inService=1,completed=1,tail=)");
    expect(revenue.value).toBe(MISSING);
    expect(revenue.trend).toBeUndefined();
    expect(customers.value).toBe(MISSING);
    expect(customers.detail).toBe("noNewCustomers");
    expect(staff.value).toBe(MISSING);
    expect(staff.detail).toBe("noShiftData");
  });
});

describe("pendingAppointmentCount", () => {
  it("counts only pending confirmation, never cancelled, expired or other active states", () => {
    const statuses = ["CANCELLED", "CANCELLED_BY_CUSTOMER", "CANCELLED_BY_SALON", "EXPIRED", "NO_SHOW", "CHECKED_IN", "AWAITING_PAYMENT", "COMPLETED", "PENDING_CONFIRMATION"];
    expect(pendingAppointmentCount(statuses.map(status => ({ status })))).toBe(1);
    expect(pendingAppointmentCount([])).toBe(0);
  });

  it("does not invent a pending appointment from a cancelled remainder", () => {
    const kpi = { total: 3, confirmed: 0, inService: 0, completed: 2 };
    const [appointments] = buildDashboardMetrics(kpi, false, false, t, []);
    expect(appointments.detail).toBe("breakdown.line(confirmed=0,inService=0,completed=2,tail=)");
    expect(buildActivityItems({ kpi, alerts: [] }, t, tStatus)).toEqual([]);
  });
});

describe("buildRevenueTrend", () => {
  it("plots the canonical daily recognized revenue and preserves its total", () => {
    const points = buildRevenueTrend([{ date: "2026-09-25", recognizedRevenue: 30500 }, { date: "2026-09-26", recognizedRevenue: 5000 }]);
    expect(points).toEqual([{ date: "2026-09-25", label: "25/9", revenue: 30500 }, { date: "2026-09-26", label: "26/9", revenue: 5000 }]);
    expect(points.reduce((sum, point) => sum + point.revenue, 0)).toBe(35500);
  });

  it("does not mistake branch aggregates for daily points and handles an empty branch", () => {
    expect(buildRevenueTrend([{ branchId: "hiro", recognizedRevenue: 35500 }] as unknown as RevenueReport["dailyRows"])).toEqual([]);
    expect(buildRevenueTrend([])).toEqual([]);
    expect(buildRevenueTrend(undefined)).toEqual([]);
  });
});

describe("revenue rows", () => {
  it("reads today's breakdown from the dashboard KPI", () => {
    const rows = buildTodayRevenueRows(fullKpi, t);
    expect(amountOf(rows, "gross")).toContain("7.860.000");
    expect(amountOf(rows, "refund")).toContain("100.000");
    expect(rows.find((row) => row.id === "refund")?.label).toBe("summary.refund");
    expect(amountOf(rows, "cost")).toContain("1.230.000");
    expect(amountOf(rows, "commission")).toContain("3.548.000");
  });

  it("falls back to a placeholder when the KPI has not arrived", () => {
    const rows = buildTodayRevenueRows(undefined, t);
    expect(rows.map((row) => row.value)).toEqual([MISSING, MISSING, MISSING, MISSING]);
  });

  it("keeps a zero refund visible and missing legacy refund data explicit", () => {
    expect(amountOf(buildTodayRevenueRows({ ...bareKpi, refundTotal: 0 }, t), "refund")).toContain("0");
    expect(amountOf(buildTodayRevenueRows(bareKpi, t), "refund")).toBe(MISSING);
  });

  it("reads a wider range from the revenue report metrics", () => {
    const report = {
      metrics: {
        recognizedRevenue: { value: 124_560_000 },
        refundTotal: { value: 0 },
        completedAppointmentCount: { value: 42 },
      },
    } as unknown as RevenueReport;

    const rows = buildRangeRevenueRows(report, t);
    expect(amountOf(rows, "gross")).toContain("124.560.000");
    expect(amountOf(rows, "orders")).toBe("42");
  });

  it("shows a placeholder for a report metric the backend returned as null", () => {
    const report = { metrics: { recognizedRevenue: { value: null } } } as unknown as RevenueReport;
    expect(amountOf(buildRangeRevenueRows(report, t), "gross")).toBe(MISSING);
  });
});

describe("buildPaymentMethodRows", () => {
  it("returns nothing when the branch captured no payment today", () => {
    expect(buildPaymentMethodRows([], t, t)).toEqual([]);
    expect(buildPaymentMethodRows(undefined, t, t)).toEqual([]);
  });

  it("maps known method codes onto catalogue keys", () => {
    const rows = buildPaymentMethodRows([
      { method: "cash", amount: 4_560_000 },
      { method: "BANK_TRANSFER", total: 2_800_000 },
    ], t, t);
    expect(rows[0].label).toBe("cash");
    expect(rows[0].value).toContain("4.560.000");
    // The API sends this one uppercase; the lookup lowercases before it asks the
    // catalogue, so BANK_TRANSFER and bank_transfer are one method, not two.
    expect(rows[1].label).toBe("bank_transfer");
    expect(rows[1].value).toContain("2.800.000");
  });

  it("keeps an unknown method visible instead of dropping the money", () => {
    const rows = buildPaymentMethodRows([{ method: "momo" }], t, t);
    expect(rows[0].label).toBe("momo");
    expect(rows[0].value).toBe(MISSING);
  });
});

describe("buildStaffCards", () => {
  it("flattens the nested staff object the report returns", () => {
    const cards = buildStaffCards([
      {
        staff: { id: "97ea397d", displayName: "Mai Linh" },
        workingStatus: "ACTIVE",
        revenue: 2_680_000,
        commissionAmount: 1_608_000,
      },
      {
        staff: { id: "b2", displayName: "Bảo Ngọc" },
        workingStatus: "INACTIVE",
        revenue: 0,
        commissionAmount: 0,
      },
    ], t, new Set(["97ea397d", "b2"]));

    expect(cards[0]).toMatchObject({ id: "97ea397d", name: "Mai Linh", initials: "ML", status: "working" });
    expect(cards[0].revenue).toContain("2.680.000");
    expect(cards[0].payout).toContain("1.608.000");
    expect(cards[1].status).toBe("off");
  });

  it("says working only for an active technician on today's roster (CLIENT-43)", () => {
    const active = { staff: { id: "s1", displayName: "Mai Linh" }, workingStatus: "ACTIVE" };
    expect(buildStaffCards([active], t, new Set())[0].status).toBe("off");
    expect(buildStaffCards([active], t, new Set(["s1"]))[0].status).toBe("working");
    expect(buildStaffCards([active], t)[0].status).toBe("unknown");
  });

  it("reads today's WORK shifts as the roster, not leave or another day", () => {
    expect([...workingStaffIds([
      { staffId: "work", localDate: "2026-12-11", type: "WORK" },
      { staffId: "leave", localDate: "2026-12-11", type: "LEAVE" },
      { staffId: "tomorrow", localDate: "2026-12-12", type: "WORK" },
      { staffId: "untyped", localDate: "2026-12-11" },
    ], "2026-12-11")]).toEqual(["work", "untyped"]);
  });

  it("survives a row without a staff object", () => {
    const cards = buildStaffCards([{ revenue: 10 }], t);
    expect(cards[0].id).toBe("staff-0");
    expect(cards[0].name).toBe("unknownStaffName");
    expect(cards[0].payout).toBe(MISSING);
  });
});

describe("toInitials", () => {
  it.each([
    ["Mai Linh", "ML"],
    ["Yuki", "YU"],
    ["Nguyễn Thu Hương", "TH"],
    ["   ", "?"],
  ])("turns %s into %s", (name, expected) => {
    expect(toInitials(name)).toBe(expected);
  });
});

describe("monthly summary", () => {
  const report = {
    metrics: {
      recognizedRevenue: { value: 124_560_000 },
      refundTotal: { value: 1_000_000 },
      netRevenue: { value: 123_560_000 },
    },
  } as unknown as RevenueReport;

  it("takes commission from the staff-performance KPI, not the revenue report", () => {
    const rows = buildMonthlyRows(report, 56_822_000, t);
    expect(amountOf(rows, "revenue")).toContain("124.560.000");
    expect(amountOf(rows, "commission")).toContain("56.822.000");
  });

  it("marks commission as missing when staff performance failed to load", () => {
    expect(amountOf(buildMonthlyRows(report, null, t), "commission")).toBe(MISSING);
  });

  it("derives the remainder only when both sources are present", () => {
    expect(buildMonthlyNet(report, 56_822_000)).toContain("66.738.000");
    expect(buildMonthlyNet(report, null)).toBe(MISSING);
    expect(buildMonthlyNet(undefined, 1)).toBe(MISSING);
  });
});

describe("buildActivityItems", () => {
  it("returns nothing before the dashboard resolves", () => {
    expect(buildActivityItems(undefined, t, tStatus)).toEqual([]);
  });

  it("derives pending-confirmation, alert and yesterday-revenue entries", () => {
    const items = buildActivityItems({
      kpi: fullKpi,
      alerts: [{ id: "a1", startsAt: "2026-08-24T03:00:00.000Z", status: "PENDING_CONFIRMATION" }],
      branchTimeZone: "Asia/Ho_Chi_Minh",
    }, t, tStatus);

    expect(items.map((item) => item.id)).toEqual([
      "pending-appointments",
      "alert-a1",
      "previous-revenue",
    ]);
    expect(items[0].title).toBe("alert.pendingTitle(count=1)");
    expect(items[1].detail).toBe("status.PENDING");
    expect(items[1].time).toBe("10:00");
    expect(items[2].detail).toContain("6.630.000");
  });

  it("emits an empty feed when nothing needs attention", () => {
    expect(buildActivityItems({ kpi: bareKpi, alerts: [] }, t, tStatus)).toEqual([]);
  });
});

describe("formatClock", () => {
  it("renders the branch-local time regardless of where the browser runs", () => {
    expect(formatClock("2026-08-24T11:30:00.000Z", "Asia/Ho_Chi_Minh")).toBe("18:30");
  });

  it("returns a placeholder for an unparseable timestamp", () => {
    expect(formatClock("not-a-date")).toBe(MISSING);
  });
});

describe("date ranges", () => {
  afterEach(() => vi.useRealTimers());

  it("counts today as the branch's day, not the browser's (CLIENT-39)", () => {
    vi.useFakeTimers();
    // 01:30 on 11 Dec in Tokyo is still 10 Dec in Ho Chi Minh City and in UTC.
    vi.setSystemTime(new Date("2026-12-10T16:30:00.000Z"));
    expect(revenueRange("today", branchToday("Asia/Tokyo"))).toEqual({ from: "2026-12-11", to: "2026-12-12" });
    expect(revenueRange("today", branchToday("Asia/Ho_Chi_Minh"))).toEqual({ from: "2026-12-10", to: "2026-12-11" });
  });

  it("builds an exclusive end bound for each preset", () => {
    // 2026-08-19 is a Wednesday, so the week starts on Monday 2026-08-17.
    const today = new Date(2026, 7, 19);
    expect(revenueRange("today", today)).toEqual({ from: "2026-08-19", to: "2026-08-20" });
    expect(revenueRange("week", today)).toEqual({ from: "2026-08-17", to: "2026-08-20" });
    expect(revenueRange("month", today)).toEqual({ from: "2026-08-01", to: "2026-08-20" });
  });

  it("treats Sunday as the last day of the week", () => {
    // 2026-08-23 is a Sunday.
    expect(revenueRange("week", new Date(2026, 7, 23)).from).toBe("2026-08-17");
  });

  it("rolls the month range over the year boundary", () => {
    expect(currentMonthPeriod(new Date(2026, 11, 31))).toBe("2026-12");
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
    expect(monthRange("2026-08")).toEqual({ from: "2026-08-01", to: "2026-09-01" });
  });
});
