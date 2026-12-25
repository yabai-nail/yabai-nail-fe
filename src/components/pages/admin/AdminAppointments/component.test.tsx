import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  states: [] as unknown[],
  nextState: 0,
  row: null as Record<string, unknown> | null,
  reload: vi.fn(),
  reloadDetail: vi.fn(),
  complete: vi.fn(),
  checkIn: vi.fn(),
  noShow: vi.fn(),
  cancel: vi.fn(),
  assign: vi.fn(),
  reschedule: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.states ? harness.states[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [value, vi.fn()];
  },
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({ useTranslations: () => Object.assign((key: string) => key, { has: () => true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    readonly status?: number;
    constructor(input: { message: string; code?: string; status?: number }) { super(input.message); this.code = input.code; this.status = input.status; }
  },
  adminService: {
    checkInAppointment: harness.checkIn,
    completeAppointmentService: harness.complete,
    markAppointmentNoShow: harness.noShow,
    cancelAppointment: harness.cancel,
    assignAppointment: harness.assign,
    rescheduleAppointment: harness.reschedule,
  },
  useAdminAppointment: () => ({ data: undefined, mutate: harness.reloadDetail }),
  useAdminCalendar: () => ({ data: { appointments: harness.row ? [harness.row] : [] }, isLoading: false, error: null, mutate: harness.reload }),
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminCustomers: () => ({ data: { items: [] } }),
  useAdminCustomer: () => ({ data: undefined, isLoading: false }),
  useAdminServices: () => ({ data: { items: [] } }),
  useAdminServiceCategories: () => ({ data: { items: [] } }),
  useAdminStaff: () => ({ data: { items: [] } }),
  useAdminPermission: () => true,
  useBranch: () => ({ data: { timezone: "Asia/Tokyo", opensAt: "10:00", closesAt: "18:00" } }),
}));

import { ApiClientError } from "@/service";
import { AdminAppointmentsComponent } from "./component";

type Props = Record<string, unknown>;

function find(node: ReactNode, name: string): ReactElement<Props> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, name); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<Props & { children?: ReactNode }>;
    if (typeof element.type === "function" && element.type.name === name) return element;
    return find(element.props.children, name);
  }
}

// useState order in the screen: 1 selectedDate, 7 isCancelOpen, 10 isAssignOpen, 6 formMode.
const SLOT = { date: 1, formMode: 6, cancelOpen: 7, assignOpen: 10 } as const;
// 10:00 at the salon (Asia/Tokyo) on 2026-12-10.
const STARTS_AT = "2026-12-10T01:00:00.000Z";

function render(serverStatus: string, states: Record<number, unknown> = {}) {
  harness.row = { id: "a1", customerId: "c1", branchId: "hiro", staffId: "s1", serviceIds: ["svc"], startsAt: STARTS_AT, endsAt: "2026-12-10T02:00:00.000Z", status: serverStatus, total: 0, discount: 0, version: 4 };
  harness.nextState = 0;
  harness.states = [];
  harness.states[SLOT.date] = "2026-12-10";
  for (const [slot, value] of Object.entries(states)) harness.states[Number(slot)] = value;
  return AdminAppointmentsComponent({ initialSelectedId: "a1" });
}

const panel = (serverStatus: string) => find(render(serverStatus), "AppointmentDetailPanel")!.props;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => vi.clearAllMocks());

describe("E3-WEB-1: refresh the selected technician after a successful change", () => {
  it("reassigns and refreshes the detail names before the calendar", async () => {
    harness.assign.mockResolvedValueOnce({ staffId: "s2" });
    const confirm = find(render("CONFIRMED", { [SLOT.assignOpen]: true }), "AssignStaffModal")!.props.onConfirm as (staffId: string, note: string) => Promise<void>;
    await confirm("s2", "");
    expect(harness.assign).toHaveBeenCalledWith("hiro", "a1", { staffId: "s2" }, 4);
    expect(harness.reloadDetail).toHaveBeenCalled();
    expect(harness.reloadDetail.mock.invocationCallOrder[0]).toBeLessThan(harness.reload.mock.invocationCallOrder[0]);
  });

  it("refreshes the detail names when editing the visit changes its technician", async () => {
    harness.reschedule.mockResolvedValueOnce({ staffId: "s2" });
    const submit = find(render("CONFIRMED", { [SLOT.formMode]: "edit" }), "AppointmentFormModal")!.props.onSubmit as (draft: unknown) => Promise<void>;
    await submit({ date: "2026-12-10", startTime: "11:00", endTime: "12:00", staff: { id: "s2" } });
    expect(harness.reschedule).toHaveBeenCalledWith("hiro", "a1", { startsAt: "2026-12-10T11:00:00+09:00", staffId: "s2" }, 4);
    expect(harness.reloadDetail).toHaveBeenCalled();
    expect(harness.reloadDetail.mock.invocationCallOrder[0]).toBeLessThan(harness.reload.mock.invocationCallOrder[0]);
  });
});

