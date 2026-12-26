import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  states: [] as unknown[],
  nextState: 0,
  writes: [] as Array<{ slot: number; value: unknown }>,
  revenueArgs: [] as unknown[],
  customersQuery: undefined as unknown,
  exportStatus: undefined as { status: string; errorCode?: string } | undefined,
  create: vi.fn(),
  download: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.states ? harness.states[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useRef: (initial: unknown) => ({ current: initial }),
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
  useLocale: () => "en",
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/lib/salon-date", async (load) => ({ ...await load<typeof import("@/lib/salon-date")>(), todayAtSalon: () => "2026-12-11" }));
vi.mock("@/service", () => {
  const list = () => ({ data: { items: [] } });
  return {
    adminService: { createReportExport: harness.create, reportExportDownloadUrl: harness.download },
    useAdminPermission: () => true,
    useAdminAccounts: list,
    useAdminBranchList: list,
    useAdminServices: list,
    useAdminStaff: list,
    useAdminBranchesReport: () => ({ data: undefined }),
    useAdminCustomersReport: (query: unknown) => {
      harness.customersQuery = query;
      return { data: undefined };
    },
    useAdminStaffPerformanceReport: () => ({ data: undefined }),
    useRevenueReport: (...args: unknown[]) => {
      harness.revenueArgs = args;
      return { data: { from: "2026-11-11T15:00:00.000Z", toExclusive: "2026-12-11T15:00:00.000Z", metrics: {}, rows: [] } };
    },
    useAdminReportExport: () => ({ data: harness.exportStatus, mutate: vi.fn() }),
  };
});

import { AdminReportsComponent } from "./component";

type Props = Record<string, unknown> & { children?: ReactNode };

function find(node: ReactNode, match: (props: Props) => boolean): Props | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, match); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const props = (node as ReactElement<Props>).props;
    return match(props) ? props : find(props.children, match);
  }
}

// useState order: 0 kind, 1 page, 2 range, 3 exportInfo, 4 exportBusy, 5 exportError, 6 downloadUrl.
const SLOT = { page: 1, range: 2, exportInfo: 3 } as const;

function render(states: Record<number, unknown> = {}) {
  harness.nextState = 0;
  harness.states = [];
  for (const [slot, value] of Object.entries(states)) harness.states[Number(slot)] = value;
  return AdminReportsComponent();
}

beforeEach(() => {
  harness.writes = [];
  harness.exportStatus = undefined;
  vi.clearAllMocks();
});

describe("report range (CLIENT-44)", () => {
  it("opens on the last 30 days up to today and asks every report for that range", () => {
    render();
    expect(harness.revenueArgs).toEqual(["2026-11-12", "2026-12-12", true]);
    expect(harness.customersQuery).toEqual({ from: "2026-11-12", toExclusive: "2026-12-12" });
  });

  it("asks for the chosen range, the end day included", () => {
    render({ [SLOT.range]: { from: "2026-01-01", to: "2026-01-31" } });
    expect(harness.revenueArgs.slice(0, 2)).toEqual(["2026-01-01", "2026-02-01"]);
    expect(harness.customersQuery).toEqual({ from: "2026-01-01", toExclusive: "2026-02-01" });
  });

  it("keeps the range in order and starts the new report on its first page", () => {
    const to = find(render(), (props) => props.id === "report-to")!;
    (to.onChange as (value: string) => void)("2026-11-01");
    expect(harness.writes).toContainEqual({ slot: SLOT.range, value: { from: "2026-11-01", to: "2026-11-01" } });
    expect(harness.writes).toContainEqual({ slot: SLOT.page, value: 1 });
    expect(harness.writes).toContainEqual({ slot: SLOT.exportInfo, value: null });
  });
});

describe("report exports", () => {
  it("asks for the file in the reader's language (C14)", async () => {
    harness.create.mockResolvedValue({ exportId: "e1", status: "QUEUED" });
    const create = find(render(), (props) => props.children === "createExport")!;
    (create.onPress as () => void)();
    await Promise.resolve();
    expect(harness.create).toHaveBeenCalledWith(expect.objectContaining({ reportType: "REVENUE_SUMMARY", locale: "en" }));
  });

  it.each(["QUEUED", "FAILED", "READY"])("only offers a link for a ready export (%s)", (status) => {
    harness.exportStatus = { status };
    const tree = render({ [SLOT.exportInfo]: { exportId: "e1", status: "QUEUED" } });
    expect(Boolean(find(tree, (props) => props.children === "getLink"))).toBe(status === "READY");
  });

  it("ignores a creation that completes after a range change", async () => {
    harness.create.mockResolvedValue({ exportId: "old", status: "READY" });
    const tree = render();
    (find(tree, (props) => props.children === "createExport")!.onPress as () => void)();
    (find(tree, (props) => props.id === "report-to")!.onChange as (day: string) => void)("2026-12-01");
    harness.writes = [];
    await Promise.resolve();
    expect(harness.writes).toEqual([]);
  });

  it("ignores a link that arrives after a tab change", async () => {
    harness.download.mockResolvedValue({ signedUrl: "old" });
    const tree = render({ [SLOT.exportInfo]: { exportId: "e1", status: "READY" } });
    (find(tree, (props) => props.children === "getLink")!.onPress as () => void)();
    expect(harness.download).toHaveBeenCalledWith("e1");
    (find(tree, (props) => props.children === "kind.staff")!.onPress as () => void)();
    harness.writes = [];
    await Promise.resolve();
    expect(harness.writes).toEqual([]);
  });

  it("names why a build failed (CLIENT-41)", () => {
    harness.exportStatus = { status: "FAILED", errorCode: "REPORT_NO_DATA" };
    const tree = render({ [SLOT.exportInfo]: { exportId: "e1", status: "QUEUED" } });
    expect(find(tree, (props) => props.children === "failedNoData")).toBeDefined();
  });
});
