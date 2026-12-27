import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  states: [] as unknown[],
  nextState: 0,
  writes: [] as Array<{ slot: number; value: unknown }>,
  page: { items: [] as unknown[], pageInfo: { hasNextPage: false, endCursor: null } } as Record<string, unknown>,
  loading: false,
  error: false,
  staff: [] as unknown[],
  user: { id: "manager-account" } as { id: string } | null,
  query: undefined as Record<string, unknown> | undefined,
  remove: vi.fn(),
  decideMany: vi.fn(),
  reload: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.states ? harness.states[slot] : typeof initial === "function" ? initial() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => Object.assign((key: string) => key, { has: () => true }) }));
vi.mock("@heroui/react", () => ({
  Button: "button",
  Card: Object.assign("card", { Header: "header", Content: "section", Footer: "footer" }),
  Modal: Object.assign("dialog", { Backdrop: "backdrop", Container: "container", Dialog: "dialog", Header: "header", Heading: "h1", Body: "main", Footer: "footer" }),
}));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: "main" }));
vi.mock("@/components/blocks/admin/AdminPagination", () => ({ AdminPagination: "nav" }));
vi.mock("@/components/blocks/admin/AdminSelectField", () => ({ AdminSelectField: "select" }));
vi.mock("@/components/blocks/admin/MonthPicker", () => ({ MonthPicker: "month-picker" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: harness.notify }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    constructor(input: { message: string; code?: string }) { super(input.message); this.code = input.code; }
  },
  adminService: { deleteSalesReport: harness.remove, decideSalesReports: harness.decideMany },
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminBranchList: () => ({ data: { items: [{ id: "hiro", name: "Hiroshima", timezone: "Asia/Tokyo" }] } }),
  useAdminPermission: () => true,
  useAdminStaff: () => ({ data: { items: harness.staff } }),
  useAdminSalesReports: (query: Record<string, unknown> | undefined) => {
    harness.query = query;
    return { data: harness.page, isLoading: harness.loading, error: harness.error, mutate: harness.reload };
  },
  useAdminSalesReportPreview: () => ({}),
  useAuth: () => ({ user: harness.user }),
}));

import { ApiClientError, type AdminSalesReport } from "@/service";
import { AdminSalesReportsComponent } from "./component";

type Element = ReactElement<{ children?: ReactNode; onPress?: () => void }>;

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

function findElement(node: ReactNode, type: string): ReactElement<{ value?: string; min?: string; max?: string; onChange?: (value: string) => void; children?: ReactNode }> | undefined {
  if (Array.isArray(node)) return node.map((child) => findElement(child, type)).find(Boolean);
  if (node && typeof node === "object" && "props" in node) {
    const element = node as Element;
    return element.type === type ? element : findElement(element.props.children, type);
  }
}

function rerender() {
  for (const { slot, value } of harness.writes) harness.states[slot] = value;
  harness.nextState = 0;
  return AdminSalesReportsComponent();
}

const SLOT = { deleting: 11, actionError: 13 } as const;

const pending = {
  id: "report", staffId: "staff", reportDate: "2026-12-01", servedAt: null, platform: "HOT_PEPPER",
  coursePrice: 8000, accessoryAmount: 0, grossAmount: 8000, platformFee: 0, staffRatePercent: 50,
  staffAmount: 4000, salonAmount: 4000, paymentMethod: "CASH", status: "PENDING", locked: false,
  paymentId: null, refundOfReportId: null, version: 3,
} as unknown as AdminSalesReport;

function render(states: Record<number, unknown> = {}) {
  harness.nextState = 0;
  harness.states = [];
  for (const [slot, value] of Object.entries(states)) harness.states[Number(slot)] = value;
  return AdminSalesReportsComponent();
}

beforeEach(() => {
  harness.writes = [];
  harness.page = { items: [pending], pageInfo: { hasNextPage: false, endCursor: null } };
  harness.staff = [];
  harness.loading = false;
  harness.error = false;
  harness.user = { id: "manager-account" };
  vi.clearAllMocks();
});

function hasText(node: ReactNode, text: string): boolean {
  if (Array.isArray(node)) return node.some((child) => hasText(child, text));
  if (node && typeof node === "object" && "props" in node) return hasText((node as Element).props.children, text);
  return node === text;
}

