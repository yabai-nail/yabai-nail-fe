import type { Translator } from "@/i18n/config";
import type { AppointmentLifecycleAction, AppointmentStatus } from "./data";

/**
 * One API status to one display status. The previous mapping used substring
 * tests and folded COMPLETED, IN_SERVICE and NO_SHOW into "confirmed", so a
 * finished or missed appointment read as still upcoming on the calendar and the
 * day summary counted it under "confirmed".
 */
const DISPLAY_STATUS_BY_SERVER: Record<string, AppointmentStatus> = {
  PENDING: "pending",
  PENDING_CONFIRMATION: "pending",
  CONFIRMED: "confirmed",
  CHECKED_IN: "checked_in",
  IN_SERVICE: "in_service",
  AWAITING_PAYMENT: "awaiting_payment",
  COMPLETED: "completed",
  NO_SHOW: "no_show",
  // An unconfirmed hold whose deadline passed (CLIENT-28). It used to fall through to
  // "pending" and read as a booking still waiting for the salon.
  EXPIRED: "expired",
};

export function normalizeAppointmentStatus(status: string): AppointmentStatus {
  const upper = status.toUpperCase();
  const mapped = DISPLAY_STATUS_BY_SERVER[upper];
  if (mapped) return mapped;
  // CANCELLED_BY_SALON / CANCELLED_BY_CUSTOMER and any future cancel variant.
  if (upper.includes("CANCEL")) return "cancelled";
  return "pending";
}

/**
 * Whether the visit can still move to another technician. The API refuses a finished,
 * cancelled, no-show or expired appointment with 409 INVALID_APPOINTMENT_TRANSITION.
 * EXPIRED has no display status of its own, so it is read from the server status.
 */
export function isReassignable(status: AppointmentStatus, serverStatus?: string): boolean {
  return status !== "cancelled" && status !== "completed" && status !== "no_show" && status !== "expired" && serverStatus?.toUpperCase() !== "EXPIRED";
}

/** The API marks a no-show only from this long after the start (NO_SHOW_NOT_ALLOWED before). */
export const NO_SHOW_GRACE_MS = 20 * 60_000;

/**
 * The transitions the API takes from each status (CLIENT-29): check-in and no-show from
 * CONFIRMED (no-show only once the grace has passed), service start from CHECKED_IN and
 * completion from IN_SERVICE. CHECKED_IN used to offer no-show, which the API refuses.
 */
export function lifecycleActionsFor(serverStatus: string | undefined, startsAt: string | undefined, now: Date): AppointmentLifecycleAction[] {
  switch (serverStatus?.toUpperCase()) {
    case "CONFIRMED": {
      const start = startsAt ? Date.parse(startsAt) : Number.NaN;
      return Number.isFinite(start) && now.getTime() >= start + NO_SHOW_GRACE_MS ? ["check-in", "no-show"] : ["check-in"];
    }
    case "CHECKED_IN":
      return ["service-start"];
    case "IN_SERVICE":
      return ["service-complete"];
    default:
      return [];
  }
}

/** The salon may cancel an appointment that has not started service yet (CLIENT-29). */
export function isCancellable(serverStatus: string | undefined): boolean {
  return ["PENDING_CONFIRMATION", "CONFIRMED", "CHECKED_IN"].includes(serverStatus?.toUpperCase() ?? "");
}

/** Only a pending or confirmed appointment can move to another time (CLIENT-29). */
export function isReschedulable(serverStatus: string | undefined): boolean {
  return ["PENDING_CONFIRMATION", "CONFIRMED"].includes(serverStatus?.toUpperCase() ?? "");
}

/**
 * A 409 or 412 means the appointment changed on another device since the screen loaded it
 * (CLIENT-32): the screen reloads it, so the next try starts from what it is now.
 */
export function isStaleAppointmentRefusal(error: unknown): boolean {
  const status = typeof error === "object" && error !== null ? (error as { readonly status?: unknown }).status : undefined;
  return status === 409 || status === 412;
}

