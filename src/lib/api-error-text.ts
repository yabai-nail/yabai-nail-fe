import { useTranslations } from "next-intl";

/**
 * The API refusals the console names in the reader's own language, each under
 * `admin.apiErrors.<CODE>` in all three catalogues.
 *
 * The API's `message` is unaccented Vietnamese ("Khong the chuyen trang thai lich hen."),
 * and it used to reach the screen as is, so a Japanese or English console showed it too
 * (CLIENT-19). A code missing here falls back to `admin.apiErrors.unknown`, which names
 * the code; screens that explain a code in their own words keep doing so.
 */
export const LOCALIZED_API_ERROR_CODES = [
  "NETWORK_ERROR",
  "VALIDATION_FAILED",
  "REQUEST_FAILED",
  "FORBIDDEN",
  "RESOURCE_NOT_FOUND",
  "VERSION_CONFLICT",
  "PRECONDITION_REQUIRED",
  "PRECONDITION_FAILED",
  "IDEMPOTENCY_KEY_REUSED",
  "RATE_LIMITED",
  "APPOINTMENT_NOT_FOUND",
  "INVALID_APPOINTMENT_TRANSITION",
  "NO_SHOW_NOT_ALLOWED",
  "SLOT_NO_LONGER_AVAILABLE",
  "STAFF_UNAVAILABLE",
  "BOOKING_WINDOW_EXCEEDED",
  "OUTSIDE_BOOKING_WINDOW",
  "OUTSIDE_OPENING_HOURS",
  "RESCHEDULE_NOT_ALLOWED",
  "OPEN_APPOINTMENT_LIMIT_REACHED",
  "CUSTOMER_PHONE_UNVERIFIED",
  "PHONE_CONFIRMATION_MISMATCH",
  "PHONE_VERIFIED_ON_ANOTHER_ACCOUNT",
  "CUSTOMER_APPOINTMENT_OVERLAP",
  "SHIFT_OVERLAP",
  "SHIFT_HAS_APPOINTMENTS",
  "LEAVE_REQUEST_OVERLAP",
  "LEAVE_REQUEST_ALREADY_DECIDED",
  "LEAVE_APPROVAL_REQUIRES_RESOLUTION",
  "LEAVE_HAS_STARTED_APPOINTMENTS",
  "SKILL_IN_USE",
  "RESOURCE_HAS_OPEN_APPOINTMENTS",
  "STAFF_HAS_HISTORY",
  "STAFF_NOT_FOUND",
  "STAFF_REQUIRED",
  "STAFF_PROFILE_REQUIRED",
  "STAFF_ALREADY_HAS_ACCOUNT",
  "EFFECTIVE_DATE_CONFLICT",
  "SALES_REPORT_GENERATED",
  "SALES_REPORT_LOCKED",
  "SALES_REPORT_NOT_PENDING",
  "SALES_REPORT_PLATFORM_AUTOMATIC",
  "REPORT_DATE_OUT_OF_RANGE",
  "SELF_APPROVAL_FORBIDDEN",
  "SALE_BRANCH_SCOPE_UNSUPPORTED",
  "PAYROLL_ALREADY_PAID",
  "PAYROLL_NOT_PAID",
  "PAYROLL_HAS_PENDING_REPORTS",
  "PAYROLL_AMOUNT_CHANGED",
  "PAYMENT_NOT_REFUNDABLE",
  "POINT_BALANCE_INSUFFICIENT",
  "POINT_REDEMPTION_LIMIT_EXCEEDED",
  "POINT_REDEMPTION_INCREMENT_INVALID",
  "POINT_REDEMPTION_INVALID",
  "COUPON_NOT_APPLICABLE",
  "PAYMENT_AMOUNT_MISMATCH",
  "REFUND_AMOUNT_INVALID",
  "REPORT_RANGE_TOO_LARGE",
] as const;

export type LocalizedApiErrorCode = (typeof LOCALIZED_API_ERROR_CODES)[number];

const LOCALIZED = new Set<string>(LOCALIZED_API_ERROR_CODES);

/**
 * The API code a thrown value carries, if any. Read by shape rather than `instanceof`
 * so a value that crossed a module boundary (or a test double) still counts.
 */
export function apiErrorCode(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  const code = (error as { readonly code?: unknown }).code;
  return typeof code === "string" && code !== "" ? code : null;
}

type ApiErrorTranslator = (key: string, values?: Record<string, string>) => string;

/**
 * What to tell the reader about a failure:
 * - an API code from the list above: its catalogue line;
 * - any other API code: `unknown`, which names the code (the Vietnamese catalogue also
 *   echoes the API's message, the one language it is written in);
 * - an error the console threw itself: its message, already in the reader's language;
 * - anything else: the caller's fallback, or the generic `failed` line.
 */
export function apiErrorText(error: unknown, t: ApiErrorTranslator, fallback?: string): string {
  const code = apiErrorCode(error);
  if (code && LOCALIZED.has(code)) return t(code);
  if (code) return t("unknown", { code, message: (error as Error).message });
  if (error instanceof Error && error.message) return error.message;
  return fallback ?? t("failed");
}

/** `apiErrorText` bound to the console's catalogue. */
export function useApiErrorText(): (error: unknown, fallback?: string) => string {
  const t = useTranslations("admin.apiErrors");
  return (error, fallback) => apiErrorText(error, t, fallback);
}
