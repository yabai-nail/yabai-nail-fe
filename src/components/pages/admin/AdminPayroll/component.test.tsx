import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  branchId: "hiro",
  rows: [] as unknown[],
  loadError: false,
  states: [] as unknown[],
  nextState: 0,
  writes: [] as Array<{ slot: number; value: unknown }>,
  cleanups: [] as Array<() => void>,
  create: vi.fn(),
  download: vi.fn(),
  notify: vi.fn(),
  pay: vi.fn(),
  reload: vi.fn(),
  exportStatus: { status: "READY" } as { status: string; errorCode?: string },
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.states ? harness.states[slot] : typeof initial === "function" ? initial() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useRef: (value: unknown) => ({ current: value }),
  useEffect: (effect: () => (() => void)) => { harness.cleanups.push(effect()); },
}));
vi.mock("next-intl", () => ({ useTranslations: () => Object.assign((key: string) => key, { has: () => true }), useLocale: () => "ja" }));
vi.mock("@heroui/react", () => ({
  Button: "button",
  Card: Object.assign("card", { Header: "header", Content: "section" }),
  Modal: "dialog",
}));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: "main" }));
vi.mock("@/components/blocks/admin/MonthPicker", () => ({ MonthPicker: "month-picker" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: harness.notify }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    readonly details?: unknown;
    constructor(input: { message: string; code?: string; details?: unknown }) { super(input.message); this.code = input.code; this.details = input.details; }
  },
  adminService: { createReportExport: harness.create, reportExportDownloadUrl: harness.download, markPayrollPaid: harness.pay },
  useAdminBranchList: () => ({ data: { items: [{ id: "hiro", timezone: "Asia/Ho_Chi_Minh" }] } }),
  useAdminBranch: () => ({ branchId: harness.branchId }),
  useAdminPermission: () => true,
  useAdminPayroll: () => ({ error: harness.loadError, data: { rows: harness.rows }, mutate: harness.reload }),
  useAdminReportExport: () => ({ data: harness.exportStatus, mutate: vi.fn() }),
}));

import { ApiClientError } from "@/service";
import { AdminPayrollComponent } from "./component";

type Element = ReactElement<{ children?: ReactNode; onPress?: () => void; isDisabled?: boolean }>;

function button(node: ReactNode, label: string): Element | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = button(child, label); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as Element;
    return element.props.children === label && element.props.onPress ? element : button(element.props.children, label);
  }
}

function action(node: ReactNode, label: string): (() => void) | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = action(child, label); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as Element;
    const children = element.props.children;
    if ((children === label || Array.isArray(children) && children.includes(label)) && element.props.onPress) return element.props.onPress;
    return action(children, label);
  }
}

function hasText(node: ReactNode, text: string): boolean {
  if (Array.isArray(node)) return node.some((child) => hasText(child, text));
  if (node && typeof node === "object" && "props" in node) return hasText((node as Element).props.children, text);
  return node === text;
}

function boundary(period = "2026-09") {
  harness.nextState = 0;
  harness.states = [period];
  return AdminPayrollComponent();
}

function sheet(withExport = false, confirm: unknown = null): ReactNode {
  const parent = boundary();
  harness.nextState = 0;
  harness.states = [confirm, null, null, withExport ? { exportId: "september-file", status: "READY" } : null, null];
  return (parent.type as (props: typeof parent.props) => ReactNode)(parent.props);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  harness.branchId = "hiro";
  harness.rows = [];
  harness.loadError = false;
  harness.states = [];
  harness.nextState = 0;
  harness.writes = [];
  harness.cleanups = [];
  harness.exportStatus = { status: "READY" };
  vi.clearAllMocks();
});

it("defaults payroll to the branch month and passes its zone to the sheet", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-09-30T15:30:00Z"));
    expect(AdminPayrollComponent().props).toMatchObject({ period: "2026-09", timeZone: "Asia/Ho_Chi_Minh" });
  } finally {
    vi.useRealTimers();
  }
});

it("shows paid date only for a PAID payroll row", () => {
  const row = {
    staffId: "staff", displayName: "Technician", active: true,
    approvedCount: 4, grossTotal: 11700, feeTotal: 0, staffTotal: 1170,
    salonTotal: 10530, baseSalary: 0, payable: 1170,
    status: "UNLOCKED", periodId: "period", paidAt: "2026-09-26T00:00:00Z",
    paidBy: "owner", unlockedAt: "2026-09-27T00:00:00Z", periodVersion: 1,
  };
  harness.rows = [row];
  expect(hasText(sheet(), "paidOn")).toBe(false);
  harness.rows = [{ ...row, status: "PAID" }];
  expect(hasText(sheet(), "paidOn")).toBe(true);
  // A PAID row without paidOn or paidAt names no day.
  harness.rows = [{ ...row, status: "PAID", paidAt: null }];
  expect(hasText(sheet(), "paidOn")).toBe(false);
});