export const appointmentStatusColor = {
  confirmed: "accent",
  pending: "warning",
  cancelled: "default",
  checked_in: "accent",
  in_service: "accent",
  awaiting_payment: "warning",
  completed: "success",
  no_show: "default",
  expired: "default",
} as const satisfies Record<AppointmentStatus, "accent" | "warning" | "default" | "success">;

/**
 * "no-show" ends the appointment early; every other transition advances it one
 * step along a normal visit. The two carry very different consequences, so the
 * panel gives them different weight instead of two equal buttons side by side.
 */
const LIFECYCLE_EXCEPTIONS: ReadonlySet<AppointmentLifecycleAction> = new Set([
  "no-show",
]);

export function splitLifecycleActions(
  actions: ReadonlyArray<AppointmentLifecycleAction>,
) {
  return {
    steps: actions.filter((action) => !LIFECYCLE_EXCEPTIONS.has(action)),
    exceptions: actions.filter((action) => LIFECYCLE_EXCEPTIONS.has(action)),
  };
}

/**
 * How a calendar pill wears its status: a 4px left bar to scan by, the same
 * colour at 10% behind the pill, and a dot beside the written label.
 *
 * Five live colours and a grey, all from the admin tokens. Two pairs share a
 * colour on purpose — "pending"/"awaiting_payment" both mean the salon owes
 * someone an action, "cancelled"/"no_show" both mean the visit never happened —
 * and their labels tell them apart.
 *
 * `admin-danger` is deliberately absent. Against the accent pink it measures
 * ΔE 3.9 for normal vision and 3.4 for deutan, which the palette validator
 * rates as one colour, not two.
 *
 * Colour never travels alone here: the pill always prints the status label, in
 * the week view too. Green and pink sit ΔE 4.7 apart for a deutan reader, so
 * the label is what carries the meaning and the colour only speeds up the scan.
 */
export const appointmentStatusTone = {
  pending: { bar: "border-l-admin-warning", tint: "bg-admin-warning/10", dot: "bg-admin-warning" },
  confirmed: { bar: "border-l-admin-info", tint: "bg-admin-info/10", dot: "bg-admin-info" },
  checked_in: { bar: "border-l-admin-violet", tint: "bg-admin-violet/10", dot: "bg-admin-violet" },
  in_service: { bar: "border-l-admin-accent", tint: "bg-admin-accent/10", dot: "bg-admin-accent" },
  awaiting_payment: { bar: "border-l-admin-warning", tint: "bg-admin-warning/10", dot: "bg-admin-warning" },
  completed: { bar: "border-l-admin-success", tint: "bg-admin-success/10", dot: "bg-admin-success" },
  cancelled: { bar: "border-l-admin-muted", tint: "bg-admin-muted/10", dot: "bg-admin-muted" },
  no_show: { bar: "border-l-admin-muted", tint: "bg-admin-muted/10", dot: "bg-admin-muted" },
  expired: { bar: "border-l-admin-muted", tint: "bg-admin-muted/10", dot: "bg-admin-muted" },
} as const satisfies Record<
  AppointmentStatus,
  { readonly bar: string; readonly tint: string; readonly dot: string }
>;

/**
 * Display code to the key the shared catalogue names it under. The catalogue is keyed by
 * the backend's own enum so the operations screen and this one agree; "cancelled" folds
 * the three CANCELLED_* variants the normaliser already merged.
 */
export const APPOINTMENT_STATUS_KEY: Record<AppointmentStatus, string> = {
  confirmed: "CONFIRMED",
  pending: "PENDING",
  cancelled: "CANCELLED",
  checked_in: "CHECKED_IN",
  in_service: "IN_SERVICE",
  awaiting_payment: "AWAITING_PAYMENT",
  completed: "COMPLETED",
  no_show: "NO_SHOW",
  expired: "EXPIRED",
};

/**
 * Reads the status name out of the shared `admin.appointmentStatus` catalogue, which the
 * operations, dashboard and staff screens read too. The translator is a parameter because
 * this is called from list rows, calendar pills and the detail panel alike.
 */
export function appointmentStatusLabel(status: AppointmentStatus, t: Translator): string {
  const key = APPOINTMENT_STATUS_KEY[status];
  return t.has(key) ? t(key) : key;
}
