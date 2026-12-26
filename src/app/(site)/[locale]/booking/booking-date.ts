import { DEFAULT_TIME_ZONE } from "@/i18n/config";

/** Use the branch's calendar day, falling back to the salon's default zone. */
export function bookingCalendarDate(now: Date, timeZone?: string | null): string {
  const calendar = (zone: string) => new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let formatter;
  try {
    formatter = calendar(timeZone || DEFAULT_TIME_ZONE);
  } catch {
    formatter = calendar(DEFAULT_TIME_ZONE);
  }
  const parts = formatter.formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** How many days ahead the API accepts a booking (booking.rules.ts BOOKING_WINDOW_DAYS). */
export const BOOKING_WINDOW_DAYS = 60;

/** `YYYY-MM-DD` plus whole calendar days, on the calendar alone (no time zone). */
export function addBookingDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
