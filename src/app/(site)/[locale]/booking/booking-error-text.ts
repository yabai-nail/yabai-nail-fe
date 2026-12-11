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
  "priceChanged",
  "holdExpired",
] as const;

export type BookingErrorKey = (typeof BOOKING_ERROR_KEYS)[number];

/**
 * ApiClientError codes the backend's quote, POST /appointments and confirm
 * can return (create-appointment.handler.ts, booking-quote.service.ts,
 * booking.service.ts `confirm`, booking.rules.ts, service-addons.ts,
 * staff-shifts.ts and the JWT guard), read 2026-12-10. A refused DTO comes
 * back as REQUEST_FAILED. Any other code, such as FORBIDDEN,
 * RESOURCE_NOT_FOUND or the idempotency codes, gets the generic line.
 */
export const BOOKING_ERROR_CODES: Readonly<Record<string, BookingErrorKey>> = {
  UNAUTHENTICATED: "signIn",
  SESSION_EXPIRED: "signIn",
  NETWORK_ERROR: "network",
  INVALID_BOOKING_INPUT: "invalid",
  VALIDATION_FAILED: "invalid",
  REQUEST_FAILED: "invalid",
  QUOTE_EXPIRED: "priceChanged",
  CONFIRMATION_EXPIRED: "holdExpired",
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

/** Booking lines that also explain a failed availability read (422 window, 409 staff, offline). */
const AVAILABILITY_ERROR_KEYS: ReadonlySet<BookingErrorKey> = new Set([
  "signIn",
  "network",
  "outsideWindow",
  "staffUnavailable",
  "serviceUnavailable",
]);

/**
 * The line to show when the free times could not be read, instead of "no
 * free times". `t` is useTranslations("site.booking").
 */
export function availabilityErrorText(error: unknown, t: (key: string) => string): string {
  const key = bookingErrorKey(error);
  return AVAILABILITY_ERROR_KEYS.has(key) ? t(`errors.${key}`) : t("stepTwo.slotsError");
}
