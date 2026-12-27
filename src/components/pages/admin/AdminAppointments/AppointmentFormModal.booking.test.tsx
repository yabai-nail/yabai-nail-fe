// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { AppointmentFormModal } from "./AppointmentFormModal";
import type { AppointmentFormOptions } from "./AppointmentFormModal";
import type { AvailabilityResponse } from "@/service/booking/types";

const mocks = vi.hoisted(() => ({ addons: vi.fn(), availability: vi.fn(), quote: vi.fn(), confirmPhone: vi.fn(), locale: "en" }));
vi.mock("@/service/booking/service", () => ({ bookingService: mocks }));
vi.mock("next-intl", () => ({
  useLocale: () => mocks.locale,
  useTranslations: () => (key: string, values?: Record<string, string | number>) => values ? `${key} ${Object.values(values).join(" ")}` : key,
}));
vi.mock("@heroui/react", async (importOriginal) => {
  const Box = ({ children, className }: { children?: ReactNode; className?: string }) => <div className={className}>{children}</div>;
  return {
    ...await importOriginal<typeof import("@heroui/react")>(),
    Button: ({ children, onPress, isDisabled, type }: { children: ReactNode; onPress?: () => void; isDisabled?: boolean; type?: "submit" | "button" }) => <button type={type ?? "button"} disabled={isDisabled} onClick={onPress}>{children}</button>,
    Modal: Object.assign(Box, { Backdrop: Box, Container: Box, Dialog: Box, CloseTrigger: () => null, Header: Box, Heading: Box, Body: Box, Footer: Box }),
    Avatar: Object.assign(Box, { Image: () => null, Fallback: Box }),
  };
});
vi.mock("@/components/blocks/admin/AdminDateField", () => ({ AdminDateField: ({ value, onChange, ariaLabel }: { value: string; onChange: (value: string) => void; ariaLabel: string }) => <input aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} /> }));
vi.mock("@/components/blocks/admin/AdminTimeField", () => ({ AdminTimeField: ({ value, onChange, ariaLabel }: { value: string; onChange: (value: string) => void; ariaLabel: string }) => <input aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} /> }));
vi.mock("@/components/blocks/admin/AdminSelectField", () => ({ AdminSelectField: ({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) => <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> }));
const addonData = { groups: [{ code: "EXTRAS", nameVi: "Extras", selectionMode: "SINGLE", required: false, minSelections: 0, maxSelections: 1, items: [{ ruleId: "rule", addonServiceId: "addon", sortOrder: 0, addon: { id: "addon", name: "Extra polish", price: 700, durationMinutes: 30, active: true }, branches: [] }] }] };
vi.mock("@/service", () => ({
  adminService: { confirmCustomerPhone: mocks.confirmPhone },
  useAdminCustomerLookup: () => ({}),
  useAdminServiceAddons: mocks.addons,
}));

const customer = { id: "customer", name: "Customer One", initials: "CO", phone: "0900000000", birthday: "", segment: "regular" as const, preference: "", visits: 0, totalSpend: 0 };
const options: AppointmentFormOptions = {
  customers: [customer],
  services: [{ id: "base", name: "Manicure", durationMinutes: 50, unitPrice: 5500, categoryId: "hands", categoryName: "Hands" }, { id: "second", name: "Pedicure", durationMinutes: 60, unitPrice: 6000, categoryId: "feet", categoryName: "Feet" }],
  staff: [{ id: "a", name: "Alex", initials: "A", serviceIds: ["base", "second"] }, { id: "b", name: "Blair", initials: "B", serviceIds: ["base", "second", "addon"], avatarUrl: "https://example.invalid/avatar.png" }],
};
const freeSlot = { startAt: "2026-12-13T00:00:00Z", endAt: "2026-12-13T00:50:00Z", available: true, staffOptions: [{ staffId: "b", displayName: "Blair" }, { staffId: "a", displayName: "Alex" }] };
const availability: AvailabilityResponse = { branchId: "branch", branchTimeZone: "Asia/Tokyo", staffMode: "ANY", serviceIds: ["base"], durationMinutes: 50, generatedAt: "2026-12-12T00:00:00Z", slots: [freeSlot, { ...freeSlot, startAt: "2026-12-13T00:15:00Z", endAt: "2026-12-13T01:05:00Z", available: false, staffOptions: [] }] };
function mount(overrides: Partial<Parameters<typeof AppointmentFormModal>[0]> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const props = { appointment: null, appointments: [], defaultDate: "2026-12-13", timeZone: "Asia/Tokyo", branchId: "branch", options, onClose: vi.fn(), onSubmit, ...overrides };
  const form = () => <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}><AppointmentFormModal {...props} /></SWRConfig>;
  const view = render(form());
  return { ...view, refresh: () => view.rerender(form()), onSubmit: props.onSubmit };
}
const createButton = () => screen.getByRole("button", { name: "form.create" }) as HTMLButtonElement;
const summary = () => screen.getByRole("complementary", { name: "booking.summary" });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T00:00:00Z"));
  mocks.locale = "en";
  mocks.addons.mockReset().mockReturnValue({ data: addonData });
  mocks.availability.mockReset().mockResolvedValue(availability);
  mocks.quote.mockReset().mockResolvedValue({ total: 4900, subtotal: 4900, currency: "JPY", lineItems: [{ id: "base", name: "Manicure", amount: 4900, originalAmount: 5500, durationMinutes: 50, sale: null }] });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("create appointment booking flow", () => {
  it("requires review of refreshed staff and time before saving", async () => {
    const appointment = { id: "visit", version: 1, date: "2026-12-13", startTime: "09:00", endTime: "09:50", customer, service: options.services[0], staff: options.staff[0], status: "confirmed" as const, note: "" };
    const props = { appointments: [], defaultDate: appointment.date, branchId: "branch", options, onClose: vi.fn(), onSubmit: vi.fn() };
    const view = render(<AppointmentFormModal {...props} appointment={appointment} />);
    fireEvent.change(screen.getByLabelText("form.startTime"), { target: { value: "10:00" } });
    const updated = { ...appointment, version: 2, date: "2026-12-14", startTime: "11:00", endTime: "11:50", staff: options.staff[1] };
    view.rerender(<AppointmentFormModal {...props} appointment={updated} />);
    expect(screen.getByLabelText("form.staff")).toHaveProperty("value", "b");
    expect(screen.getByLabelText("form.date")).toHaveProperty("value", updated.date);
    expect(screen.getByLabelText("form.startTime")).toHaveProperty("value", updated.startTime);
    const save = screen.getByRole("button", { name: "form.save" });
    expect(save).toHaveProperty("disabled", true);
    fireEvent.submit(save.closest("form")!);
    expect(props.onSubmit).not.toHaveBeenCalled();
    const review = screen.getByRole("checkbox", { name: /form.changedElsewhere/ });
    fireEvent.click(review);
    expect(screen.getByRole("checkbox", { name: /form.changedElsewhere/ })).toHaveProperty("checked", true);
    fireEvent.click(save);
    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ staff: updated.staff, startTime: updated.startTime })));
  });

  it("keeps the customer a message opened the form for", async () => {
    mount({ initialCustomerId: customer.id });
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    expect(screen.getByRole("radio", { name: /Customer One/ }).getAttribute("aria-checked")).toBe("true");
    expect(createButton().disabled).toBe(false);
  });

  it("requires a customer click for a walk-in", async () => {
    mount();
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    expect(createButton().disabled).toBe(true);
    const choice = screen.getByRole("radio", { name: /Customer One/ });
    expect(choice.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(choice);
    expect(createButton().disabled).toBe(false);
  });

  it("leaves no hidden customer after a failed search", async () => {
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    expect(createButton().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("form.customerSearch"), { target: { value: "missing" } });
    expect(screen.getByText("form.customerEmpty")).toBeDefined();
    expect(screen.getByRole("status").textContent).toContain("validation.customer");
    expect(createButton().disabled).toBe(true);
    expect(summary().textContent).not.toContain(customer.name);
    expect(within(summary()).getByText("validation.customer")).toBeDefined();
    fireEvent.submit(createButton().closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("form.customerSearch"), { target: { value: "" } });
    expect(createButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    expect(createButton().disabled).toBe(false);
  });

  it("retries failed add-ons without losing the booking draft", async () => {
    const mutate = vi.fn();
    mocks.addons.mockReturnValue({ error: new Error("Offline"), mutate });
    const view = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.change(screen.getByLabelText("form.note"), { target: { value: "Walk-in" } });
    expect(screen.getByRole("alert").textContent).toContain("addons.loadFailed");
    expect(screen.queryByText("booking.loadingSlots")).toBeNull();
    expect(mocks.availability).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "booking.retry" }));
    expect(mutate).toHaveBeenCalledOnce();
    mocks.addons.mockReturnValue({ data: addonData });
    view.refresh();
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    fireEvent.click(createButton());
    await waitFor(() => expect(view.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ customer, note: "Walk-in" })));
  });

  it("renders service cards with category, duration and price, and only lets FREE times be selected", async () => {
    mount();
    expect(screen.queryByRole("combobox", { name: "form.service" })).toBeNull();
    expect(screen.getByRole("option", { name: /Manicure/ })?.textContent).toContain("5.500");
    expect(screen.getByRole("option", { name: /Manicure/ })?.textContent).toContain("50");
    expect(screen.getByRole("button", { name: "Hands" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "booking.anyStaff" }).getAttribute("aria-checked")).toBe("true");
    expect((await screen.findByRole("radio", { name: "09:00" }) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByRole("radio", { name: /09:15/ }) as HTMLInputElement).disabled).toBe(true);
    expect(createButton().disabled).toBe(true);
    expect(mocks.availability).toHaveBeenLastCalledWith(expect.objectContaining({ branchId: "branch", serviceIds: "base", date: "2026-12-13", includeFull: "true", staffId: undefined }), expect.objectContaining({ authScope: "admin" }));
  });

  it("submits the server-ranked first technician in ANY mode and shows the assignment and quote", async () => {
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    expect(within(summary()).getByText(/booking.assignedStaff Blair/)).toBeDefined();
    await waitFor(() => expect(summary().textContent).toContain("4.900"));
    fireEvent.click(createButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ staff: expect.objectContaining({ id: "b" }), startTime: "09:00", endTime: "09:50", addonIds: [] })));
  });

  it("asks to confirm a self-entered phone once before the booking can be made", async () => {
    const onCustomerConfirmed = vi.fn();
    mocks.confirmPhone.mockReset().mockRejectedValueOnce(new Error("mismatch")).mockResolvedValue({ id: "customer", phoneVerified: true });
    mount({ options: { ...options, customers: [{ ...customer, phoneVerified: false }] }, onCustomerConfirmed });
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    expect(within(screen.getByRole("radio", { name: /Customer One/ })).getByText("phoneUnverified")).toBeDefined();
    expect(createButton().disabled).toBe(true);
    const confirm = screen.getByRole("button", { name: "phoneConfirm.submit" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("phoneConfirm.label"), { target: { value: "0911111111" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("phoneConfirm.label"), { target: { value: "0900000000" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(createButton().disabled).toBe(false));
    expect(mocks.confirmPhone).toHaveBeenLastCalledWith("branch", "customer", "0900000000");
    expect(onCustomerConfirmed).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText("phoneConfirm.label")).toBeNull();
  });

  it("supports keyboard technician selection and submits that technician instead of the ANY ranking", async () => {
    const user = userEvent.setup();
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    await screen.findByRole("radio", { name: "09:00" });
    screen.getByRole("radio", { name: "booking.anyStaff" }).focus();
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0]).toMatchObject({ staffId: "a" }));
    await user.click(await screen.findByRole("radio", { name: "09:00" }));
    await user.click(createButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ staff: expect.objectContaining({ id: "a" }) })));
  });
  it.each(["service", "staff", "date", "addon"])("reloads availability and clears a stale time after changing %s", async (change) => {
    mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    mocks.availability.mockResolvedValue({ ...availability, slots: [] });
    if (change === "service") fireEvent.click(screen.getByRole("option", { name: /Pedicure/ }));
    if (change === "staff") fireEvent.click(screen.getByRole("radio", { name: "Alex" }));
    if (change === "date") fireEvent.click(screen.getByRole("button", { name: /Monday, December 14, 2026/ }));
    if (change === "addon") fireEvent.click(screen.getByRole("button", { name: /Extra polish/ }));
    await screen.findByText("booking.emptySlots");
    expect(createButton().disabled).toBe(true);
    const query = mocks.availability.mock.calls.at(-1)?.[0];
    expect(query).toMatchObject(change === "service" ? { serviceIds: "second" } : change === "staff" ? { staffId: "a" } : change === "date" ? { date: "2026-12-14" } : { serviceIds: "base,addon" });
    if (change === "addon") expect(screen.queryByRole("radio", { name: "Alex" })).toBeNull();
  });

  it("requires a named technician for other time and keeps the manual start and note", async () => {
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "booking.otherTime" }));
    expect(createButton().disabled).toBe(true);
    expect(screen.getByText("booking.otherTimeStaffRequired")).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Alex" }));
    fireEvent.change(screen.getByLabelText("form.startTime"), { target: { value: "08:15" } });
    fireEvent.change(screen.getByLabelText("form.note"), { target: { value: "Walk-in" } });
    await waitFor(() => expect(createButton().disabled).toBe(false));
    fireEvent.click(createButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ staff: expect.objectContaining({ id: "a" }), startTime: "08:15", endTime: "09:05", note: "Walk-in" })));
  });

  it("shows the existing conflict message when the server refuses a manual time", async () => {
    mount({ onSubmit: vi.fn().mockRejectedValue(Object.assign(new Error("Conflict"), { code: "SLOT_NO_LONGER_AVAILABLE", status: 409 })) });
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "booking.otherTime" }));
    fireEvent.click(screen.getByRole("radio", { name: "Blair" }));
    await waitFor(() => expect(createButton().disabled).toBe(false));
    fireEvent.click(createButton());
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "SLOT_NO_LONGER_AVAILABLE");
  });

  it("falls back to displayed base + add-on prices and shows their names and duration", async () => {
    mocks.quote.mockRejectedValue(new Error("Not deployed"));
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(screen.getByRole("button", { name: /Extra polish/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    await waitFor(() => expect(summary().textContent).toContain("6.200"));
    expect(within(summary()).getByText("booking.estimated")).toBeDefined();
    expect(within(summary()).getByText("Extra polish")).toBeDefined();
    fireEvent.click(createButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ addonIds: ["addon"], endTime: "10:20" })));
  });

  it("shows loading and retries a failed availability request", async () => {
    let rejectRequest!: (error: Error) => void;
    mocks.availability.mockImplementationOnce(() => new Promise((_, reject) => { rejectRequest = reject; }));
    mount();
    expect(screen.getByText("booking.loadingSlots")).toBeDefined();
    rejectRequest(new Error("Offline"));
    await screen.findByText("booking.slotsFailed");
    fireEvent.click(screen.getByRole("button", { name: "booking.retry" }));
    expect(await screen.findByRole("radio", { name: "09:00" })).toBeDefined();
  });

  it("does not reuse a previous quote while a changed cart is loading", async () => {
    mount();
    await waitFor(() => expect(summary().textContent).toContain("4.900"));
    mocks.quote.mockImplementation(() => new Promise(() => {}));
    fireEvent.click(screen.getByRole("option", { name: /Pedicure/ }));
    await waitFor(() => expect(mocks.quote.mock.calls.at(-1)?.[0]).toEqual({ branchId: "branch", serviceIds: ["second"] }));
    expect(summary().textContent).not.toContain("4.900");
    expect(summary().textContent).toContain("6.000");
    expect(within(summary()).getByText("booking.estimated")).toBeDefined();
  });

  it("leaves edit mode on its existing controls and never loads quotes or availability", async () => {
    const appointment = { id: "existing", date: "2026-12-13", startTime: "09:00", endTime: "10:20", customer, service: { ...options.services[0], durationMinutes: 80 }, staff: options.staff[0], status: "confirmed" as const, note: "Original" };
    const { onSubmit } = mount({ appointment });
    expect(screen.queryByRole("radio", { name: "booking.anyStaff" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "form.staff" })).toBeDefined();
    expect(screen.getByText("10:20")).toBeDefined();
    expect(screen.queryByLabelText("form.note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "form.save" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ endTime: "10:20", note: "Original" })));
    expect(mocks.availability).not.toHaveBeenCalled();
    expect(mocks.quote).not.toHaveBeenCalled();
  });
});
describe("booking revision 2", () => {
  it("shows an inline Monday-first calendar with salon-local bounds and quick dates", async () => {
    mount();
    const calendar = screen.getByRole("application", { name: /form.date/ });
    expect(within(calendar).getAllByRole("columnheader", { hidden: true })[0].textContent).toMatch(/M/);
    expect(within(calendar).getByRole("button", { name: /Friday, December 11, 2026/ }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "booking.today" }));
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0].date).toBe("2026-12-12"));
    fireEvent.click(screen.getByRole("button", { name: "booking.tomorrow" }));
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0].date).toBe("2026-12-13"));
    fireEvent.click(within(calendar).getAllByRole("button", { name: /Next/ })[0]);
    fireEvent.click(within(calendar).getAllByRole("button", { name: /Next/ })[0]);
    expect(within(calendar).getByRole("button", { name: /Wednesday, February 10, 2027/ }).getAttribute("aria-disabled")).not.toBe("true");
    expect(within(calendar).getByRole("button", { name: /Thursday, February 11, 2027/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("clamps an out-of-window initial day and orders customer, service, time, staff", async () => {
    mount({ defaultDate: "2026-10-01" });
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0].date).toBe("2026-12-12"));
    expect(screen.getAllByRole("heading", { level: 2 }).filter((heading) => /^\dform\.|^\dbooking\./.test(heading.textContent ?? "")).slice(0, 4).map((heading) => heading.textContent)).toEqual([
      "1form.customer", "2form.service", "3booking.dateAndTime", "4form.staff",
    ]);
  });

  it("groups slots by branch-local morning, afternoon and evening and strikes full slots", async () => {
    mocks.availability.mockResolvedValue({ ...availability, slots: [freeSlot,
      ...["02:59", "03:00", "08:59", "09:00"].map((time) => ({ ...freeSlot, startAt: `2026-12-13T${time}:00Z` })),
      { ...freeSlot, startAt: "2026-12-13T09:15:00Z", available: false, staffOptions: [] },
    ] });
    mount();
    const morning = await screen.findByRole("group", { name: "booking.morning" });
    expect(within(morning).getByRole("radio", { name: "11:59" })).toBeDefined();
    const afternoon = screen.getByRole("group", { name: "booking.afternoon" });
    expect(within(afternoon).getByRole("radio", { name: "12:00" })).toBeDefined();
    expect(within(afternoon).getByRole("radio", { name: "17:59" })).toBeDefined();
    const evening = screen.getByRole("group", { name: "booking.evening" });
    expect(within(evening).getByRole("radio", { name: "18:00" })).toBeDefined();
    const full = within(evening).getByRole("radio", { name: /18:15/ }) as HTMLInputElement;
    expect(full.disabled).toBe(true);
    expect(within(full.closest("label")!).getByText("18:15").className).toContain("line-through");
  });

  it("hides empty time groups", async () => {
    mount();
    await screen.findByRole("group", { name: "booking.morning" });
    expect(screen.queryByRole("group", { name: "booking.afternoon" })).toBeNull();
    expect(screen.queryByRole("group", { name: "booking.evening" })).toBeNull();
  });

  it("disables busy staff after picking a slot and distinguishes staff without any free slots today", async () => {
    mocks.availability.mockResolvedValue({ ...availability, slots: [
      { ...freeSlot, staffOptions: [freeSlot.staffOptions[0]] },
      { ...freeSlot, startAt: "2026-12-13T01:00:00Z", staffOptions: [freeSlot.staffOptions[1]] },
    ] });
    mount({ options: { ...options, staff: [...options.staff, { ...options.staff[0], id: "c", name: "Casey" }] } });
    await screen.findByRole("radio", { name: "09:00" });
    expect((screen.getByRole("radio", { name: "Alex" }) as HTMLInputElement).disabled).toBe(false);
    const casey = screen.getByRole("radio", { name: "Casey" }) as HTMLInputElement;
    expect(casey.disabled).toBe(true);
    expect(casey.closest("label")?.textContent).toContain("booking.noStaffSlots");
    fireEvent.click(screen.getByRole("radio", { name: "09:00" }));
    const alex = screen.getByRole("radio", { name: "Alex" }) as HTMLInputElement;
    expect(alex.disabled).toBe(true);
    expect(alex.closest("label")?.textContent).toContain("booking.staffBusy");
    expect((screen.getByRole("radio", { name: "Blair" }) as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "10:00" }));
    expect(alex.disabled).toBe(false);
    expect((screen.getByRole("radio", { name: "Blair" }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "booking.otherTime" }));
    expect(casey.disabled).toBe(false);
  });

  it("keeps a still-free time when narrowing to a technician, using any-staff data for the other tiles", async () => {
    mocks.availability.mockImplementation((query) => Promise.resolve({ ...availability, slots: [
      { ...freeSlot, staffOptions: query.staffId ? [freeSlot.staffOptions[1]] : freeSlot.staffOptions },
    ] }));
    const { onSubmit } = mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    fireEvent.click(screen.getByRole("radio", { name: "Alex" }));
    await waitFor(() => expect(createButton().disabled).toBe(false));
    expect((screen.getByRole("radio", { name: "09:00" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: "Blair" }) as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(createButton());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ staff: expect.objectContaining({ id: "a" }) })));
  });

  it("shows accent-insensitive staff search only at eight eligible staff and preserves their order", async () => {
    const staff = Array.from({ length: 8 }, (_, index) => ({ ...options.staff[0], id: `staff-${index}`, name: index === 2 ? "Đặng Ánh" : `Staff ${index}` }));
    mount({ options: { ...options, staff } });
    const search = screen.getByRole("searchbox", { name: "booking.searchStaff" });
    expect(screen.getAllByRole("radio").filter((radio) => radio.getAttribute("name") === "booking-staff").map((radio) => radio.getAttribute("aria-label"))).toEqual(["booking.anyStaff", ...staff.map((member) => member.name)]);
    fireEvent.change(search, { target: { value: "dang anh" } });
    expect(screen.getByRole("radio", { name: "Đặng Ánh" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: "Staff 1" })).toBeNull();
    expect(screen.getByRole("radio", { name: "booking.anyStaff" })).toBeDefined();
    fireEvent.change(search, { target: { value: "missing" } });
    expect(screen.getByText("booking.noStaffResults")).toBeDefined();
  });

  it("does not show a staff search for fewer than eight eligible staff", () => {
    mount();
    expect(screen.queryByRole("searchbox", { name: "booking.searchStaff" })).toBeNull();
  });

  it("filters services by accent-insensitive name and category, keeps the selection, and supports keyboard selection", async () => {
    const user = userEvent.setup();
    mount({ options: { ...options, services: [
      { ...options.services[0], name: "Sơn gel" }, { ...options.services[1], name: "Sơn chân" },
    ] } });
    const search = screen.getByRole("searchbox", { name: "booking.searchServices" });
    await user.type(search, "son");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Feet" }));
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(summary().textContent).toContain("Sơn gel");
    search.focus();
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(summary().textContent).toContain("Sơn chân"));
    fireEvent.change(search, { target: { value: "missing" } });
    expect(screen.getByText("booking.noServiceResults")).toBeDefined();
    fireEvent.change(search, { target: { value: "gel" } });
    expect(screen.getByText("booking.noServiceResults")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "booking.allCategories" }));
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /Sơn gel/ })).toBeDefined();
  });
});
describe("calendar locale and refreshed selection", () => {
  it.each(["vi", "ja"])("uses the %s locale for the inline calendar", (locale) => {
    mocks.locale = locale;
    mount();
    const calendar = screen.getByRole("application", { name: /form.date/ });
    const expected = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(2026, 11, 13));
    expect(calendar.textContent).toContain(expected);
  });

  it("uses the branch day for Today when the browser and salon have different dates", async () => {
    vi.setSystemTime(new Date("2026-12-12T16:00:00Z"));
    mount({ defaultDate: "2026-12-14" });
    fireEvent.click(screen.getByRole("button", { name: "booking.today" }));
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0].date).toBe("2026-12-13"));
  });

  it("clamps an initial date beyond the booking window", async () => {
    mount({ defaultDate: "2027-04-01" });
    await waitFor(() => expect(mocks.availability.mock.calls.at(-1)?.[0].date).toBe("2027-02-10"));
  });

  it("does not revive an invalidated time when returning to cached ANY availability", async () => {
    mocks.availability.mockImplementation((query) => Promise.resolve(query.staffId ? { ...availability, slots: [] } : availability));
    mount();
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(await screen.findByRole("radio", { name: "09:00" }));
    fireEvent.click(screen.getByRole("radio", { name: "Alex" }));
    await screen.findByText("booking.emptySlots");
    expect(createButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "booking.anyStaff" }));
    const time = await screen.findByRole("radio", { name: "09:00" }) as HTMLInputElement;
    expect(time.checked).toBe(false);
    expect(createButton().disabled).toBe(true);
  });
});

describe("branch opening hours in the booking modal", () => {
  it.each([
    [{ opensAt: "10:15", closesAt: "18:45" }, "booking.openingHours 10:15 18:45"],
    [undefined, "booking.openingHours 09:00 23:00"],
  ])("shows the current branch hours beside Other time", (openingHours, hint) => {
    mount({ openingHours });
    const checkbox = screen.getByRole("checkbox", { name: "booking.otherTime" });
    const description = screen.getByText(hint);
    expect(checkbox.getAttribute("aria-describedby")).toBe(description.id);
    fireEvent.click(checkbox);
    expect(screen.getByText(hint)).toBeDefined();
  });

  it("localizes a 422 refusal of a manual time", async () => {
    mount({ onSubmit: vi.fn().mockRejectedValue(Object.assign(new Error("Outside hours"), { code: "OUTSIDE_OPENING_HOURS", status: 422 })) });
    fireEvent.click(screen.getByRole("radio", { name: /Customer One/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "booking.otherTime" }));
    fireEvent.click(screen.getByRole("radio", { name: "Blair" }));
    await waitFor(() => expect(createButton().disabled).toBe(false));
    fireEvent.click(createButton());
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "OUTSIDE_OPENING_HOURS");
  });
});