it.each(["loading", "failed"])("withholds amounts and the empty state while %s", (state) => {
  harness.page = { items: state === "failed" ? [pending] : [] };
  harness.loading = state === "loading";
  harness.error = state === "failed";
  const tree = render();
  expect(hasText(tree, "\u2014")).toBe(true);
  expect(hasText(tree, "\u00a50")).toBe(false);
  expect(hasText(tree, "empty")).toBe(false);
  expect(hasText(tree, "Dec 1, 2026")).toBe(false);
});

it("shows the localized date and a genuine zero when no reports are approved", () => {
  const tree = render();
  expect(hasText(tree, "Dec 1, 2026")).toBe(true);
  expect(hasText(tree, "\u00a50")).toBe(true);
});

describe("batch decisions (C8)", () => {
  it("keeps the approval day inside the viewed month", () => {
    const tree = render({ 0: "2026-03", 14: "2026-03-31" });
    findElement(tree, "month-picker")!.props.onChange!("2024-02");
    const field = findElement(rerender(), "input")!;
    expect(field.props).toMatchObject({ value: "2024-02-01", min: "2024-02-01", max: "2024-02-29" });
  });

  it("confirms branch, day and all staff before approving a filtered day", () => {
    harness.decideMany.mockResolvedValue({ decided: 2, skipped: [] });
    const tree = render({ 0: "2026-12", 1: "staff", 14: "2026-12-03" });
    action(tree, "actions.approveDay")!();
    expect(harness.decideMany).not.toHaveBeenCalled();
    const dialog = findElement(rerender(), "dialog")!;
    for (const value of ["Hiroshima", "Dec 3, 2026", "filters.allStaff"]) expect(hasText(dialog, value)).toBe(true);
    action(dialog, "modal.cancel")!();
    expect(findElement(rerender(), "dialog")).toBeUndefined();
    expect(harness.decideMany).not.toHaveBeenCalled();
    action(rerender(), "actions.approveDay")!();
    action(rerender(), "actions.approve")!();
    expect(harness.decideMany).toHaveBeenCalledWith({ decision: "APPROVE", branchId: "hiro", date: "2026-12-03" });
  });

  it("says which reports stayed pending because they are the manager's own", async () => {
    harness.decideMany.mockResolvedValue({ decided: 3, skipped: [{ id: "mine", reason: "SELF_APPROVAL_FORBIDDEN" }] });
    action(render(), "actions.approveDay")!();
    action(rerender(), "actions.approve")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.decideMany).toHaveBeenCalledWith(expect.objectContaining({ decision: "APPROVE", branchId: "hiro" }));
    expect(harness.writes).toContainEqual({ slot: SLOT.actionError, value: "selfApprovalSkipped" });
  });

  it("adds no such line when nothing of the manager's own was skipped", async () => {
    harness.decideMany.mockResolvedValue({ decided: 3, skipped: [{ id: "old", reason: "LOCKED" }] });
    action(render(), "actions.approveDay")!();
    action(rerender(), "actions.approve")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.writes).not.toContainEqual({ slot: SLOT.actionError, value: "selfApprovalSkipped" });
  });
});

describe("deleting a report that is no longer pending", () => {
  it("explains the refusal, closes the dialog and reloads the list so the row shows its status", async () => {
    harness.remove.mockRejectedValue(new ApiClientError({ message: "Chi xoa duoc bao cao cho duyet.", code: "SALES_REPORT_NOT_PENDING" }));
    action(render({ [SLOT.deleting]: pending }), "actionDelete")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.remove).toHaveBeenCalledWith("report", 3);
    expect(harness.writes).toContainEqual({ slot: SLOT.actionError, value: "errors.notPending" });
    expect(harness.writes).toContainEqual({ slot: SLOT.deleting, value: null });
    expect(harness.reload).toHaveBeenCalled();
  });

  it("keeps the dialog and the list for a failure that says nothing about the row", async () => {
    harness.remove.mockRejectedValue(new ApiClientError({ message: "x", code: "NETWORK_ERROR" }));
    action(render({ [SLOT.deleting]: pending }), "actionDelete")!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.writes).not.toContainEqual({ slot: SLOT.deleting, value: null });
    expect(harness.reload).not.toHaveBeenCalled();
  });
});

describe("opened from the overview's pending tile (CLIENT-42)", () => {
  it("starts filtered to pending, and ignores a status it does not know", () => {
    harness.nextState = 0;
    harness.states = [];
    AdminSalesReportsComponent({ initialStatus: "PENDING" });
    expect(harness.query).toMatchObject({ status: "PENDING" });
    harness.nextState = 0;
    AdminSalesReportsComponent({ initialStatus: "BOGUS" });
    expect(harness.query?.status).toBeUndefined();
  });
});