describe("pending reports block Pay", () => {
  const open = {
    staffId: "staff", displayName: "Technician", active: true,
    approvedCount: 4, grossTotal: 11700, feeTotal: 0, staffTotal: 1170,
    salonTotal: 10530, baseSalary: 0, payable: 1170,
    status: "OPEN", periodId: null, paidAt: null, paidBy: null, unlockedAt: null, periodVersion: null, pendingCount: 0,
  };

  it("disables Pay, with the count and a hint, while the technician has pending reports", () => {
    harness.rows = [{ ...open, pendingCount: 2 }];
    const tree = sheet();
    expect(button(tree, "actions.pay")?.props.isDisabled).toBe(true);
    expect(hasText(tree, "pendingBadge")).toBe(true);
    expect(hasText(tree, "payBlocked")).toBe(true);
  });

  it("names the month to approve when a refund waits for an earlier month's report", () => {
    harness.rows = [{ ...open, pendingCount: 1, pendingMonths: ["2026-08"] }];
    expect(hasText(sheet(), "payBlockedMonths")).toBe(true);
  });

  it("enables Pay and shows no count once every report is decided", () => {
    harness.rows = [open];
    const tree = sheet();
    expect(button(tree, "actions.pay")?.props.isDisabled).toBe(false);
    expect(hasText(tree, "pendingBadge")).toBe(false);
    expect(hasText(tree, "payBlocked")).toBe(false);
  });

  it("blocks Pay on a cached row after refresh fails", () => {
    harness.rows = [open];
    harness.loadError = true;
    expect(button(sheet(), "actions.pay")?.props.isDisabled).toBe(true);
  });

  it("keeps Pay locked until the refreshed row arrives", async () => {
    harness.rows = [open];
    const paid = { ...open, status: "PAID" };
    const refresh = deferred<{ rows: typeof paid[] }>();
    harness.pay.mockResolvedValueOnce(paid);
    harness.reload.mockReturnValueOnce(refresh.promise);
    action(sheet(false, { kind: "pay", row: open }), "confirm.pay.action")!();
    await Promise.resolve();
    expect(harness.reload).toHaveBeenCalled();
    expect(harness.writes).toContainEqual({ slot: 1, value: open.staffId });
    expect(harness.writes).not.toContainEqual({ slot: 1, value: null });
    harness.rows = [paid];
    refresh.resolve({ rows: [paid] });
    await refresh.promise;
    expect(harness.writes).toContainEqual({ slot: 1, value: null });
    expect(button(sheet(), "actions.pay")).toBeUndefined();
  });

  it("explains a Pay refused for a report filed after the sheet loaded, and reloads the sheet", async () => {
    harness.rows = [open];
    harness.pay.mockRejectedValue(new ApiClientError({ message: "raw", code: "PAYROLL_HAS_PENDING_REPORTS", details: { pendingCount: 1 } }));
    action(sheet(false, { kind: "pay", row: open }), "confirm.pay.action")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.pay).toHaveBeenCalledWith("hiro", "staff", "2026-09", 1170);
    expect(harness.writes).toContainEqual({ slot: 2, value: "errors.pendingReports" });
    expect(harness.reload).toHaveBeenCalled();
  });

  it("pays the amount on screen, and reloads with a message when it changed meanwhile (C10)", async () => {
    harness.rows = [open];
    harness.pay.mockRejectedValue(new ApiClientError({ message: "raw", code: "PAYROLL_AMOUNT_CHANGED", details: { payable: 1500 } }));
    action(sheet(false, { kind: "pay", row: open }), "confirm.pay.action")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.pay).toHaveBeenCalledWith("hiro", "staff", "2026-09", 1170);
    expect(harness.writes).toContainEqual({ slot: 2, value: "errors.amountChanged" });
    expect(harness.reload).toHaveBeenCalled();
  });
});

describe("payroll export branch/month lifetime", () => {
  it("keeps month selection outside the keyed sheet and changes identity for either filter", () => {
    const september = boundary();
    expect(september.props.period).toBe("2026-09");
    expect(boundary("2026-08").key).not.toBe(september.key);
    harness.branchId = "tokyo";
    expect(boundary().key).not.toBe(september.key);
    expect(boundary().props.period).toBe("2026-09");
  });

  it.each(["resolve", "reject"] as const)("ignores a queued export that %ss after the old sheet unmounts", async (outcome) => {
    const pending = deferred<{ exportId: string; status: string }>();
    harness.create.mockReturnValue(pending.promise);
    action(sheet(), "exportSheet")!();
    // C14: the file is written in the reader's language.
    expect(harness.create).toHaveBeenCalledWith({ reportType: "PAYROLL_MONTHLY", format: "XLSX", locale: "ja", filters: { branchId: "hiro", period: "2026-09" } });
    const writesBefore = harness.writes.length;
    harness.cleanups.forEach((cleanup) => cleanup());
    if (outcome === "resolve") pending.resolve({ exportId: "late-september", status: "QUEUED" });
    else pending.reject(new Error("old month failed"));
    await pending.promise.catch(() => undefined);
    expect(harness.writes).toHaveLength(writesBefore);
    expect(harness.notify).not.toHaveBeenCalled();
  });

  it("ignores a late download URL after changing month or branch", async () => {
    const pending = deferred<{ signedUrl: string }>();
    harness.download.mockReturnValue(pending.promise);
    action(sheet(true), "getLink")!();
    expect(harness.download).toHaveBeenCalledWith("september-file");
    const writesBefore = harness.writes.length;
    harness.cleanups.forEach((cleanup) => cleanup());
    pending.resolve({ signedUrl: "https://example.test/old-september.xlsx" });
    await pending.promise;
    expect(harness.writes).toHaveLength(writesBefore);
  });

  it("names why a build failed instead of only saying it failed (CLIENT-41)", () => {
    harness.exportStatus = { status: "FAILED", errorCode: "REPORT_NO_DATA" };
    expect(hasText(sheet(true), "failedNoData")).toBe(true);
    harness.exportStatus = { status: "READY" };
    expect(hasText(sheet(true), "failedNoData")).toBe(false);
  });

  it("retains a successful export for the still-active sheet", async () => {
    const info = { exportId: "current-september", status: "QUEUED" };
    harness.create.mockResolvedValue(info);
    action(sheet(), "exportSheet")!();
    await Promise.resolve();
    expect(harness.writes).toContainEqual({ slot: 3, value: info });
    expect(harness.notify).toHaveBeenCalledWith("exportQueued");
  });
});
