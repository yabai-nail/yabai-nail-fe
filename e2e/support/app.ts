import { randomUUID } from "node:crypto";

import { ok, type CustomerLogin } from "./api";
import { DEV_OTP } from "./env";
import { localTime, type Branch, type Service } from "./world";

/**
 * The customer's mobile app, replayed request for request against the local API.
 * Each helper sends exactly what yabai-nail-mobile-app sends, in the same order,
 * with the same body fields and headers; the comment above each request names
 * the mobile file and function it mirrors (paths under yabai-nail-mobile-app/src).
 * Nothing here is invented: where the app reads a value it does not show (the
 * appointment's version before If-Match), the same read is made here.
 */

/** features/auth/model/phone.ts `normalizePhone`: a 10-digit local number gets +84, an 11-digit one is sent as typed. */
export function appPhone(input: string): string {
  const value = input.replace(/[\s.-]/g, "");
  if (/^0\d{9}$/.test(value)) return `+84${value.slice(1)}`;
  if (/^0\d{10}$/.test(value)) return value;
  return value.startsWith("+") ? value : `+${value}`;
}

/** features/auth/model/phone.ts `normalizeContactPhone`: separators stripped, a bare 84/81 country code gets "+", a local number is sent as typed. */
export function appContactPhone(input: string): string {
  const value = input.replace(/[\s.-]/g, "");
  if (/^\+?84\d{9}$/.test(value) || /^\+?81\d{9,10}$/.test(value)) return value.startsWith("+") ? value : `+${value}`;
  return value;
}

/** Signs a customer in through the app's phone door (development OTP; no SMS provider is configured). */
export async function appSignIn(phone: string): Promise<CustomerLogin> {
  // features/auth/api/auth-gateway.ts `startChallenge`: { phone: normalizePhone(phone) }, fresh Idempotency-Key.
  const challenge = await ok("POST", "/auth/phone/challenges", { body: { phone: appPhone(phone) } });
  if (challenge.developmentOtp !== DEV_OTP) throw new Error("The API did not reveal the development OTP: is it running in production mode?");
  // features/auth/api/auth-gateway.ts `verifyChallenge`: { code, installationId } (getInstallationId()), fresh key.
  const session = await ok("POST", `/auth/phone/challenges/${challenge.challengeId}/verify`, {
    body: { code: DEV_OTP, installationId: `e2e-${randomUUID()}` },
  });
  return {
    token: session.accessToken,
    sessionId: session.sessionId,
    refreshToken: session.refreshToken,
    userId: (session.user ?? session.account ?? {}).id,
    phone: appPhone(phone),
  };
}

/** The profile screen's name edit, so the salon sees a name it can find. */
export async function appSetName(customer: CustomerLogin, fullName: string): Promise<void> {
  // features/account/api/profile-gateway.ts `getProfile`: GET /me and GET /me/membership-card (the screen keeps /me's version).
  const [me] = await Promise.all([ok("GET", "/me", { token: customer.token }), ok("GET", "/me/membership-card", { token: customer.token })]);
  // features/account/api/profile-gateway.ts `updateProfile`: PATCH /me { fullName }, If-Match = version, fresh key.
  await ok("PATCH", "/me", { token: customer.token, body: { fullName }, ifMatch: me.version });
}

export interface AppBooking {
  readonly id: string;
  readonly status: string;
  readonly staffId: string;
  readonly startsAt: string;
  readonly total: number;
  /** Every request the booking sent, in order, as the app built it. */
  readonly requests: ReadonlyArray<{ readonly method: string; readonly path: string; readonly body?: unknown; readonly key?: string }>;
}

/**
 * Books one service the way the app's review screen does (booking step 4 → 5):
 * availability for the picked day, a server quote, the create with both price
 * guards, then the customer's own confirmation of the hold.
 */
