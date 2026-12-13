import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  nextState: 0,
  preset: {} as Record<number, unknown>,
  writes: [] as Array<{ slot: number; value: unknown }>,
  service: {
    decideLeaveRequest: vi.fn(),
    updateStaffShift: vi.fn(),
    deleteStaffShift: vi.fn(),
    createStaffShift: vi.fn(),
    createLeaveRequest: vi.fn(),
  },
  shiftsQuery: [] as unknown[],
  mutateShifts: vi.fn(),
  mutateLeave: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.preset ? harness.preset[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({
  useLocale: () => "vi",
  useTranslations: () => Object.assign(
    (key: string, values?: Record<string, unknown>) => (values ? `${key}(${Object.entries(values).map(([name, value]) => `${name}=${String(value)}`).join(",")})` : key),
    { has: () => false },
  ),
}));
vi.mock("@/lib/salon-date", () => ({ todayAtSalon: () => "2026-12-13" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    readonly status?: number;
    readonly affectedAppointmentIds?: ReadonlyArray<string>;
    constructor(input: { message: string; code?: string; status?: number; affectedAppointmentIds?: ReadonlyArray<string> }) {
      super(input.message);
      this.code = input.code;
      this.status = input.status;
      this.affectedAppointmentIds = input.affectedAppointmentIds;
    }
  },
  adminService: harness.service,
  useAdminPermission: () => true,
  useAdminStaffShifts: (...args: unknown[]) => {
    harness.shiftsQuery = args;
    return { data: { items: [SHIFT] }, isLoading: false, error: null, mutate: harness.mutateShifts };
  },
  useAdminLeaveRequests: () => ({ data: { items: [LEAVE] }, mutate: harness.mutateLeave }),
  useAdminStaff: () => ({ data: { items: [{ id: "s1", displayName: "On leave" }, { id: "s2", displayName: "Mai" }] } }),
}));

import { ApiClientError } from "@/service";
import { LeaveResolutionDialog } from "./LeaveResolutionDialog";
import { StaffShiftsPanel } from "./StaffShiftsPanel";

const SHIFT = { id: "sh1", staffId: "s1", branchId: "b1", localDate: "2026-12-20", startLocalTime: "09:00:00", endLocalTime: "17:00:00", type: "WORK", approvalStatus: "APPROVED", version: 3 };
const LEAVE = { id: "r1", staffId: "s1", branchId: "b1", from: "2026-12-21", to: "2026-12-21", status: "PENDING" };
// useState order. Panel: 0 openMode, 1 decisionPending, 2 decisionError, 3 editing, 4 resolving.
// Edit dialog: 0 start, 1 end, 2 busy, 3 error, 4 stranded, 5 dialogMode. Resolution dialog: 0 action, 1 replacement, 2 started, 3 busy, 4 error.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
function walk(node: ReactNode, visit: (element: Element) => void) {
  if (Array.isArray(node)) node.forEach((child) => walk(child, visit));
  else if (node && typeof node === "object" && "props" in node) {
    visit(node as Element);
    walk((node as Element).props.children, visit);
  }
}
function find(node: ReactNode, match: (element: Element) => boolean): Element | undefined {
  let found: Element | undefined;
  walk(node, (element) => { if (!found && match(element)) found = element; });
  return found;
}
const textOf = (element: Element) => {
  const parts: string[] = [];
  const collect = (node: ReactNode) => {
    if (typeof node === "string" || typeof node === "number") parts.push(String(node));
    else if (Array.isArray(node)) node.forEach(collect);
    else if (node && typeof node === "object" && "props" in node) collect((node as Element).props.children);
  };
  collect(element.props.children);
  return parts.join("");
};
const button = (tree: ReactNode, label: string) => find(tree, (element) => typeof element.props.onPress === "function" && (element.props["aria-label"] === label || textOf(element) === label));
function renderChild(tree: ReactNode, name: string): ReactNode {
  const element = find(tree, (candidate) => typeof candidate.type === "function" && candidate.type.name === name)!;
  harness.nextState = 0;
  return (element.type as (props: unknown) => ReactNode)(element.props);
}
const panel = () => StaffShiftsPanel({ branchId: "b1", staffId: "s1" });
/** Where the links the refused bookings got point (Q10, Q11, CLIENT-9). */
function bookingLinks(tree: ReactNode): string[] {
  const list = find(tree, (element) => typeof element.type === "function" && element.type.name === "RefusedBookingLinks");
  const hrefs: string[] = [];
  if (list) walk((list.type as (props: unknown) => ReactNode)(list.props), (element) => { if (element.type === "a") hrefs.push(element.props.href as string); });
  return hrefs;
}
/** Renders a component again with the state its last run wrote. */
function rerender(render: () => ReactNode): ReactNode {
  harness.preset = Object.fromEntries(harness.writes.map(({ slot, value }) => [slot, value]));
  harness.nextState = 0;
  return render();
}

