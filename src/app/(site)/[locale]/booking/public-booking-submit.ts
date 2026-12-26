import {
  ApiClientError,
  bookingService,
  type Appointment,
  type AvailabilitySlot,
  type BookingQuote,
  type BookingQuoteInput,
  type CreateAppointmentInput,
  type CreateAppointmentResult,
} from "@/service";

/** What the booking page has collected when the customer presses submit. */
export interface PublicBookingDraft {
  readonly branchId: string;
  /** The base service first, then the chosen add-on services. */
  readonly serviceIds: ReadonlyArray<string>;
  /** The chosen slot as the latest availability response describes it. */
  readonly slot: AvailabilitySlot;
  /** The technician the customer picked, or null for "any technician". */
  readonly staffId: string | null;
  /** The menu price the page showed: list or sale price plus add-ons. */
  readonly shownTotal: number;
  readonly phone: string;
  readonly note?: string;
}

/** The API's CUSTOMER_PHONE_PATTERN (apps/api/src/common/phone.ts). */
export const CUSTOMER_PHONE_PATTERN = /^(?:0[0-9]{9,10}|\+84[0-9]{9}|\+81[0-9]{9,10})$/;

/**
 * The phone as the API accepts it: full-width digits made ASCII, spaces,
 * dashes, dots and brackets dropped. A local number stays local; it is never
 * rewritten to another country's code.
 */
export function normalisePublicContactPhone(raw: string): string {
  return raw.normalize("NFKC").replace(/[\s\-‐‑–—ー().]/g, "");
}

const refused = (code: string, message: string) =>
  new ApiClientError({ code, message, status: 409, retryable: false });

/**
 * The create body, exactly the API DTO. Every booking names a technician: in
 * "any technician" mode it is the slot's first staff option, flagged
 * `staffMode: "ANY"` so the server may move it to the next one if that
 * technician was just taken (contract C5). `expectedTotal` is the quote
 * subtotal, the figure a create is priced at (contract C7).
 */
export function buildPublicAppointmentInput(
  draft: PublicBookingDraft,
  quote: Pick<BookingQuote, "subtotal" | "quoteToken"> | null,
): CreateAppointmentInput {
  const staffId = draft.staffId ?? draft.slot.staffOptions[0]?.staffId;
  if (!staffId) throw refused("SLOT_NO_LONGER_AVAILABLE", "No technician is free at this slot.");
  const note = draft.note?.trim();
  return {
    branchId: draft.branchId,
    staffId,
    ...(draft.staffId ? {} : { staffMode: "ANY" as const }),
    serviceIds: [...draft.serviceIds],
    startsAt: draft.slot.startAt,
    contactPhone: normalisePublicContactPhone(draft.phone),
    ...(note ? { note } : {}),
    ...(quote?.quoteToken ? { quoteToken: quote.quoteToken } : {}),
    ...(quote ? { expectedTotal: quote.subtotal } : {}),
  };
}

export interface PublicBookingGateway {
  readonly quote: (input: BookingQuoteInput) => Promise<BookingQuote>;
  readonly create: (input: CreateAppointmentInput, idempotencyKey: string) => Promise<CreateAppointmentResult>;
  readonly confirm: (appointmentId: string, idempotencyKey: string) => Promise<Appointment>;
}

const apiGateway: PublicBookingGateway = {
  quote: (input) => bookingService.quote(input),
  create: (input, key) => bookingService.createAppointment(input, key),
  confirm: (appointmentId, key) => bookingService.confirmAppointment(appointmentId, {}, key),
};

/** A create that failed this way may still have landed, so the retry must replay it. */
const mayHaveLanded = (error: unknown) =>
  !(error instanceof ApiClientError) || error.status === undefined || error.status >= 500;

/** Confirm refusals after which the hold is gone and a retry must book afresh. */
const HOLD_GONE = new Set(["CONFIRMATION_EXPIRED", "INVALID_APPOINTMENT_TRANSITION", "APPOINTMENT_NOT_FOUND"]);

/** The parts of a draft that decide its price: services, slot and technician. */
export type PublicBookingPriceDraft = Pick<PublicBookingDraft, "branchId" | "serviceIds" | "slot" | "staffId">;

const priceKey = (draft: PublicBookingPriceDraft) =>
  JSON.stringify([draft.branchId, draft.serviceIds, draft.slot.startAt, draft.staffId]);

/** The service subtotal a 409 QUOTE_EXPIRED reports in `error.details.total` (contract C7). */
const reportedTotal = (error: unknown): number | null => {
  if (!(error instanceof ApiClientError) || error.code !== "QUOTE_EXPIRED") return null;
  const total = (error.details as { total?: unknown } | undefined)?.total;
  return typeof total === "number" && Number.isSafeInteger(total) && total >= 0 ? total : null;
};

