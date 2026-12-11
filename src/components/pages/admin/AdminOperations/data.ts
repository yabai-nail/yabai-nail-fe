export { formatMoney } from "@/lib/admin-format";
import { SALON_TIME_ZONE } from "@/lib/salon-date";
import { shiftDateKey } from "../AdminReports/data";
import type {
  AdminCheckInResolution,
  AdminAppointmentPayment,
  AdminCustomer,
  AdminMembershipCardResolution,
  AdminResolvedCustomer,
} from "@/service";

/**
 * How far back the refund picker starts by default. Refunds have no time limit, so this is only
 * where the list opens: the reader can move the start to reach an older visit.
 */
export const REFUND_LOOKBACK_DAYS = 90;

/** The refund picker's default start: the salon's day REFUND_LOOKBACK_DAYS before its today. */
export function defaultRefundFrom(salonToday: string): string {
  return shiftDateKey(salonToday, -REFUND_LOOKBACK_DAYS);
}

/**
 * CLIENT-36: the refund picker asks the API for completed visits, newest first, from a chosen day,
 * instead of loading the branch's whole history oldest first and filtering here. `from` is a date,
 * so the query (and its cache key) only changes with the day or the reader's choice.
 */
export function refundPickerQuery(from: string): { status: string; sort: string; from: string } {
  return { status: "COMPLETED", sort: "START_DESC", from };
}

export type CustomerHit = {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
};

/** Accepts whole-yen amounts, including correctly grouped thousands, but never signs or decimals. */
export function parseMoney(input: string): number {
  const plain = input.trim().replace(/^¥\s*/, "").replace(/\s*¥$/, "");
  if (!/^(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(plain)) return 0;
  const amount = Number(plain.replace(/[.,]/g, ""));
  return Number.isSafeInteger(amount) ? amount : 0;
}

export function refundableBalance(capture: AdminAppointmentPayment, transactions: ReadonlyArray<AdminAppointmentPayment>): number {
  const refunded = transactions
    .filter((payment) => payment.kind === "REFUND" && payment.parentPaymentId === capture.id && ["REQUESTED", "PROCESSING", "RETRY_SCHEDULED", "SUCCEEDED"].includes(payment.status))
    .reduce((sum, payment) => sum + payment.amount, 0);
  return Math.max(0, capture.amount - refunded);
}

/** A refund draft (payment, amount, reason) and the Idempotency-Key it is sent with. */
export type RefundDraftKey = { readonly draft: string; readonly key: string };

/**
 * The key for this refund draft. Retrying the same draft reuses its key, so after a lost
 * response the API replays the refund it already recorded instead of booking a second one.
 * Changing the payment, amount or reason starts a new draft with a new key.
 */
export function refundDraftKey(previous: RefundDraftKey | null, paymentId: string, amount: number, reason: string): RefundDraftKey {
  const draft = JSON.stringify([paymentId, amount, reason]);
  return previous?.draft === draft ? previous : { draft, key: crypto.randomUUID() };
}

export function summarizeCustomer(customer: AdminCustomer): CustomerHit {
  const record = customer as unknown as Record<string, unknown>;
  const name = typeof record.displayName === "string" ? record.displayName : "—";
  const phone =
    typeof record.phoneMasked === "string"
      ? record.phoneMasked
      : typeof record.phone === "string"
        ? record.phone
        : "—";
  return { id: customer.id, name, phone };
}

/** Customer identified by a check-in / membership-card lookup, ready to render. */
export type ResolvedCustomer = {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly tier: string;
  readonly points: number;
};

export type ResolvedAppointment = {
  readonly id: string;
  readonly time: string;
  readonly status: string;
  readonly total: number;
};

export type CheckInResolutionView = {
  readonly customer: ResolvedCustomer;
  readonly localDate: string;
  readonly appointments: ReadonlyArray<ResolvedAppointment>;
};

export type MembershipResolutionView = {
  readonly customer: ResolvedCustomer;
  readonly resolvedAt: string;
};

/** The translator is a parameter: this is called from render, not from a hook. */
export function membershipTierLabel(
  tier: string,
  t: ((key: string) => string) & { has: (key: string) => boolean },
): string {
  const code = tier.toUpperCase();
  return t.has(`tier.${code}`) ? t(`tier.${code}`) : tier;
}

/**
 * The salon's wall clock, not the browser's: an admin abroad must still read
 * the hour the customer will actually walk in at.
 */
export function formatSalonClock(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: SALON_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(at);
}

export function summarizeResolvedCustomer(customer: AdminResolvedCustomer): ResolvedCustomer {
  return {
    id: customer.id,
    name: typeof customer.displayName === "string" && customer.displayName ? customer.displayName : "—",
    phone: typeof customer.phone === "string" && customer.phone ? customer.phone : "—",
    tier: typeof customer.tier === "string" && customer.tier ? customer.tier : "—",
    points: typeof customer.pointBalance === "number" ? customer.pointBalance : 0,
  };
}

/**
 * The status label comes from the shared appointment-status catalogue, so the check-in
 * panel and the appointments screen name the same state the same way.
 */
export function summarizeCheckIn(
  resolution: AdminCheckInResolution,
  statusLabel: (status: string) => string,
): CheckInResolutionView {
  return {
    customer: summarizeResolvedCustomer(resolution.customer),
    localDate: resolution.localDate,
    appointments: (resolution.todaysAppointments ?? []).map((appointment) => ({
      id: appointment.id,
      time: formatSalonClock(appointment.startsAt),
      status: statusLabel(appointment.status),
      total: appointment.total,
    })),
  };
}

export function summarizeMembership(
  resolution: AdminMembershipCardResolution,
): MembershipResolutionView {
  return {
    customer: summarizeResolvedCustomer(resolution.customer),
    resolvedAt: resolution.resolvedAt,
  };
}