beforeEach(() => {
  harness.nextState = 0;
  harness.preset = {};
  harness.writes = [];
  vi.clearAllMocks();
});

describe("shift roster (C2, CLIENT-10)", () => {
  it("reads this technician's shifts, which the API starts at the branch's today", () => {
    panel();
    expect(harness.shiftsQuery).toEqual(["b1", { staffId: "s1" }]);
  });
});

describe("leave approval (C4, CLIENT-9)", () => {
  it("approves without cancelling anything, and asks what to do when the API names overlapping bookings", async () => {
    harness.service.decideLeaveRequest.mockRejectedValue(new ApiClientError({ message: "x", code: "LEAVE_APPROVAL_REQUIRES_RESOLUTION", status: 409, affectedAppointmentIds: ["a1", "a2"] }));
    (button(panel(), "shifts.approve")!.props.onPress as () => void)();
    await flush();
    expect(harness.service.decideLeaveRequest).toHaveBeenCalledWith("b1", "r1", { decision: "APPROVE" }, undefined, ["LEAVE_APPROVAL_REQUIRES_RESOLUTION"]);
    expect(harness.writes).toContainEqual({ slot: 4, value: { requestId: "r1", affected: 2 } });
    expect(harness.writes.filter(({ slot }) => slot === 2).map(({ value }) => value)).toEqual([null]);
  });

  it("offers reassigning to anyone but the technician on leave, and sends the replacement", async () => {
    harness.preset = { 1: "s2" };
    harness.service.decideLeaveRequest.mockResolvedValue({});
    const onDecided = vi.fn();
    const tree = LeaveResolutionDialog({ branchId: "b1", staffId: "s1", requestId: "r1", affected: 2, onClose: vi.fn(), onDecided });
    const select = find(tree, (element) => Array.isArray(element.props.options))!;
    expect((select.props.options as Array<{ value: string }>).map(({ value }) => value)).toEqual(["", "s2"]);
    (button(tree, "resolution.confirm")!.props.onPress as () => void)();
    await flush();
    expect(harness.service.decideLeaveRequest).toHaveBeenCalledWith("b1", "r1", { decision: "APPROVE", resolution: { action: "REASSIGN", replacementStaffId: "s2" } }, undefined, ["LEAVE_HAS_STARTED_APPOINTMENTS"]);
    expect(onDecided).toHaveBeenCalled();
  });

  it("names how many bookings a cancel drops, and falls back to reassigning when some already started", async () => {
    harness.preset = { 0: "CANCEL" };
    harness.service.decideLeaveRequest.mockRejectedValue(new ApiClientError({ message: "x", code: "LEAVE_HAS_STARTED_APPOINTMENTS", status: 409, affectedAppointmentIds: ["a1"] }));
    const tree = LeaveResolutionDialog({ branchId: "b1", staffId: "s1", requestId: "r1", affected: 2, onClose: vi.fn(), onDecided: vi.fn() });
    expect(find(tree, (element) => element.props.value === "CANCEL" && textOf(element).includes("resolution.cancel(count=2)"))).toBeDefined();
    (button(tree, "resolution.confirm")!.props.onPress as () => void)();
    await flush();
    expect(harness.service.decideLeaveRequest).toHaveBeenCalledWith("b1", "r1", { decision: "APPROVE", resolution: { action: "CANCEL" } }, undefined, ["LEAVE_HAS_STARTED_APPOINTMENTS"]);
    expect(harness.writes).toEqual(expect.arrayContaining([
      { slot: 2, value: ["a1"] },
      { slot: 0, value: "REASSIGN" },
      { slot: 4, value: "resolution.started(count=1)" },
    ]));
  });

  it("links each booking already in service, so the manager can open it (CLIENT-9)", async () => {
    harness.preset = { 0: "CANCEL" };
    harness.service.decideLeaveRequest.mockRejectedValue(new ApiClientError({ message: "x", code: "LEAVE_HAS_STARTED_APPOINTMENTS", status: 409, affectedAppointmentIds: ["a1", "a2"] }));
    const dialog = () => LeaveResolutionDialog({ branchId: "b1", staffId: "s1", requestId: "r1", affected: 2, onClose: vi.fn(), onDecided: vi.fn() });
    (button(dialog(), "resolution.confirm")!.props.onPress as () => void)();
    await flush();
    expect(bookingLinks(rerender(dialog))).toEqual(["/admin/appointments?id=a1", "/admin/appointments?id=a2"]);
  });

  it("no longer offers cancelling once bookings in service were named", () => {
    harness.preset = { 2: ["a1"] };
    const tree = LeaveResolutionDialog({ branchId: "b1", staffId: "s1", requestId: "r1", affected: 2, onClose: vi.fn(), onDecided: vi.fn() });
    expect(find(tree, (element) => element.props.value === "CANCEL")!.props.isDisabled).toBe(true);
  });
});