/**
 * Books one draft: quote, create, then confirm as the signed-in customer, as
 * the mobile app does, so the 15-minute hold becomes a booking. Pressing
 * submit again after any failure is safe:
 * - a create that may have landed is replayed with the same body and
 *   Idempotency-Key (the quote is kept, since its token is part of the body);
 * - a create that landed but was not confirmed is only confirmed again;
 * - confirm uses the key `confirm:{id}`, and ALREADY_CONFIRMED is success.
 * A changed draft, a refusal or a success starts the next press afresh.
 *
 * Price (owner rule Q9: never charge more than the price shown). The page
 * shows the menu price, but the server prices every line itself, so the two
 * can legitimately differ. A quote at or below the shown price books at the
 * quote. A higher one, or a server 409 QUOTE_EXPIRED, books nothing and
 * reveals the new price (`repricedTotal`, and the error's `details.total`):
 * while services, slot and technician stay the same, that is the shown price
 * of the next press, so the customer books at the price now on screen.
 */
export function createPublicBookingSubmitter(
  gateway: PublicBookingGateway = apiGateway,
  newKey: () => string = () => crypto.randomUUID(),
  now: () => number = () => Date.now(),
) {
  let attempt: {
    readonly draft: string;
    readonly slot: AvailabilitySlot;
    quote: BookingQuote | null;
    key: string | null;
    created: Appointment | null;
  } | null = null;
  let repriced: { readonly draft: string; readonly total: number } | null = null;

  /** The new price a refused press revealed for this draft, or null to show the menu price. */
  function repricedTotal(draft: PublicBookingPriceDraft): number | null {
    return repriced?.draft === priceKey(draft) ? repriced.total : null;
  }

  // A held slot may vanish or list a different first technician after a refresh.
  function heldSlot(draft: Omit<PublicBookingDraft, "slot">, startAt: string | null) {
    if (!attempt?.created || attempt.slot.startAt !== startAt) return null;
    const identity = JSON.stringify(buildPublicAppointmentInput({ ...draft, slot: attempt.slot }, null));
    return identity === attempt.draft ? attempt.slot : null;
  }

  async function submit(draft: PublicBookingDraft): Promise<Appointment> {
    if (!CUSTOMER_PHONE_PATTERN.test(normalisePublicContactPhone(draft.phone))) {
      throw new ApiClientError({ code: "INVALID_BOOKING_INPUT", message: "Phone number is not valid.", status: 422, retryable: false });
    }
    const shownTotal = repricedTotal(draft) ?? draft.shownTotal;
    // A changed draft drops the price revealed for the old one.
    if (repriced?.draft !== priceKey(draft)) repriced = null;
    const identity = JSON.stringify(buildPublicAppointmentInput(draft, null));
    if (attempt?.draft !== identity) {
      attempt = { draft: identity, slot: draft.slot, quote: null, key: null, created: null };
    }
    const current = attempt;

    if (!current.created) {
      if (!current.quote || (current.quote.expiresAt && Date.parse(current.quote.expiresAt) <= now())) {
        current.quote = await gateway.quote({ branchId: draft.branchId, serviceIds: [...draft.serviceIds] });
        current.key = newKey();
      }
      if (current.quote.subtotal > shownTotal) {
        attempt = null;
        repriced = { draft: priceKey(draft), total: current.quote.subtotal };
        throw new ApiClientError({
          code: "QUOTE_EXPIRED",
          message: "The price changed.",
          status: 409,
          retryable: false,
          details: { total: current.quote.subtotal },
        });
      }
      try {
        const result = await gateway.create(buildPublicAppointmentInput(draft, current.quote), current.key!);
        current.created = result.appointment;
      } catch (error) {
        if (!mayHaveLanded(error)) attempt = null;
        const total = reportedTotal(error);
        if (total !== null) repriced = { draft: priceKey(draft), total };
        throw error;
      }
    }

    const created = current.created;
    let confirmed: Appointment;
    try {
      confirmed = await gateway.confirm(created.id, `confirm:${created.id}`);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "ALREADY_CONFIRMED") {
        confirmed = { ...created, status: "CONFIRMED" };
      } else {
        if (error instanceof ApiClientError && HOLD_GONE.has(error.code)) attempt = null;
        throw error;
      }
    }
    attempt = null;
    repriced = null;
    return { ...created, ...confirmed };
  }

  return { submit, repricedTotal, heldSlot };
}

/** A picked slot, remembered with the availability query it was picked from. */
export interface SlotChoice {
  readonly query: string;
  readonly startAt: string;
}

export function slotChoice(query: Readonly<Record<string, string>> | null, startAt: string): SlotChoice {
  return { query: JSON.stringify(query), startAt };
}

/**
 * The picked slot's `startAt` while the page still asks the same availability
 * query, else null. Another technician, date or add-on set is another query
 * with other free times, so the old choice is dropped (CLIENT-52).
 */
export function chosenStartAt(
  choice: SlotChoice | null,
  query: Readonly<Record<string, string>> | null,
): string | null {
  return choice && choice.query === JSON.stringify(query) ? choice.startAt : null;
}

/** The salon's display code for a booking, as the app and the chat show it. */
export function appointmentCode(appointmentId: string): string {
  return `YN-${appointmentId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}
