// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminStaffShift } from "@/service";
import messages from "../../../../../messages/vi.json";
import { ShiftMonthCalendar } from "./ShiftMonthCalendar";

const work: AdminStaffShift = {
  id: "shift-work", staffId: "staff-1", branchId: "branch-1", localDate: "2026-12-14",
  startLocalTime: "09:00:00", endLocalTime: "17:00:00", type: "WORK", approvalStatus: "APPROVED",
};
const leave: AdminStaffShift = { ...work, id: "shift-leave", localDate: "2026-12-16", type: "LEAVE" };
const pending: AdminStaffShift = { ...work, id: "shift-pending", localDate: "2026-12-18", approvalStatus: "PENDING" };
const pendingLeave: AdminStaffShift = { ...leave, id: "leave-pending", localDate: "2026-12-19", approvalStatus: "PENDING" };
const emptyDayName = /^Thêm ca ngày (?:15\/12(?:\/2026)?|2026-12-15)$/;

function mount(overrides: Partial<Parameters<typeof ShiftMonthCalendar>[0]> = {}) {
  const props = {
    shifts: [work, leave, pending, pendingLeave], month: "2026-12", today: "2026-12-14",
    canWrite: true, locale: "vi", onMonthChange: vi.fn(), onDayWithShift: vi.fn(), onEmptyDay: vi.fn(),
    ...overrides,
  };
  const view = render(<NextIntlClientProvider locale="vi" messages={messages}>
    <ShiftMonthCalendar {...props} />
  </NextIntlClientProvider>);
  return { ...view, props };
}

afterEach(cleanup);

describe("ShiftMonthCalendar (staff drawer revision 2)", () => {
  it("names the month grid and orders its seven weekday headers Monday first", () => {
    mount();
    const grid = screen.getByRole("grid", { name: /^Lịch ca tháng .*12.*2026$/ });
    expect(within(grid).getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual([
      "T2", "T3", "T4", "T5", "T6", "T7", "CN",
    ]);
    const dayButtons = within(grid).getAllByRole("gridcell").flatMap((cell) => within(cell).queryAllByRole("button"));
    expect(dayButtons).toHaveLength(31);
  });

  it.each([
    ["14/12 09:00–17:00", work],
    ["16/12 Nghỉ", leave],
    ["18/12 09:00–17:00 · Chờ duyệt", pending],
    ["19/12 Nghỉ · Chờ duyệt", pendingLeave],
  ] as const)("names the day button %s and opens that shift", async (name, shift) => {
    const user = userEvent.setup();
    const { props } = mount();
    const button = screen.getByRole("button", { name });
    expect(button.closest('[role="gridcell"]')).not.toBeNull();
    await user.click(button);
    expect(props.onDayWithShift).toHaveBeenCalledExactlyOnceWith(shift);
    expect(props.onEmptyDay).not.toHaveBeenCalled();
  });

  it("marks only today's gridcell as the current date", () => {
    mount();
    const current = screen.getAllByRole("gridcell").filter((cell) => cell.getAttribute("aria-current") === "date");
    expect(current).toHaveLength(1);
    expect(within(current[0]).getByRole("button", { name: "14/12 09:00–17:00" })).toBeDefined();
  });

  it("does not mark a date in another month as today", () => {
    mount({ today: "2027-01-14" });
    expect(screen.getAllByRole("gridcell").some((cell) => cell.getAttribute("aria-current") === "date")).toBe(false);
  });

  it.each([
    ["2026-12", "Tháng trước", "2026-11"],
    ["2026-12", "Tháng sau", "2027-01"],
    ["2027-01", "Tháng trước", "2026-12"],
  ])("navigates %s with %s to %s", async (month, name, expected) => {
    const user = userEvent.setup();
    const { props } = mount({ month });
    await user.click(screen.getByRole("button", { name }));
    expect(props.onMonthChange).toHaveBeenCalledExactlyOnceWith(expected);
    expect(props.onDayWithShift).not.toHaveBeenCalled();
    expect(props.onEmptyDay).not.toHaveBeenCalled();
  });

  it("opens an empty day using its salon-local date key", async () => {
    const user = userEvent.setup();
    const { props } = mount();
    const button = screen.getByRole("button", { name: emptyDayName }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    await user.click(button);
    expect(props.onEmptyDay).toHaveBeenCalledExactlyOnceWith("2026-12-15");
    expect(props.onDayWithShift).not.toHaveBeenCalled();
  });

  it("disables empty days without write permission", async () => {
    const user = userEvent.setup();
    const { props } = mount({ canWrite: false });
    const button = screen.getByRole("button", { name: emptyDayName }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(props.onEmptyDay).not.toHaveBeenCalled();
  });
});

it("disables past empty days while allowing today", async () => {
  const user = userEvent.setup();
  const { props } = mount({ today: "2026-12-15" });
  const past = screen.getByRole("button", { name: "Thêm ca ngày 13/12" }) as HTMLButtonElement;
  const today = screen.getByRole("button", { name: "Thêm ca ngày 15/12" }) as HTMLButtonElement;
  expect(past.disabled).toBe(true);
  await user.click(past);
  expect(props.onEmptyDay).not.toHaveBeenCalled();
  expect(today.disabled).toBe(false);
  await user.click(today);
  expect(props.onEmptyDay).toHaveBeenCalledExactlyOnceWith("2026-12-15");
});
