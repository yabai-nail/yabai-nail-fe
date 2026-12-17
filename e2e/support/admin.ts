import type { Locator, Page } from "@playwright/test";

import { customerLogin, freshPhone, ok, type AdminLogin, type CustomerLogin } from "./api";
import { adminText, expect, openAsAdmin } from "./fixtures";
import { one, ownerLogin, sql, type Branch, type Service, type Technician } from "./world";

export type AdminLocale = "vi" | "ja" | "en";

/** Opens a console page already signed in as `login`, on `branch`, in `locale`. */
export async function openConsole(
  page: Page,
  login: AdminLogin,
  path: string,
  options: { branch?: Branch | null; locale?: AdminLocale } = {},
): Promise<void> {
  await openAsAdmin(page, login, { branchId: options.branch?.id, locale: options.locale ?? "vi" });
  await page.goto(path);
}

/** A toast (HeroUI, data-slot=toast) carrying `text`: a refused write (AdminErrorToasts) or a success. */
export function toast(page: Page, text: string): Locator {
  return page.locator("[data-slot=toast]").filter({ hasText: text });
}

/**
 * Picks a day in the console's own month calendar (AdminDateField). The
 * calendar opens on the month of the field's current value (`from`), and its
 * two first buttons step one month back and forward.
 */
export async function pickAdminDate(page: Page, trigger: Locator, from: string, to: string): Promise<void> {
  await trigger.click();
  const dialog = page.getByRole("dialog").last();
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const months = (ty - fy) * 12 + (tm - fm);
  for (let step = 0; step < Math.abs(months); step++) await dialog.getByRole("button").nth(months > 0 ? 1 : 0).click();
  await dialog.getByRole("button", { name: String(td), exact: true }).click();
}

/** Picks a quarter-hour in the console's time list (AdminTimeField). */
export async function pickAdminTime(page: Page, trigger: Locator, time: string): Promise<void> {
  await trigger.click();
  await page.getByRole("dialog").last().getByRole("button", { name: time, exact: true }).click();
}

/** Chooses an option of a console select (AdminSelectField, a HeroUI Select). */
export async function pickAdminOption(page: Page, trigger: Locator, option: string): Promise<void> {
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
  // The popover animates out; wait until it is gone so the next pick does not see two lists with this option.
  await expect(page.getByRole("option", { name: option })).toHaveCount(0);
}

// ---------- bookings seeded through the API ----------

export interface Booking {
  readonly id: string;
  readonly version: number;
  readonly status: string;
}

/** A fresh customer signed in through the phone-challenge door. */
export async function newCustomer(): Promise<CustomerLogin> {
  return customerLogin(freshPhone());
}

/** A customer the salon registered at the branch (CRM), so the branch's lists know them. */
export async function branchCustomer(branch: Branch, displayName: string): Promise<{ id: string; phone: string; displayName: string }> {
  const { token } = await ownerLogin();
  const phone = freshPhone("090");
  const created = await ok("POST", `/admin/branches/${branch.id}/customers`, { token, body: { phone, displayName } });
  return { id: created.id, phone, displayName };
}

/** A counter booking (CONFIRMED) made by the owner, as the console's create form does. */
export async function counterBooking(
  branch: Branch,
  customerId: string,
  tech: Technician,
  service: Service,
  startsAt: Date,
): Promise<Booking> {
  const { token } = await ownerLogin();
  return ok("POST", `/admin/branches/${branch.id}/appointments`, {
    token,
    body: { customerId, staffId: tech.id, serviceIds: [service.id], startsAt: startsAt.toISOString() },
  });
}

/** A customer hold (PENDING_CONFIRMATION), not confirmed. */
export async function heldBooking(branch: Branch, customer: CustomerLogin, tech: Technician, service: Service, startsAt: Date): Promise<Booking> {
  const result = await ok("POST", "/appointments", {
    token: customer.token,
    body: { branchId: branch.id, staffId: tech.id, serviceIds: [service.id], startsAt: startsAt.toISOString() },
  });
  return result.appointment;
}

export async function version(appointmentId: string): Promise<number> {
  return (await one(`SELECT version FROM appointments WHERE id = $1`, [appointmentId])).version;
}

export async function status(appointmentId: string): Promise<string> {
  return (await one(`SELECT status FROM appointments WHERE id = $1`, [appointmentId])).status;
}

/**
 * Makes a hold overdue and has the API expire it, as its own sweep does: the
 * salon appointment list commits overdue holds before answering (BUG-CHECKOUT-1).
 * The calendar read does not, so the console would show the hold as pending
 * until the 30-second job runs.
 */
