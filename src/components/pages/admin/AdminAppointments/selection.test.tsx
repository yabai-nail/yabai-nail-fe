// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>>, details: {} as Record<string, Record<string, unknown>>, cancel: vi.fn(), nothing: vi.fn(), empty: { items: [] } }));

vi.mock("next-intl", () => { const t = Object.assign((key: string) => key, { has: () => true }); return { useTranslations: () => t }; });
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {},
  adminService: { cancelAppointment: api.cancel },
  useAdminAppointment: (_branchId: string | null, id: string | null) => ({ data: id ? api.details[id] : undefined, mutate: api.nothing }),
  useAdminCalendar: () => ({ data: { appointments: api.rows }, isLoading: false, error: null, mutate: api.nothing }),
  useAdminBranch: () => ({ branchId: "branch-1" }),
  useAdminCustomers: () => ({ data: api.empty }),
  useAdminCustomer: () => ({ data: undefined, isLoading: false }),
  useAdminServices: () => ({ data: api.empty }),
  useAdminServiceCategories: () => ({ data: api.empty }),
  useAdminStaff: () => ({ data: api.empty }),
  useAdminPermission: () => true,
  useBranch: () => ({ data: undefined }),
}));
vi.mock("./AppointmentToolbar", () => ({ AppointmentToolbar: () => null }));
vi.mock("./AppointmentCalendar", () => ({ AppointmentCalendar: () => null }));
vi.mock("./AppointmentList", () => ({
  AppointmentList: ({ appointments, onSelect }: { appointments: ReadonlyArray<{ id: string }>; onSelect: (id: string) => void }) => (
    <ul>{appointments.map((row) => <li key={row.id}><button onClick={() => onSelect(row.id)}>{`open ${row.id}`}</button></li>)}</ul>
  ),
}));
vi.mock("./AppointmentDetailPanel", () => ({
  AppointmentDetailPanel: ({ appointment, onCancel }: { appointment: { id: string }; onCancel?: () => void }) => <button onClick={onCancel}>{`cancel ${appointment.id}`}</button>,
}));
vi.mock("./CancelAppointmentDialog", () => ({
  CancelAppointmentDialog: ({ appointment, onConfirm }: { appointment: { id: string }; onConfirm: () => void }) => <button onClick={onConfirm}>{`confirm ${appointment.id}`}</button>,
}));

import { AdminAppointmentsComponent } from "./component";

const startsAt = () => new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000).toISOString();
const row = (id: string, version = 1) => ({ id, customerId: `c-${id}`, branchId: "branch-1", staffId: "s1", serviceIds: ["svc"], startsAt: startsAt(), endsAt: startsAt(), status: "CONFIRMED", total: 0, discount: 0, version });

beforeEach(() => {
  vi.clearAllMocks();
  api.cancel.mockResolvedValue({});
  api.rows = [row("a1"), row("a2", 5)];
  api.details = { a1: row("a1"), a2: row("a2", 5) };
});
afterEach(cleanup);

describe("the appointment being acted on follows the click, never the calendar", () => {
  it("offers no action until a visit is clicked", () => {
    render(<AdminAppointmentsComponent />);
    expect(screen.queryByText(/^cancel /)).toBeNull();
  });

  it("cancels the visit the dialog was opened for even after it has left the calendar", async () => {
    const view = render(<AdminAppointmentsComponent />);
    fireEvent.click(screen.getByText("open a2"));
    fireEvent.click(screen.getByText("cancel a2"));
    api.rows = [row("a1")];
    await act(async () => { view.rerender(<AdminAppointmentsComponent />); });
    await act(async () => { fireEvent.click(screen.getByText("confirm a2")); });
    expect(api.cancel).toHaveBeenCalledWith("branch-1", "a2", { reasonCode: "ADMIN_CALENDAR_CANCEL" }, 5);
  });
});
