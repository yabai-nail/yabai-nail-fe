import { ApiClientError } from "@/service";

/**
 * The customer-facing lines for a failed booking (plan section 10 B, E-2).
 * The API `message` is never shown: it is Vietnamese without diacritics and
 * says nothing to a Japanese visitor. Keys under site.booking.errors.
 */
export const BOOKING_ERROR_KEYS = [
  "generic",
  "signIn",
  "network",
  "invalid",
  "outsideWindow",
  "slotTaken",
  "overlap",
  "openLimit",
  "staffUnavailable",
  "serviceUnavailable",
] as const;

export type BookingErrorKey = (typeof BOOKING_ERROR_KEYS)[number];

/**
 * ApiClientError codes the backend's POST /appointments can return
 * (create-appointment.handler.ts, booking.rules.ts, service-addons.ts,
 * staff-shifts.ts and the JWT guard), read 2026-11-30. Any other code, such
 * as FORBIDDEN, RESOURCE_NOT_FOUND or the idempotency codes, gets the
 * generic line.
 */
export const BOOKING_ERROR_CODES: Readonly<Record<string, BookingErrorKey>> = {
  UNAUTHENTICATED: "signIn",
  SESSION_EXPIRED: "signIn",
  NETWORK_ERROR: "network",
  INVALID_BOOKING_INPUT: "invalid",
  VALIDATION_FAILED: "invalid",
  OUTSIDE_BOOKING_WINDOW: "outsideWindow",
  SLOT_NO_LONGER_AVAILABLE: "slotTaken",
  CUSTOMER_APPOINTMENT_OVERLAP: "overlap",
  OPEN_APPOINTMENT_LIMIT_REACHED: "openLimit",
  STAFF_UNAVAILABLE: "staffUnavailable",
  SERVICE_UNAVAILABLE: "serviceUnavailable",
  ADD_ON_UNAVAILABLE: "serviceUnavailable",
};

/** The catalogue key for a failed createAppointment call. */
export function bookingErrorKey(error: unknown): BookingErrorKey {
  if (!(error instanceof ApiClientError)) return "generic";
  return Object.prototype.hasOwnProperty.call(BOOKING_ERROR_CODES, error.code)
    ? BOOKING_ERROR_CODES[error.code]
    : "generic";
}

/** The line to show for a failed booking. `t` is useTranslations("site.booking"). */
export function bookingErrorText(error: unknown, t: (key: string) => string): string {
  return t(`errors.${bookingErrorKey(error)}`);
}