export async function expireHoldNow(branch: Branch, appointmentId: string): Promise<void> {
  await sql(`UPDATE appointments SET confirmation_deadline = now() - interval '1 minute' WHERE id = $1`, [appointmentId]);
  const { token } = await ownerLogin();
  await ok("GET", `/admin/branches/${branch.id}/appointments`, { token });
  expect(await status(appointmentId)).toBe("EXPIRED");
}

/** Runs a salon transition through the API as the owner (check-in, service-start, …). */
export async function transition(branch: Branch, appointmentId: string, action: string, body: Record<string, unknown> = {}): Promise<void> {
  const { token } = await ownerLogin();
  await ok("POST", `/admin/branches/${branch.id}/appointments/${appointmentId}/${action}`, {
    token,
    body,
    ifMatch: await version(appointmentId),
  });
}

/** Moves a booking (and its claims) back in time: the API has no door for a past start. */
export async function moveStart(appointmentId: string, startsAt: Date): Promise<void> {
  await sql(
    `UPDATE appointments SET ends_at = $2::timestamptz + (ends_at - starts_at), starts_at = $2::timestamptz WHERE id = $1`,
    [appointmentId, startsAt.toISOString()],
  );
  await sql(
    `UPDATE resource_reservations SET occupied_end_at = $2::timestamptz + (occupied_end_at - starts_at), starts_at = $2::timestamptz WHERE appointment_id = $1`,
    [appointmentId, startsAt.toISOString()],
  );
}

export const apptText = (locale: AdminLocale, key: string, values: Record<string, string | number> = {}) =>
  adminText(locale, `admin.appointments.${key}`, values);

export const apiErrorText = (locale: AdminLocale, code: string) => adminText(locale, `admin.apiErrors.${code}`);

/** The detail panel of the selected appointment. */
export function detailPanel(page: Page, locale: AdminLocale): Locator {
  return page.getByRole("complementary", { name: apptText(locale, "regionDetail") });
}

export async function expectNoRawApiMessage(page: Page): Promise<void> {
  // The API's own messages are unaccented Vietnamese sentences such as "Khong the …".
  await expect(page.getByText(/\b(Khong|khong|Ban khong|Lich hen|Nhan vien|Gia da)\b[^.]*\./)).toHaveCount(0);
}

/**
 * A visit taken through the salon's whole flow by API, ending paid in cash
 * (COMPLETED): counter booking, optional points the customer chose to redeem,
 * check-in, service start and completion, capture.
 */
export async function paidVisit(
  branch: Branch,
  customer: { id: string; token?: string },
  tech: Technician,
  service: Service,
  startsAt: Date,
  options: { givePoints?: number; redeemPoints?: number } = {},
): Promise<{ id: string; paymentId: string; amount: number }> {
  const booking = await counterBooking(branch, customer.id, tech, service, startsAt);
  if (options.givePoints) await givePoints(branch, customer.id, options.givePoints);
  if (options.redeemPoints) {
    await ok("PUT", `/appointments/${booking.id}/benefit-intent`, {
      token: customer.token,
      body: { couponId: null, pointRedemptionIntent: options.redeemPoints },
      ifMatch: await version(booking.id),
    });
  }
  for (const step of ["check-in", "service-start", "service-completion"]) await transition(branch, booking.id, step);
  const { token } = await ownerLogin();
  const total = (await one(`SELECT total FROM appointments WHERE id = $1`, [booking.id])).total;
  const capture = await ok("POST", `/admin/branches/${branch.id}/appointments/${booking.id}/payments`, {
    token,
    body: { method: "CASH", cashTendered: total },
    ifMatch: await version(booking.id),
  });
  expect(await status(booking.id)).toBe("COMPLETED");
  return { id: booking.id, paymentId: capture.payment.id, amount: capture.payment.amount };
}

/** Gives a customer of the branch points through the console's adjustment door. */
export async function givePoints(branch: Branch, customerId: string, points: number): Promise<void> {
  const { token } = await ownerLogin();
  const benefits = await ok("GET", `/admin/branches/${branch.id}/customers/${customerId}/benefits`, { token });
  await ok("POST", `/admin/branches/${branch.id}/customers/${customerId}/point-adjustments`, {
    token,
    body: { pointsSigned: points, reasonCode: "E2E_SEED" },
    ifMatch: benefits.version,
  });
}