export async function appBook(
  customer: CustomerLogin,
  input: {
    readonly branch: Branch;
    readonly service: Service;
    readonly date: string;
    /** HH:mm on the branch clock; the slot whose startAt is that time is picked. */
    readonly time: string;
    readonly staff: { readonly mode: "ANY" } | { readonly mode: "SPECIFIC"; readonly staffId: string };
    readonly note?: string;
  },
): Promise<AppBooking> {
  const requests: Array<{ method: string; path: string; body?: unknown; key?: string }> = [];
  const serviceIds = [input.service.id];

  // features/booking/api/booking-http.ts `createHttpBookingGateway` → `buildAttempt` → `httpFetchBookingAvailability`:
  // GET /availability?branchId&serviceIds=<comma list>&date=<salon date>[&staffId] (staffId only in SPECIFIC mode).
  const query = {
    branchId: input.branch.id,
    serviceIds: serviceIds.join(","),
    date: input.date,
    ...(input.staff.mode === "SPECIFIC" ? { staffId: input.staff.staffId } : {}),
  };
  requests.push({ method: "GET", path: "/availability", body: query });
  const availability = await ok("GET", "/availability", { token: customer.token, query });
  // mapAvailabilitySlots: the slot the customer tapped, and its first free technician.
  const slot = availability.slots.find(
    (candidate: any) => candidate.available !== false && localTime(input.branch.timezone, candidate.startAt) === input.time,
  );
  if (!slot?.staffOptions?.[0]?.staffId) throw new Error(`The app would show ${input.time} on ${input.date} as unavailable`);

  // features/booking/api/booking-http.ts `httpFetchQuoteForBranch`: POST /pricing/quotes { branchId, serviceIds }, fresh key.
  const quoteBody = { branchId: input.branch.id, serviceIds };
  requests.push({ method: "POST", path: "/pricing/quotes", body: quoteBody });
  const quote = await ok("POST", "/pricing/quotes", { token: customer.token, body: quoteBody });

  // features/booking/ui/booking-review-screen.tsx `handleSubmit` → booking-http.ts `createAppointment`:
  // POST /appointments under the attempt key `book:<attemptKey>`. expectedTotal is the quote's
  // subtotal (the review screen passes serverQuote.data.subtotal); staffMode only for ANY (Q12);
  // contactPhone: the review screen's draft.contactPhone (the signed-in phone) through
  // normalizeContactPhone; expectedPaymentMethod is not set by the review screen, so JSON drops it.
  const attemptKey = randomUUID();
  const createBody = {
    branchId: input.branch.id,
    staffId: slot.staffOptions[0].staffId,
    ...(input.staff.mode === "ANY" ? { staffMode: "ANY" } : {}),
    serviceIds,
    startsAt: slot.startAt,
    ...(input.note === undefined ? {} : { note: input.note }),
    contactPhone: appContactPhone(customer.phone),
    quoteToken: quote.quoteToken,
    expectedTotal: quote.subtotal,
  };
  requests.push({ method: "POST", path: "/appointments", body: createBody, key: `book:${attemptKey}` });
  const created = await ok("POST", "/appointments", { token: customer.token, body: createBody, key: `book:${attemptKey}` });

  // features/booking/api/booking-http.ts `httpConfirmAppointment`: POST /appointments/{id}/confirmation {},
  // key `confirm:<appointmentId>` (replay-safe), no If-Match.
  const id = created.appointment.id;
  requests.push({ method: "POST", path: `/appointments/${id}/confirmation`, body: {}, key: `confirm:${id}` });
  const confirmed = await ok("POST", `/appointments/${id}/confirmation`, { token: customer.token, body: {}, key: `confirm:${id}` });
  return { id, status: confirmed.status, staffId: confirmed.staffId ?? created.appointment.staffId, startsAt: confirmed.startsAt, total: confirmed.total, requests };
}

/** The wallet claim on the Home promotion strip (account/model/use-loyalty.ts `useClaimCoupon`). */
export async function appClaimCoupon(customer: CustomerLogin, promotionId: string): Promise<{ id: string; status: string }> {
  // features/account/api/loyalty-http.ts `httpClaimCoupon`: POST /me/coupons/{promotion externalKey}/claims {}, fresh key.
  return ok("POST", `/me/coupons/${promotionId}/claims`, { token: customer.token, body: {} });
}

/**
 * The appointment detail screen's benefit picker (features/account/ui/appointment-detail-screen.tsx
 * `saveBenefits`): it reads the visit, the membership balance and the wallet, then
 * replaces the intent with points and/or a wallet coupon.
 */
export async function appSetBenefits(
  customer: CustomerLogin,
  appointmentId: string,
  benefits: { readonly points: number; readonly couponId?: string },
): Promise<any> {
  // features/booking/api/my-appointments-http.ts `httpFetchMyAppointment`: GET /me/appointments/{id} (the version for If-Match).
  const visit = await ok("GET", `/me/appointments/${appointmentId}`, { token: customer.token });
  // features/account/api/loyalty-http.ts `httpFetchMembershipProgress` and `httpFetchMyCoupons` (useMembershipProgress, useMyCoupons).
  await ok("GET", "/me/membership-progress", { token: customer.token });
  await ok("GET", "/me/coupons", { token: customer.token, query: { limit: 100 } });
  // features/booking/api/appointment-benefits-http.ts `httpUpdateBenefitIntent`:
  // PUT /appointments/{id}/benefit-intent { pointRedemptionIntent, couponId? }, If-Match = version, fresh key.
  return ok("PUT", `/appointments/${appointmentId}/benefit-intent`, {
    token: customer.token,
    body: { pointRedemptionIntent: benefits.points, ...(benefits.couponId ? { couponId: benefits.couponId } : {}) },
    ifMatch: visit.version,
  });
}

/** What the app reads after the visit: history, the visit itself, the balance and the ledger. */
export async function appAfterVisit(customer: CustomerLogin, appointmentId: string) {
  // features/booking/api/my-appointments-http.ts `httpFetchMyAppointments` (a bare array) and `httpFetchMyAppointment`.
  const history: any[] = await ok("GET", "/me/appointments", { token: customer.token });
  const visit = await ok("GET", `/me/appointments/${appointmentId}`, { token: customer.token });
  // features/account/api/loyalty-http.ts `httpFetchMembershipProgress` and `httpFetchPointTransactions` (limit 20).
  const membership = await ok("GET", "/me/membership-progress", { token: customer.token });
  const ledger = await ok("GET", "/me/point-transactions", { token: customer.token, query: { limit: 20 } });
  // features/account/api/loyalty-http.ts `httpFetchMyCoupons`.
  const coupons = await ok("GET", "/me/coupons", { token: customer.token, query: { limit: 100 } });
  return { history, visit, membership, ledger: ledger.items as any[], coupons: coupons.items as any[] };
}
