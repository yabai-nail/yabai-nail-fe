// Customer-facing booking types: create/confirm an appointment, look at
// availability, price it, and manage what you already booked from /me.

export interface AvailabilityStaffOption {
  readonly staffId: string;
  readonly displayName: string;
}

/** One slot of GET /availability (API booking.service.ts `availability`). */
export interface AvailabilitySlot {
  readonly startAt: string;
  readonly endAt: string;
  /** Technicians free for the whole slot, best first; empty when `available` is false. */
  readonly staffOptions: ReadonlyArray<AvailabilityStaffOption>;
  readonly available: boolean;
  readonly availabilityVersion?: string;
}

export interface AvailabilityResponse {
  readonly branchId: string;
  /** IANA zone the API built the slots in; slot times are shown in it. */
  readonly branchTimeZone: string;
  readonly staffMode: "ANY" | "SPECIFIC";
  readonly serviceIds: ReadonlyArray<string>;
  readonly durationMinutes: number;
  readonly slots: ReadonlyArray<AvailabilitySlot>;
  readonly generatedAt: string;
}

/** Body of POST /pricing/quotes (API platform.controller.ts). */
export interface BookingQuoteInput {
  readonly branchId: string;
  readonly serviceIds: ReadonlyArray<string>;
  readonly pointRedemptionIntent?: number;
  readonly couponId?: string;
}

export interface BookingQuoteLine {
  readonly id: string;
  readonly name: string;
  /** What this line is charged, sale applied. */
  readonly amount: number;
  readonly originalAmount: number;
  readonly sale: Readonly<Record<string, unknown>> | null;
  readonly durationMinutes: number;
}

export interface BookingQuote {
  readonly currency: string;
  readonly lineItems: ReadonlyArray<BookingQuoteLine>;
  /** Service subtotal after sale prices, before points and coupon: what a create is priced at. */
  readonly subtotal: number;
  readonly pointDiscount: number;
  readonly couponDiscount: number;
  readonly total: number;
  /** Signed only for a signed-in customer; the create verifies it. */
  readonly quoteToken?: string;
  readonly expiresAt?: string;
}

/**
 * Body of POST /appointments: the API's CreateAppointmentDto (booking.dto.ts)
 * plus batch-2 contracts C5 (`staffMode`) and C7 (`expectedTotal`). The API
 * refuses unknown fields with 400, so nothing else may ride along.
 */
export interface CreateAppointmentInput {
  readonly branchId: string;
  /** Always a technician: the chosen one, or the slot's first staff option in ANY mode. */
  readonly staffId: string;
  /** Absent means SPECIFIC. */
  readonly staffMode?: "ANY" | "SPECIFIC";
  readonly serviceIds: ReadonlyArray<string>;
  readonly startsAt: string;
  readonly note?: string;
  readonly referenceImageUrl?: string;
  readonly contactPhone?: string;
  readonly contactEmail?: string;
  readonly quoteToken?: string;
  /** The quote subtotal the customer was shown; a different server total is refused. */
  readonly expectedTotal?: number;
  readonly expectedPaymentMethod?: "CASH" | "PAYPAY" | "VISA";
}

export interface Appointment {
  readonly id: string;
  readonly customerId?: string;
  readonly branchId: string;
  readonly staffId?: string;
  readonly serviceIds: ReadonlyArray<string>;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly status: string;
  readonly total?: number;
  readonly branchTimeZone?: string;
  readonly version: number;
  readonly [field: string]: unknown;
}

/** POST /appointments response (API create-appointment.handler.ts): the row is nested. */
export interface CreateAppointmentResult {
  readonly appointment: Appointment;
  readonly reservationStatus: string;
  readonly notificationStatus: string;
  readonly capabilities?: Readonly<Record<string, boolean>>;
  readonly confirmationToken?: string;
}

export interface AppointmentBenefitIntent {
  readonly couponIds?: ReadonlyArray<string>;
  readonly pointsToRedeem?: number;
  readonly [field: string]: unknown;
}

export interface AppointmentConfirmationEmailInput {
  readonly email?: string;
  readonly locale?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentConfirmationInput {
  readonly channel?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentCancellationInput {
  readonly reason?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentCancellationPreview {
  readonly refundTotal?: number;
  readonly penalty?: number;
  readonly note?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentRescheduleInput {
  readonly startsAt: string;
  readonly staffId?: string | null;
  readonly [field: string]: unknown;
}

export interface AppointmentRescheduleOption {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly staffId?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentRescheduleOptionsResponse {
  readonly appointmentId: string;
  readonly options: ReadonlyArray<AppointmentRescheduleOption>;
  readonly [field: string]: unknown;
}

export interface AppointmentReviewEligibility {
  readonly appointmentId: string;
  readonly eligible: boolean;
  readonly reason?: string;
  readonly [field: string]: unknown;
}

export interface AppointmentReviewInput {
  readonly rating: number;
  readonly content?: string;
  readonly tags?: ReadonlyArray<string>;
  readonly [field: string]: unknown;
}

export interface AppointmentReview {
  readonly id: string;
  readonly appointmentId: string;
  readonly rating: number;
  readonly content?: string;
  readonly createdAt: string;
  readonly [field: string]: unknown;
}
