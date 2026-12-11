import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  canRead: true,
  list: undefined as { items: unknown[]; totals?: Record<string, { count: number }> } | undefined,
  reports: vi.fn(),
}));

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "vi" }));
vi.mock("@/service", () => ({
  adminService: {},
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminBranchOverview: vi.fn(),
  useAdminPermission: () => harness.canRead,
  useAdminReportExport: vi.fn(),
  useAdminSalesReports: (query: unknown, enabled: boolean) => {
    harness.reports(query, enabled);
    return { data: enabled ? harness.list : undefined };
  },
}));

import { currentMonth, monthBounds } from "../../AdminSalesReports/data";
import { ActionItems } from "./OverviewSection";

type Tile = ReactElement<{ href: string; children: ReactNode[] }>;

const items = { pendingConfirmations: 1, unreadConversations: 0, pendingSalesReports: 5, pendingLeaveRequests: 0 };
const figures = (count: number) => ({ count, grossAmount: 0, platformFee: 0, staffAmount: 0, salonAmount: 0 });

function reportsTile() {
  const nav = ActionItems({ items }) as ReactElement<{ children: Tile[] }>;
  const tile = nav.props.children.find((link) => link.props.href.startsWith("/admin/sales-reports"))!;
  const count = (tile.props.children.at(-1) as ReactElement<{ children: number }>).props.children;
  return { href: tile.props.href, count };
}

beforeEach(() => {
  harness.canRead = true;
  harness.list = { items: [], totals: { APPROVED: figures(0), PENDING: figures(2), REJECTED: figures(0) } };
  vi.clearAllMocks();
});

describe("pending sales-report tile (CLIENT-42)", () => {
  it("counts the current month's pending reports, as the page it opens lists them, and opens it filtered to pending", () => {
    const { from, to } = monthBounds(currentMonth());
    expect(reportsTile()).toEqual({ href: "/admin/sales-reports?status=PENDING", count: 2 });
    expect(harness.reports).toHaveBeenCalledWith(expect.objectContaining({ branchId: "hiro", from, to, status: "PENDING" }), true);
  });

  it("keeps the API's count for a login that cannot read reports, without asking for them", () => {
    harness.canRead = false;
    expect(reportsTile().count).toBe(5);
    expect(harness.reports).toHaveBeenCalledWith(expect.anything(), false);
  });
});
