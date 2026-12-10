import { describe, expect, it } from "vitest";

import { addBookingDays, BOOKING_WINDOW_DAYS, bookingCalendarDate } from "./booking-date";

describe("bookingCalendarDate", () => {
  it("uses the branch calendar day across a UTC rollover", () => {
    const now = new Date("2026-09-21T18:36:00.000Z");

    expect(bookingCalendarDate(now, "Asia/Ho_Chi_Minh")).toBe("2026-09-22");
    expect(bookingCalendarDate(now, "Asia/Tokyo")).toBe("2026-09-22");
    expect(bookingCalendarDate(now, "UTC")).toBe("2026-09-21");
  });

  it("uses the local calendar fields when no valid branch timezone is available", () => {
    const localNow = new Date(2026, 8, 22, 0, 15);

    expect(bookingCalendarDate(localNow)).toBe("2026-09-22");
    expect(bookingCalendarDate(localNow, "Not/A-Timezone")).toBe("2026-09-22");
  });
});

describe("addBookingDays (CLIENT-54)", () => {
  it("gives the last bookable day, 60 calendar days on, across months and years", () => {
    expect(BOOKING_WINDOW_DAYS).toBe(60);
    expect(addBookingDays("2026-12-10", BOOKING_WINDOW_DAYS)).toBe("2027-02-08");
    expect(addBookingDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addBookingDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});