describe("detail actions follow what the API allows (CLIENT-29)", () => {
  afterEach(() => vi.useRealTimers());
  const at = (iso: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };

  it("offers no-show on a confirmed booking only from 20 minutes after its start", () => {
    at("2026-12-10T01:19:00.000Z");
    expect(panel("CONFIRMED").lifecycleActions).toEqual(["check-in"]);
    at("2026-12-10T01:20:00.000Z");
    expect(panel("CONFIRMED").lifecycleActions).toEqual(["check-in", "no-show"]);
  });

  it("offers cancel but neither no-show nor edit once the customer has checked in", () => {
    at("2026-12-10T02:00:00.000Z");
    const props = panel("CHECKED_IN");
    expect(props.lifecycleActions).toEqual(["service-start"]);
    expect(props.onCancel).toBeTypeOf("function");
    expect(props.onEdit).toBeUndefined();
  });

  it.each(["IN_SERVICE", "AWAITING_PAYMENT", "COMPLETED", "NO_SHOW", "EXPIRED", "CANCELLED_BY_SALON"])("offers neither cancel nor edit for %s", (status) => {
    const props = panel(status);
    expect(props.onCancel).toBeUndefined();
    expect(props.onEdit).toBeUndefined();
  });

  it.each(["PENDING_CONFIRMATION", "CONFIRMED"])("offers cancel and edit for %s", (status) => {
    const props = panel(status);
    expect(props.onCancel).toBeTypeOf("function");
    expect(props.onEdit).toBeTypeOf("function");
  });

  it("shows an expired hold as expired, not pending (CLIENT-28)", () => {
    expect((panel("EXPIRED").appointment as { status: string }).status).toBe("expired");
  });
});

describe("a write refused because the appointment changed elsewhere reloads it (CLIENT-32)", () => {
  const changed = (status: number) => new ApiClientError({ message: "Du lieu da thay doi.", code: status === 412 ? "PRECONDITION_FAILED" : "VERSION_CONFLICT", status });
  const refused = new ApiClientError({ message: "x", code: "VALIDATION_FAILED", status: 422 });

  it.each([409, 412])("lifecycle step: reloads after a %s", async (status) => {
    harness.checkIn.mockRejectedValueOnce(changed(status));
    (panel("CONFIRMED").onLifecycle as (action: string) => Promise<void>)("check-in");
    await settle();
    expect(harness.checkIn).toHaveBeenCalledWith("hiro", "a1", 4);
    expect(harness.reload).toHaveBeenCalled();
  });

  it("lifecycle step: keeps the list for a refusal that says nothing about the row", async () => {
    harness.checkIn.mockRejectedValueOnce(refused);
    (panel("CONFIRMED").onLifecycle as (action: string) => Promise<void>)("check-in");
    await settle();
    expect(harness.reload).not.toHaveBeenCalled();
  });

  it.each([409, 412])("cancel: reloads after a %s", async (status) => {
    harness.cancel.mockRejectedValueOnce(changed(status));
    (find(render("CONFIRMED", { [SLOT.cancelOpen]: true }), "CancelAppointmentDialog")!.props.onConfirm as () => Promise<void>)();
    await settle();
    expect(harness.reload).toHaveBeenCalled();
  });

  it.each([409, 412])("assign: reloads after a %s", async (status) => {
    harness.assign.mockRejectedValueOnce(changed(status));
    (find(render("CONFIRMED", { [SLOT.assignOpen]: true }), "AssignStaffModal")!.props.onConfirm as (staffId: string, note: string) => Promise<void>)("s2", "");
    await settle();
    expect(harness.reload).toHaveBeenCalled();
  });

  it("reschedule: reloads after a 409 and still reports the refusal to the form", async () => {
    harness.reschedule.mockRejectedValueOnce(changed(409));
    const submit = find(render("CONFIRMED", { [SLOT.formMode]: "edit" }), "AppointmentFormModal")!.props.onSubmit as (draft: unknown) => Promise<void>;
    await expect(submit({ date: "2026-12-10", startTime: "11:00", endTime: "12:00", staff: { id: "s1" } })).rejects.toMatchObject({ status: 409 });
    expect(harness.reload).toHaveBeenCalled();
  });
});

it("E3-CO-5: completing service refreshes the checkout detail before the calendar offers payment", async () => {
  harness.complete.mockResolvedValueOnce({ status: "AWAITING_PAYMENT" });
  (panel("IN_SERVICE").onLifecycle as (action: string) => Promise<void>)("service-complete");
  await settle();
  expect(harness.complete).toHaveBeenCalledWith("hiro", "a1", {}, 4);
  expect(harness.reloadDetail).toHaveBeenCalled();
  expect(harness.reloadDetail.mock.invocationCallOrder[0]).toBeLessThan(harness.reload.mock.invocationCallOrder[0]);
});

it("passes the active branch hours into the booking modal", () => {
  const form = find(render("CONFIRMED", { [SLOT.formMode]: "create" }), "AppointmentFormModal")!;
  expect(form.props.openingHours).toMatchObject({ opensAt: "10:00", closesAt: "18:00" });
});