describe("shift edit and delete (C1, CLIENT-11)", () => {
  it("offers edit and delete on each work shift", () => {
    (button(panel(), "shifts.calendar.viewList")!.props.onPress as () => void)();
    const tree = rerender(panel);
    harness.writes = [];
    (button(tree, "shifts.editShift(date=20/12/2026)")!.props.onPress as () => void)();
    (button(tree, "shifts.deleteShift(date=20/12/2026)")!.props.onPress as () => void)();
    expect(harness.writes).toEqual([
      { slot: 3, value: { shift: SHIFT, mode: "edit" } },
      { slot: 3, value: { shift: SHIFT, mode: "delete" } },
    ]);
  });

  it("saves new hours under the shift's version and names the bookings that would lose their cover", async () => {
    harness.preset = { 3: { shift: SHIFT, mode: "edit" } };
    harness.service.updateStaffShift.mockRejectedValue(new ApiClientError({ message: "x", code: "SHIFT_HAS_APPOINTMENTS", status: 409, affectedAppointmentIds: ["a1", "a2", "a3"] }));
    const dialog = renderChild(panel(), "ShiftEditDialog");
    (button(dialog, "shifts.save")!.props.onPress as () => void)();
    await flush();
    expect(harness.service.updateStaffShift).toHaveBeenCalledWith("b1", "sh1", { startLocalTime: "09:00", endLocalTime: "17:00" }, 3, ["SHIFT_HAS_APPOINTMENTS"]);
    expect(harness.writes).toContainEqual({ slot: 3, value: "shifts.hasAppointments(count=3)" });
  });

  it("links each booking that would lose its cover, so the manager can open it (Q10)", async () => {
    harness.preset = { 3: { shift: SHIFT, mode: "delete" } };
    harness.service.deleteStaffShift.mockRejectedValue(new ApiClientError({ message: "x", code: "SHIFT_HAS_APPOINTMENTS", status: 409, affectedAppointmentIds: ["a1", "a2", "a3"] }));
    const element = find(panel(), (candidate) => typeof candidate.type === "function" && candidate.type.name === "ShiftEditDialog")!;
    const dialog = () => (element.type as (props: unknown) => ReactNode)(element.props);
    harness.nextState = 0;
    (button(dialog(), "shifts.confirmDelete")!.props.onPress as () => void)();
    await flush();
    expect(bookingLinks(rerender(dialog))).toEqual(["/admin/appointments?id=a1", "/admin/appointments?id=a2", "/admin/appointments?id=a3"]);
  });

  it("deletes under the version and reloads the roster when the shift changed elsewhere", async () => {
    harness.preset = { 3: { shift: SHIFT, mode: "delete" } };
    harness.service.deleteStaffShift.mockRejectedValue(new ApiClientError({ message: "x", code: "VERSION_CONFLICT", status: 412 }));
    const dialog = renderChild(panel(), "ShiftEditDialog");
    (button(dialog, "shifts.confirmDelete")!.props.onPress as () => void)();
    await flush();
    expect(harness.service.deleteStaffShift).toHaveBeenCalledWith("b1", "sh1", 3, ["SHIFT_HAS_APPOINTMENTS"]);
    expect(harness.mutateShifts).toHaveBeenCalled();
  });
});

describe("add-shift prefill validation", () => {
  it.each(["2026-12-12", "2026-12-20"])("does not preselect a past or taken date (%s)", (initialDate) => {
    harness.preset = { 0: "shift", 7: initialDate };
    const tree = panel();
    harness.preset = {};
    const dialog = renderChild(tree, "ShiftOrLeaveDialog");
    expect(button(dialog, "shifts.save")!.props.isDisabled).toBe(true);
    expect(button(dialog, "shifts.saveCount(count=1)")).toBeUndefined();
  });
});
