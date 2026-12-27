import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  nextState: 0,
  detail: undefined as Record<string, unknown> | undefined,
  customers: vi.fn(),
  staff: vi.fn(),
}));

// The grants a STAFF login carries (role template): no customer.read.branch, no staff.read.branch.
const TECHNICIAN = new Set(["calendar.read.assigned", "appointment.read.assigned", "appointment.checkin.branch", "appointment.service.start.assigned", "payment.create.assigned"]);
const ROW = { id: "a1", customerId: "c1", branchId: "hiro", staffId: "s1", serviceIds: ["svc"], startsAt: "2026-12-10T01:00:00.000Z", endsAt: "2026-12-10T02:00:00.000Z", status: "BOOKED", total: 0, discount: 0, version: 4 };

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  // Slot 1 is the selected date; every other slot keeps its initial value.
  useState: (initial: unknown) => [harness.nextState++ === 1 ? "2026-12-10" : typeof initial === "function" ? (initial as () => unknown)() : initial, vi.fn()],
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({ useTranslations: () => Object.assign((key: string) => key, { has: () => true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {},
  adminService: {},
  useAdminAppointment: (_branchId: string | null, id: string | null) => ({ data: id === "a1" ? harness.detail : undefined }),
  useAdminCalendar: () => ({ data: { appointments: [ROW], resources: [{ id: "s1", displayName: "Hana Sato" }] }, isLoading: false, error: null, mutate: vi.fn() }),
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminCustomers: (...args: unknown[]) => { harness.customers(...args); return { data: undefined }; },
  useAdminCustomer: () => ({ data: undefined, isLoading: false }),
  useAdminServices: () => ({ data: { items: [] } }),
  useAdminServiceCategories: () => ({ data: { items: [] } }),
  useAdminStaff: (...args: unknown[]) => { harness.staff(...args); return { data: undefined }; },
  useAdminPermission: (...anyOf: string[]) => anyOf.some((permission) => TECHNICIAN.has(permission)),
  useBranch: () => ({ data: { timezone: "Asia/Tokyo" } }),
}));

import { AdminAppointmentsComponent } from "./component";

type Props = Record<string, unknown>;
type Named = { customer: { name: string }; staff: { name: string } };

function find(node: ReactNode, name: string): ReactElement<Props> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, name); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<Props & { children?: ReactNode }>;
    if (typeof element.type === "function" && element.type.name === name) return element;
    return find(element.props.children, name);
  }
}

function render() {
  harness.nextState = 0;
  const tree = AdminAppointmentsComponent({ initialSelectedId: "a1" });
  return {
    actions: find(tree, "AppointmentDetailPanel")?.props.lifecycleActions,
    panel: find(tree, "AppointmentDetailPanel")?.props.appointment as Named,
    rows: find(tree, "AppointmentList")?.props.appointments as ReadonlyArray<Named>,
  };
}

beforeEach(() => {
  harness.detail = undefined;
  harness.customers.mockReset();
  harness.staff.mockReset();
});

describe("a technician's appointments screen (CLIENT-13)", () => {
  it("asks for neither the customer nor the staff list, which refuse a technician", () => {
    render();
    expect(harness.customers).toHaveBeenCalled();
    for (const [branchId] of harness.customers.mock.calls) expect(branchId).toBeNull();
    for (const [, enabled] of harness.staff.mock.calls) expect(enabled).toBe(false);
  });

  it("uses the newer visit for the panel, actions and list", () => {
    harness.detail = { ...ROW, version: 5, status: "CHECKED_IN" };
    const { panel, rows, actions } = render();
    expect(panel).toMatchObject({ version: 5, status: "checked_in" });
    expect(actions).toEqual(["service-start"]);
    expect(rows[0]).toMatchObject({ version: 5, status: "checked_in" });
  });

  it("keeps the newer row and its technician when detail lags", () => {
    harness.detail = { ...ROW, version: 3, status: "CHECKED_IN", staffId: "old", checkoutStaff: { id: "old", displayName: "Old" } };
    expect(render().panel).toMatchObject({ version: 4, staff: { id: "s1", name: "Hana Sato" } });
  });

  it("names the technician from the calendar's resources", () => {
    expect(render().rows[0].staff.name).toBe("Hana Sato");
  });

  it("names the selected visit's customer from its detail read, in the list and the panel", () => {
    harness.detail = { ...ROW, checkoutCustomer: { id: "c1", displayName: "Aoi Tanaka", phone: "09******78", pointBalance: 0, version: 1 }, checkoutStaff: { id: "s1", displayName: "Hana Sato" } };
    const { panel, rows } = render();
    expect(panel.customer.name).toBe("Aoi Tanaka");
    expect(panel.staff.name).toBe("Hana Sato");
    expect(rows[0].customer.name).toBe("Aoi Tanaka");
  });
});
