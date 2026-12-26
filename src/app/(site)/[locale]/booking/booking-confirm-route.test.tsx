// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { formatPrice } from "@/components/site/format";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { getSiteMessages } from "@/i18n/site/messages";
import booking from "../../../../../messages/site/vi/booking.json";
import common from "../../../../../messages/site/vi/common.json";
import BookingConfirmRoute from "./booking-confirm-route";

const api = vi.hoisted(() => ({
  quote: vi.fn(),
  createAppointment: vi.fn(),
  confirmAppointment: vi.fn(),
  refreshStaff: vi.fn(),
  staff: {} as Record<string, unknown>,
  available: true as boolean | undefined,
}));

const startAt = "2026-12-12T05:00:00Z";
const appointment = { id: "12345678", startsAt: startAt };
const options = ["Art", "Gloss"].map((id) => ({
  id, name: id, serviceId: id, available: true, price: 100, durationMinutes: 5,
}));

vi.mock("next/navigation", async (load) => ({
  ...(await load<object>()),
  useSearchParams: () => new URLSearchParams("branchId=b&serviceId=s"),
}));

vi.mock("@/service", async (load) => ({
  ...(await load<object>()),
  bookingService: api,
  useBranch: () => ({ data: undefined }),
  useBranchService: () => ({ data: { id: "s", name: "Gel", price: 5000, durationMinutes: 30 } }),
  useBranchServiceAddons: () => ({
    data: { groups: [{ code: "extra", selectionMode: "MULTIPLE", minSelections: 0, maxSelections: 1, options }] },
  }),
  useBranchEligibleStaff: () => ({ ...api.staff, mutate: api.refreshStaff }),
  useAvailability: () => ({
    data: { slots: api.available === undefined ? [] : [{
      startAt, available: api.available, staffOptions: api.available ? [{ staffId: "mai" }] : [],
    }] },
  }),
}));

const page = () => (
  <NextIntlClientProvider locale="vi" messages={getSiteMessages("vi")} timeZone={DEFAULT_TIME_ZONE}>
    <BookingConfirmRoute />
  </NextIntlClientProvider>
);
const dateInput = () => screen.getByLabelText<HTMLInputElement>(booking.stepTwo.date);
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const change = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

beforeEach(() => {
  api.available = true;
  api.staff = { data: { items: [{ id: "mai", displayName: "Mai" }] } };
  api.quote.mockResolvedValue({ subtotal: 4500 });
  api.createAppointment.mockResolvedValue({ appointment });
  api.confirmAppointment.mockResolvedValue(appointment);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

async function fillBooking() {
  const view = render(page());
  await waitFor(() => expect(dateInput().value).toBeTruthy());
  fireEvent.click(button("14:00"));
  change(screen.getByLabelText(booking.stepTwo.name), "Lan");
  change(screen.getByLabelText(booking.stepTwo.phone), "0901234567");
  return view;
}

it.each([false, undefined])("retries only the matching hold when availability becomes %s", async (available) => {
  api.confirmAppointment.mockRejectedValueOnce(new Error("offline"));
  const view = await fillBooking();
  fireEvent.click(button(booking.stepTwo.submit));
  await screen.findByRole("alert");
  api.available = available;
  view.rerender(page());
  if (available === false) expect(button("14:00").disabled).toBe(true);
  else expect(screen.queryByText("14:00")).toBeNull();
  const note = screen.getByLabelText(booking.stepTwo.note);
  change(note, "changed");
  expect(button(booking.stepTwo.submit).disabled).toBe(true);
  change(note, "");
  fireEvent.click(button(booking.stepTwo.submit));
  await screen.findByText(/YN-12345678/);
  expect(api.createAppointment).toHaveBeenCalledTimes(1);
  expect(api.confirmAppointment).toHaveBeenNthCalledWith(2, appointment.id, {}, "confirm:12345678");
});

it("locks all choices and contact fields while sending and releases them on failure", async () => {
  let reject!: (error: Error) => void;
  api.quote.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  const { container } = await fillBooking();
  fireEvent.click(button(booking.stepTwo.submit));
  expect(button(booking.stepTwo.sending).disabled).toBe(true);
  expect(container.querySelectorAll("button:enabled, input:enabled, textarea:enabled")).toHaveLength(0);
  reject(new Error("offline"));
  await screen.findByRole("alert");
  expect(container.querySelectorAll(":disabled")).toHaveLength(0);
});

it.each([4200, 0, undefined])("shows only the confirmed total (%s) on success", async (total) => {
  api.confirmAppointment.mockResolvedValueOnce({ ...appointment, total });
  const { container } = await fillBooking();
  fireEvent.click(button(booking.stepTwo.submit));
  await screen.findByText(/YN-12345678/);
  expect(container.querySelector(".site-price-amount")?.textContent)
    .toBe(total === undefined ? undefined : formatPrice(total, "vi"));
});

it("rolls the date window at Tokyo midnight and preserves a future choice on tab return", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-10T14:59:59Z"));
  render(page());
  act(() => { vi.advanceTimersByTime(0); });
  const date = dateInput();
  expect(date.value).toBe("2026-12-10");
  act(() => { vi.advanceTimersByTime(1000); });
  expect([date.value, date.min, date.max]).toEqual(["2026-12-11", "2026-12-11", "2027-02-09"]);
  change(date, "2026-12-16");
  vi.setSystemTime(new Date("2026-12-12T01:00:00Z"));
  fireEvent(document, new Event("visibilitychange"));
  expect([date.value, date.min, date.max]).toEqual(["2026-12-16", "2026-12-12", "2027-02-10"]);
});

it("blocks excess add-ons without clearing the technician or time", async () => {
  await fillBooking();
  fireEvent.click(button(/Art/));
  fireEvent.click(button("Mai"));
  fireEvent.click(button("14:00"));
  expect(button(/Gloss/).disabled).toBe(true);
  fireEvent.click(button(/Gloss/));
  expect(button("Mai").getAttribute("aria-pressed")).toBe("true");
  expect(button("14:00").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button(/Art/));
  expect(button(/Gloss/).disabled).toBe(false);
  expect(button("Mai").getAttribute("aria-pressed")).toBe("false");
  expect(button("14:00").getAttribute("aria-pressed")).toBe("false");
});

it("shows staff loading and lets the customer retry a failed list", () => {
  api.staff = { isLoading: true };
  const view = render(page());
  expect(screen.getByRole("status").textContent).toContain(common.states.loading);
  api.staff = { error: new Error("offline") };
  view.rerender(page());
  const errorText = "staffError" in booking.stepTwo ? booking.stepTwo.staffError : booking.errors.network;
  expect(screen.getByRole("status").textContent).toContain(errorText);
  fireEvent.click(button(common.states.retry));
  expect(api.refreshStaff).toHaveBeenCalledOnce();
});
