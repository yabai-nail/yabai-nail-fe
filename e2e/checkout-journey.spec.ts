import type { Locator, Page } from "@playwright/test";

import { freshPhone, ok, type AdminLogin, type CustomerLogin } from "./support/api";
import { appAfterVisit, appBook, appClaimCoupon, appSetBenefits, appSetName, appSignIn, type AppBooking } from "./support/app";
import { apiErrorText, apptText, detailPanel, expectNoRawApiMessage, givePoints, openConsole, paidVisit, status, toast, transition, version } from "./support/admin";
import { adminText, expect, guardContext, knownFailure, test } from "./support/fixtures";
import { bookingUrl, fillContact, pickDate, signInOnSite, slotButton, submitButton } from "./support/site";
import {
  addDays,
  appointmentRow,
  localDate,
  localInstant,
  one,
  ownerLogin,
  RUN,
  seedAdminAccount,
  seedBranch,
  seedService,
  seedShift,
  seedTechnician,
  sql,
  staffOfAccount,
  type Branch,
  type Service,
  type Technician,
} from "./support/world";

/**
 * Checkout journey, full stack: a visit the customer's mobile app books is
 * taken through the console's Appointments and checkout screens to paid, and
 * every screen and the app are read back. The booking is made with the app's
 * own requests (support/app.ts names the mobile file and function each one
 * mirrors); everything the salon does is done in the console UI, and each
 * click is paired with the row it left.
 *
 * Decisions and contracts: Q1 (an APP sales report per paid visit), Q7 (coupons
 * come from the app, reception does not attach them), Q12 (staffMode ANY), Q13
 * (no payment-method picker in the app), C7 (expectedTotal + quoteToken),
 * CLIENT-19 (API refusals in the reader's language), BUG-CHECKOUT-5 (phone
 * masked for non-OWNER).
 */

const TZ = "Asia/Ho_Chi_Minh";
const L = "en" as const;
const yen = (amount: number) => `¥${amount.toLocaleString("de-DE")}`;
const payText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.payments.${key}`, values);
const statusText = (key: string) => adminText(L, `admin.appointmentStatus.${key}`);
const methodText = (method: "cash" | "paypay" | "visa", locale: "en" | "ja" | "vi" = L) => adminText(locale, `admin.paymentMethod.${method}`);

interface Shop {
  readonly branch: Branch;
  readonly service: Service;
  readonly tech: Technician;
  readonly tomorrow: string;
}

/** A branch of its own with one technician working all of tomorrow, commission set as the salon would. */
async function shop(label: string, price = 6000): Promise<Shop> {
  const branch = await seedBranch(label, TZ);
  const service = await seedService(label, price, 60);
  const tech = await seedTechnician(branch, `Tech ${label}`, [service.id]);
  const tomorrow = addDays(localDate(TZ), 1);
  await seedShift(tech, tomorrow, "00:00", "23:45");
  await compensation(tech);
  return { branch, service, tech, tomorrow };
}

async function compensation(tech: Technician): Promise<void> {
  const { token } = await ownerLogin();
  await ok("PUT", `/admin/staff/${tech.id}/compensation`, {
    token,
    body: { baseSalary: 0, commissionRate: 50, appCommissionRate: 50, effectiveFrom: localDate(TZ) },
    ifMatch: 0,
  });
}

/** A customer signed in on the app, with the name they gave on the profile screen. */
async function appCustomer(label: string): Promise<{ login: CustomerLogin; name: string }> {
  const login = await appSignIn(freshPhone());
  const name = `App ${label} ${login.phone.slice(-4)}`;
  await appSetName(login, name);
  return { login, name };
}

/** Check-in, start and completion through the API as the owner: set-up for tests whose subject is the checkout. */
async function toAwaitingPayment(branch: Branch, appointmentId: string): Promise<void> {
  for (const step of ["check-in", "service-start", "service-completion"]) await transition(branch, appointmentId, step);
  expect(await status(appointmentId)).toBe("AWAITING_PAYMENT");
}

async function openCheckout(page: Page, login: AdminLogin, branch: Branch, appointmentId: string): Promise<void> {
  await openConsole(page, login, `/admin/payments?appointmentId=${appointmentId}`, { branch, locale: L });
  await expect(page.getByRole("heading", { name: payText("summary.heading"), exact: true })).toBeVisible();
}

/** The value of a checkout summary line (a <dt> label and its <dd>). */
function line(scope: Page | Locator, label: string): Locator {
  return scope.getByText(label, { exact: true }).locator("xpath=following-sibling::dd[1]");
}

async function chooseMethod(page: Page, method: "cash" | "paypay" | "visa"): Promise<void> {
  await page.getByRole("radiogroup", { name: payText("methodPicker.label") }).getByText(methodText(method), { exact: true }).click();
}

function confirmButton(page: Page): Locator {
  return page.getByRole("button", { name: payText("summary.confirm") });
}

function confirmDialog(page: Page): Locator {
  return page.locator('[role="alertdialog"], [role="dialog"]').filter({ hasText: payText("confirm.title") });
}

function capture(page: Page, appointmentId: string) {
  return page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/appointments/${appointmentId}/payments`));
}

/** The review prompt MANAGER and OWNER get after a payment; STAFF has no review.create. */
async function skipReview(page: Page): Promise<void> {
  const review = page.getByRole("dialog", { name: payText("review.title") });
  await expect(review).toBeVisible();
  await review.getByRole("button", { name: payText("review.skip") }).click();
  await expect(review).toHaveCount(0);
}

async function paymentsOf(appointmentId: string): Promise<any[]> {
  return sql(
    `SELECT id::text AS id, kind, method, amount, cash_tendered, cash_change, status FROM payments WHERE appointment_id = $1 ORDER BY created_at`,
    [appointmentId],
  );
}

/** The payment rows without their ids, for tests that do not hold the payment id. */
async function paymentFacts(appointmentId: string): Promise<any[]> {
  return sql(
    `SELECT kind, method, amount, cash_tendered, cash_change, status FROM payments WHERE appointment_id = $1 ORDER BY created_at`,
    [appointmentId],
  );
}

async function ledgerOf(appointmentId: string): Promise<any[]> {
  const rows = await sql(`SELECT type, points_signed, balance_after, business_reference FROM point_transactions WHERE appointment_id = $1`, [appointmentId]);
  return rows.sort((a: any, b: any) => a.type.localeCompare(b.type));
}

async function balanceOf(userId: string): Promise<number> {
  return (await one(`SELECT point_balance FROM user_accounts WHERE id = $1`, [userId])).point_balance;
}

/** The figure under a KPI label on the dashboard overview (the KPI row comes before the charts). */
function kpi(page: Page, label: string): Locator {
  return page.getByText(label, { exact: true }).locator("xpath=following-sibling::p[1]").first();
}

/** The app's own booking: availability → quote → create (ANY, expectedTotal, quoteToken) → confirmation. */
function expectAppRequests(booking: AppBooking, s: Shop): void {
  expect(booking.requests.map((r) => `${r.method} ${r.path.replace(booking.id, ":id")}`)).toEqual([
    "GET /availability",
    "POST /pricing/quotes",
    "POST /appointments",
    "POST /appointments/:id/confirmation",
  ]);
  const create = booking.requests[2].body as Record<string, unknown>;
  expect(Object.keys(create).sort()).toEqual(
    ["branchId", "contactPhone", "expectedTotal", "note", "quoteToken", "serviceIds", "staffId", "staffMode", "startsAt"].sort(),
  );
  expect(create).toMatchObject({ branchId: s.branch.id, staffMode: "ANY", serviceIds: [s.service.id], expectedTotal: s.service.price });
  expect(booking.requests[2].key).toMatch(/^book:/);
  expect(booking.requests[3].key).toBe(`confirm:${booking.id}`);
}

test.describe("app-booked visit → console → paid (main journey)", () => {
  test("MANAGER: the app's booking is in Appointments; check-in, start and complete each show and store their status; points + cash pays it; payments, operations, receipt, APP report, overview and the app all agree", async ({ page }) => {
    test.setTimeout(240_000);
    const s = await shop("cojourney");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager cojourney");
    const { login: customer, name } = await appCustomer("journey");
    // The salon has given this customer 2,000 points before (console point adjustment).
    await givePoints(s.branch, customer.userId, 2000);

    // ---- the app: book tomorrow 10:00 with any technician, then redeem 1,000 points on the visit ----
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" }, note: "App note cojourney" });
    expectAppRequests(booking, s);
    expect(booking).toMatchObject({ status: "CONFIRMED", staffId: s.tech.id, total: 6000 });
    await appSetBenefits(customer, booking.id, { points: 1000 });
    expect(await appointmentRow(booking.id)).toMatchObject({
      status: "CONFIRMED",
      staff_id: s.tech.id,
      total: 6000,
      point_redemption_intent: 1000,
      discount: 1000,
      coupon_id: null,
      expected_payment_method: null,
      note: "App note cojourney",
    });
    const start = localInstant(TZ, s.tomorrow, "10:00").toISOString();
    expect(new Date((await appointmentRow(booking.id)).starts_at).toISOString()).toBe(start);

    // ---- Appointments: list, calendar and detail (MANAGER) ----
    await openConsole(page, await manager.login(), `/admin/appointments?id=${booking.id}`, { branch: s.branch, locale: L });
    const panel = detailPanel(page, L);
    await expect(panel.getByRole("heading", { name })).toBeVisible();
    await expect(panel).toContainText(s.service.name);
    await expect(panel).toContainText(s.tech.displayName);
    await expect(panel).toContainText(apptText(L, "detail.timeValue", { start: "10:00", end: "11:00", minutes: 60 }));
    await expect(panel).toContainText(s.tomorrow.split("-").reverse().join("/"));
    await expect(panel).toContainText("App note cojourney");
    await expect(panel.getByText(statusText("CONFIRMED"), { exact: true })).toBeVisible();
    const listRow = page.getByRole("list", { name: apptText(L, "list.ariaLabel") }).getByRole("listitem").filter({ hasText: name });
    await expect(listRow).toContainText("10:00 – 11:00");
    await expect(listRow).toContainText(s.service.name);
    await expect(listRow).toContainText(statusText("CONFIRMED"));
    await expect(page.getByRole("button", { name: `${name}, ${s.service.name}, 10:00 - 11:00, ${statusText("CONFIRMED")}` })).toBeVisible();

    // ---- check in → start → complete: the UI label and the stored status after each click ----
    const { token: ownerToken } = await ownerLogin();
    const steps: Array<[string, string, string]> = [
      ["lifecycle.checkIn", "check-in", "CHECKED_IN"],
      ["lifecycle.serviceStart", "service-start", "IN_SERVICE"],
      ["lifecycle.serviceComplete", "service-completion", "AWAITING_PAYMENT"],
    ];
    for (const [key, path, next] of steps) {
      await test.step(`${apptText(L, key)} → ${next}`, async () => {
        const before = await version(booking.id);
        const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/appointments/${booking.id}/${path}`));
        await panel.getByRole("button", { name: apptText(L, key), exact: true }).click();
        expect((await answered).status()).toBeLessThan(300);
        await expect(panel.getByText(statusText(next), { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: `${name}, ${s.service.name}, 10:00 - 11:00, ${statusText(next)}` })).toBeVisible();
        expect(await status(booking.id)).toBe(next);
        expect(await version(booking.id)).toBe(before + 1);
        expect((await ok("GET", `/admin/branches/${s.branch.id}/appointments/${booking.id}`, { token: ownerToken })).status).toBe(next);
      });
    }
    // The overview of the visit's service day before the payment: nothing earned yet (the branch is new).
    const overviewQuery = { period: "MONTH", date: s.tomorrow };
    const overviewBefore = await ok("GET", `/admin/branches/${s.branch.id}/overview`, { token: ownerToken, query: overviewQuery });
    expect(overviewBefore.kpi).toMatchObject({ revenue: 0, completedCount: 0 });

    // ---- checkout: points prefilled from the app's intent, cash tendered, change ----
    // The cashier comes back to the visit to take the money: the screen is opened again
    // (pressing Take payment straight after Complete service is FINDING E3-CO-5, below).
    await page.reload();
    await expect(panel.getByText(statusText("AWAITING_PAYMENT"), { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: apptText(L, "detail.pay") }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/payments\\?appointmentId=${booking.id}`));
    await expect(page.getByRole("heading", { name: payText("summary.heading"), exact: true })).toBeVisible();
    await expect(page.getByText(payText("summary.pointsAvailable", { points: "2,000" }))).toBeVisible();
    await expect(page.locator("#use-customer-points")).toBeChecked();
    await expect(page.locator("#points-requested")).toHaveValue("1000");
    await expect(line(page, payText("summary.subtotal"))).toHaveText(yen(6000));
    await expect(line(page, payText("summary.pointsDiscount"))).toHaveText(`-${yen(1000)}`);
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(5000));
    await expect(page.getByText(payText("grandTotalLabel"), { exact: true }).locator("xpath=following-sibling::strong[1]")).toHaveText(yen(5000));

    await chooseMethod(page, "cash");
    const tendered = page.locator("#cash-tendered");
    await tendered.fill("3000");
    await expect(page.locator("#cash-tender-feedback")).toHaveText(payText("state.cashTenderedInsufficient"));
    await expect(confirmButton(page)).toBeDisabled();
    await tendered.fill("10000");
    await expect(page.locator("#cash-tender-feedback")).toHaveText(payText("confirm.cashChange", { amount: yen(5000) }));
    await expect(confirmButton(page)).toBeEnabled();

    const versionBeforePay = await version(booking.id);
    await confirmButton(page).click();
    const dialog = confirmDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(yen(5000));
    await expect(line(dialog, payText("confirm.method"))).toHaveText(methodText("cash"));
    await expect(line(dialog, payText("confirm.tenderedLabel"))).toHaveText(yen(10000));
    await expect(line(dialog, payText("confirm.cashChangeLabel"))).toHaveText(yen(5000));
    const quoted = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/appointments/${booking.id}/payment-quotes`));
    const paid = capture(page, booking.id);
    await dialog.getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const quote = await (await quoted).json();
    expect(quote.data).toMatchObject({ subtotal: 6000, requestedPoints: 1000, acceptedPoints: 1000, pointBalance: 2000, amountDue: 5000 });
    const answer = await paid;
    expect(answer.status()).toBe(201);
    const payment = (await answer.json()).data.payment;
    expect(answer.request().postDataJSON()).toMatchObject({ method: "CASH", cashTendered: 10000, pointsRequested: 1000 });
    expect(answer.request().headers()["if-match"]).toBe(String(versionBeforePay));
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    await skipReview(page);
    await expect(page.getByRole("status").filter({ hasText: payText("cashResult", { tendered: yen(10000), change: yen(5000) }) })).toBeVisible();
    await expect(page.getByRole("button", { name: payText("summary.paid") })).toBeDisabled();
    await expect(page.getByText(payText("summary.pointsAvailable", { points: "1,050" }))).toBeVisible();

    // ---- the state the payment left ----
    const row = await appointmentRow(booking.id);
    expect(row).toMatchObject({ status: "COMPLETED", total: 6000, point_redemption_intent: 1000, discount: 1000 });
    expect(row.completed_at).not.toBeNull();
    expect(row.version).toBe(versionBeforePay + 1);
    expect(await paymentsOf(booking.id)).toEqual([
      { id: payment.id, kind: "CAPTURE", method: "CASH", amount: 5000, cash_tendered: 10000, cash_change: 5000, status: "SUCCEEDED" },
    ]);
    expect(await ledgerOf(booking.id)).toEqual([
      { type: "EARN", points_signed: 50, balance_after: 1050, business_reference: `payment:${payment.id}:earn` },
      { type: "REDEEM", points_signed: -1000, balance_after: 1000, business_reference: `payment:${payment.id}:redeem` },
    ]);
    expect(await balanceOf(customer.userId)).toBe(1050);
    const report = await one(`SELECT platform, status, course_price, gross_amount, payment_method, appointment_id, payment_id::text AS payment_id, staff_id, reported_by_account_id FROM sales_reports WHERE payment_id = $1`, [payment.id]);
    expect(report).toMatchObject({ platform: "APP", status: "PENDING", course_price: 5000, gross_amount: 5000, payment_method: "CASH", appointment_id: booking.id, staff_id: s.tech.id, reported_by_account_id: null });

    // ---- receipt preview ----
    await page.getByRole("button", { name: payText("summary.preview") }).click();
    const receipt = page.getByRole("dialog", { name: payText("invoice.title") });
    await expect(receipt.getByText(s.branch.name)).toBeVisible();
    await expect(receipt.getByText(payText("invoice.statusPaid"), { exact: true })).toBeVisible();
    await expect(receipt.getByRole("listitem").filter({ hasText: s.service.name })).toContainText(yen(6000));
    await expect(line(receipt, payText("invoice.subtotal"))).toHaveText(yen(6000));
    await expect(line(receipt, payText("invoice.pointsDiscount"))).toHaveText(`-${yen(1000)}`);
    await expect(line(receipt, payText("invoice.total"))).toHaveText(yen(5000));
    await expect(receipt).toContainText(`Method: ${methodText("cash")}`);
    await expect(line(receipt, payText("invoice.transactionId"))).toHaveText(payment.id);
    await expect(line(receipt, payText("confirm.tenderedLabel"))).toHaveText(yen(10000));
    await expect(line(receipt, payText("confirm.cashChangeLabel"))).toHaveText(yen(5000));
    await receipt.getByRole("button", { name: payText("invoice.close"), exact: true }).last().click();

    // ---- Payments history and its detail ----
    await page.goto("/admin/payments");
    const historyRow = page.getByRole("row").filter({ hasText: name });
    await expect(historyRow).toContainText(s.service.name);
    await expect(historyRow).toContainText(yen(5000));
    await expect(historyRow).toContainText(payText("history.paid"));
    await historyRow.getByRole("button", { name: payText("history.viewDetail") }).click();
    const detail = page.getByRole("dialog", { name: payText("history.detailTitle") });
    await expect(line(detail, payText("history.serviceSubtotal"))).toHaveText(yen(6000));
    await expect(line(detail, payText("history.totalPaid"))).toHaveText(yen(5000));
    await expect(detail.getByText(payText("history.pointsRedeemed"), { exact: true }).locator("xpath=following-sibling::strong[1]")).toHaveText("1000");
    await expect(detail.getByText(payText("history.pointsEarned"), { exact: true }).locator("xpath=following-sibling::strong[1]")).toHaveText("+50");
    await expect(detail.getByText(payText("history.cashTendered"), { exact: true }).locator("xpath=following-sibling::strong[1]")).toHaveText(yen(10000));
    await expect(detail.getByText(payText("history.cashChange"), { exact: true }).locator("xpath=following-sibling::strong[1]")).toHaveText(yen(5000));
    await expect(detail).toContainText(payment.id);
    await detail.getByRole("button", { name: payText("history.close"), exact: true }).last().click();

    // ---- Operations: the paid visit is offered for a refund, at the amount paid ----
    await page.goto("/admin/operations");
    const refundCard = page.locator("div.grid > *").filter({ has: page.getByRole("heading", { name: adminText(L, "admin.operations.refund.heading"), exact: true }) }).first();
    await refundCard.getByRole("button", { name }).click();
    await expect(refundCard.getByRole("button", { name: yen(5000) })).toBeVisible();

    // ---- the automatic APP sales report: listed, read-only ----
    await page.goto("/admin/sales-reports");
    const reportRow = page.getByRole("row").filter({ hasText: s.tech.displayName }).filter({ hasText: yen(5000) });
    await expect(reportRow).toContainText(adminText(L, "admin.salesReports.automaticReport"));
    await expect(reportRow).toContainText(adminText(L, "admin.salesReports.status.PENDING"));
    await expect(reportRow.getByRole("button", { name: adminText(L, "admin.salesReports.actions.edit") })).toHaveCount(0);
    await expect(reportRow.getByRole("button", { name: adminText(L, "admin.salesReports.actionDelete") })).toHaveCount(0);

    // ---- the overview counts the visit on its service day (tomorrow) ----
    const overview = await ok("GET", `/admin/branches/${s.branch.id}/overview`, { token: ownerToken, query: overviewQuery });
    expect(overview.kpi).toMatchObject({ revenue: 5000, completedCount: 1, averageTicket: 5000 });
    if (s.tomorrow.slice(0, 7) === localDate(TZ).slice(0, 7)) {
      await page.goto("/admin");
      await expect(kpi(page, adminText(L, "admin.dashboard.overview.kpi.revenue"))).toHaveText(yen(5000));
      await expect(kpi(page, adminText(L, "admin.dashboard.overview.kpi.completed"))).toHaveText("1");
      await expect(kpi(page, adminText(L, "admin.dashboard.overview.kpi.averageTicket"))).toHaveText(yen(5000));
    } else {
      test.info().annotations.push({ type: "skipped", description: "tomorrow is next month: the console overview cannot step into a future month" });
    }

    // ---- the app: the visit is done, the balance and the ledger moved ----
    const app = await appAfterVisit(customer, booking.id);
    expect(app.visit.status).toBe("COMPLETED");
    expect(app.history.find((item: any) => item.id === booking.id)?.status).toBe("COMPLETED");
    expect(app.membership.availablePoints).toBe(1050);
    expect(app.ledger.filter((item) => item.appointmentId === booking.id).map((item) => [item.type, item.pointsSigned, item.balanceAfter]).sort()).toEqual([
      ["EARN", 50, 1050],
      ["REDEEM", -1000, 1000],
    ]);
  });

  test("the assigned STAFF login checks in, starts, completes and takes points + cash for its own app booking", async ({ page }) => {
    test.setTimeout(150_000);
    const s = await shop("costaff");
    const account = await seedAdminAccount("STAFF", s.branch, "Staff costaff");
    const me = await staffOfAccount(account.id);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [me.id, [s.service.id]]);
    await seedShift(me, s.tomorrow, "00:00", "23:45");
    await compensation(me);
    const { login: customer, name } = await appCustomer("staff");
    await givePoints(s.branch, customer.userId, 2000);
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "11:00", staff: { mode: "SPECIFIC", staffId: me.id } });
    expect(booking.staffId).toBe(me.id);
    expect(booking.requests[2].body).not.toHaveProperty("staffMode");
    await appSetBenefits(customer, booking.id, { points: 1000 });

    await openConsole(page, await account.login(), `/admin/appointments?id=${booking.id}`, { branch: s.branch, locale: L });
    const panel = detailPanel(page, L);
    await expect(panel.getByRole("heading", { name })).toBeVisible();
    await expect(panel).toContainText(me.displayName);
    for (const [key, next] of [["lifecycle.checkIn", "CHECKED_IN"], ["lifecycle.serviceStart", "IN_SERVICE"], ["lifecycle.serviceComplete", "AWAITING_PAYMENT"]] as const) {
      await panel.getByRole("button", { name: apptText(L, key), exact: true }).click();
      await expect(panel.getByText(statusText(next), { exact: true })).toBeVisible();
      expect(await status(booking.id)).toBe(next);
    }

    await page.reload();
    await expect(panel.getByText(statusText("AWAITING_PAYMENT"), { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: apptText(L, "detail.pay") }).click();
    await expect(page.getByRole("heading", { name: payText("summary.heading"), exact: true })).toBeVisible();
    await expect(page.locator("#points-requested")).toHaveValue("1000");
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(5000));
    await chooseMethod(page, "cash");
    await page.locator("#cash-tendered").fill("5000");
    await expect(page.locator("#cash-tender-feedback")).toHaveText(payText("confirm.cashChange", { amount: yen(0) }));
    await confirmButton(page).click();
    const paid = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    expect((await paid).status()).toBe(201);
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    await expect(page.getByRole("button", { name: payText("summary.paid") })).toBeDisabled();
    await expect(page.getByRole("dialog", { name: payText("review.title") })).toHaveCount(0);

    expect(await status(booking.id)).toBe("COMPLETED");
    expect(await paymentFacts(booking.id)).toEqual([
      { kind: "CAPTURE", method: "CASH", amount: 5000, cash_tendered: 5000, cash_change: 0, status: "SUCCEEDED" },
    ]);
    expect((await ledgerOf(booking.id)).map((entry) => [entry.type, entry.points_signed])).toEqual([["EARN", 50], ["REDEEM", -1000]]);
    expect(await balanceOf(customer.userId)).toBe(1050);
    expect(await one(`SELECT platform, staff_id, course_price FROM sales_reports WHERE appointment_id = $1`, [booking.id])).toEqual({ platform: "APP", staff_id: me.id, course_price: 5000 });
  });

  // FINDING E3-CO-5: Take payment pressed right after Complete service opens a checkout that still reads the visit as before.
  test("Take payment pressed right after Complete service opens a checkout that can take the payment", async ({ page }) => {
    const s = await shop("coquick");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager coquick");
    const { login: customer, name } = await appCustomer("quick");
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
    await transition(s.branch, booking.id, "check-in");
    await transition(s.branch, booking.id, "service-start");
    await openConsole(page, await manager.login(), `/admin/appointments?id=${booking.id}`, { branch: s.branch, locale: L });
    const panel = detailPanel(page, L);
    await expect(panel.getByRole("heading", { name })).toBeVisible();
    await panel.getByRole("button", { name: apptText(L, "lifecycle.serviceComplete"), exact: true }).click();
    await expect(panel.getByText(statusText("AWAITING_PAYMENT"), { exact: true })).toBeVisible();
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");
    await panel.getByRole("button", { name: apptText(L, "detail.pay") }).click();
    await expect(page.getByRole("heading", { name: payText("summary.heading"), exact: true })).toBeVisible();
    knownFailure("FINDING E3-CO-5: the checkout reuses the appointment read before Complete service (SWR dedupe), so it shows the old status and every payment control is disabled until a reload");
    await expect(page.getByRole("radiogroup", { name: payText("methodPicker.label") }).getByRole("radio", { name: methodText("cash") })).toBeEnabled({ timeout: 5_000 });
  });

  // FINDING E3-CO-1: the Appointments screen shows neither the price nor the benefit the customer chose.
  test("the Appointments detail names the visit's price and the points the customer chose to redeem", async ({ page }) => {
    const s = await shop("coprice");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager coprice");
    const { login: customer, name } = await appCustomer("price");
    await givePoints(s.branch, customer.userId, 2000);
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
    await appSetBenefits(customer, booking.id, { points: 1000 });
    expect(await appointmentRow(booking.id)).toMatchObject({ total: 6000, point_redemption_intent: 1000 });
    await openConsole(page, await manager.login(), `/admin/appointments?id=${booking.id}`, { branch: s.branch, locale: L });
    const panel = detailPanel(page, L);
    await expect(panel.getByRole("heading", { name })).toBeVisible();
    knownFailure("FINDING E3-CO-1: no price and no pending points/coupon anywhere on the Appointments screen");
    await expect(panel).toContainText(yen(6000), { timeout: 3_000 });
    await expect(panel).toContainText(/1[.,]000/, { timeout: 3_000 });
  });
});

test.describe("checkout variants", () => {
  test("coupon + cash: the coupon the customer claimed in the app is applied at checkout and is USED after payment", async ({ page }) => {
    const s = await shop("cocoupon");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager cocoupon");
    const { token: ownerToken } = await ownerLogin();
    const promotion = await ok("POST", "/admin/promotions", {
      token: ownerToken,
      body: {
        code: `E2E-CO-${RUN}-${Date.now() % 100000}`.toUpperCase(),
        nameVi: "E2E coupon 1000",
        type: "FIXED",
        value: 1000,
        startAt: new Date(Date.now() - 3_600_000).toISOString(),
        endAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        status: "ACTIVE",
        issuanceLimit: 10,
        branchIds: [s.branch.id],
      },
    });
    const { login: customer, name } = await appCustomer("coupon");
    const wallet = await appClaimCoupon(customer, promotion.id);
    expect(wallet.status).toBe("AVAILABLE");
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
    await appSetBenefits(customer, booking.id, { points: 0, couponId: wallet.id });
    expect(await appointmentRow(booking.id)).toMatchObject({ coupon_id: wallet.id, discount: 1000, point_redemption_intent: 0 });
    await toAwaitingPayment(s.branch, booking.id);

    await openCheckout(page, await manager.login(), s.branch, booking.id);
    await expect(page.getByText(name).first()).toBeVisible();
    await expect(line(page, payText("summary.benefitDiscount"))).toHaveText(`-${yen(1000)}`);
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(5000));
    await expect(page.locator("#use-customer-points")).not.toBeChecked();
    await chooseMethod(page, "cash");
    await page.locator("#cash-tendered").fill("5000");
    await confirmButton(page).click();
    const paid = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const answer = await paid;
    expect(answer.status()).toBe(201);
    const payment = (await answer.json()).data.payment;
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    await skipReview(page);

    expect(await status(booking.id)).toBe("COMPLETED");
    expect(await paymentFacts(booking.id)).toEqual([
      { kind: "CAPTURE", method: "CASH", amount: 5000, cash_tendered: 5000, cash_change: 0, status: "SUCCEEDED" },
    ]);
    const coupon = await one(`SELECT status, consumed_at, payment_id::text AS payment_id FROM customer_coupons WHERE id = $1`, [wallet.id]);
    expect(coupon).toMatchObject({ status: "USED", payment_id: payment.id });
    expect(coupon.consumed_at).not.toBeNull();
    // No points were redeemed: only the earn on ¥5,000.
    expect((await ledgerOf(booking.id)).map((entry) => [entry.type, entry.points_signed])).toEqual([["EARN", 50]]);
    const app = await appAfterVisit(customer, booking.id);
    expect(app.coupons.find((item: any) => item.id === wallet.id)?.status).toBe("USED");
    expect(app.visit.status).toBe("COMPLETED");
  });

  test("web-booked: a visit booked on the customer site is checked in, served and paid in the console", async ({ page }) => {
    test.setTimeout(150_000);
    const s = await shop("coweb", 5000);
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager coweb");
    // The site, as site-booking.spec books: sign in by OTP in the page, pick tomorrow 10:00, contact, submit.
    await page.goto(bookingUrl("vi", s.branch.id, s.service.id));
    const phone = freshPhone();
    await signInOnSite(page, "vi", phone);
    await pickDate(page, "vi", s.tomorrow);
    await slotButton(page, "vi", "10:00").click();
    await fillContact(page, "vi", "Khach Web Checkout", phone);
    const created = page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/v1\/appointments$/.test(r.url()));
    await submitButton(page, "vi").click();
    const id: string = (await (await created).json()).data.appointment.id;
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    expect(await appointmentRow(id)).toMatchObject({ status: "CONFIRMED", staff_id: s.tech.id, total: 5000 });

    await openConsole(page, await manager.login(), `/admin/appointments?id=${id}`, { branch: s.branch, locale: L });
    const panel = detailPanel(page, L);
    await expect(panel).toContainText(s.service.name);
    for (const [key, next] of [["lifecycle.checkIn", "CHECKED_IN"], ["lifecycle.serviceStart", "IN_SERVICE"], ["lifecycle.serviceComplete", "AWAITING_PAYMENT"]] as const) {
      await panel.getByRole("button", { name: apptText(L, key), exact: true }).click();
      await expect(panel.getByText(statusText(next), { exact: true })).toBeVisible();
      expect(await status(id)).toBe(next);
    }
    await page.reload();
    await expect(panel.getByText(statusText("AWAITING_PAYMENT"), { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: apptText(L, "detail.pay") }).click();
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(5000));
    await chooseMethod(page, "cash");
    await page.locator("#cash-tendered").fill("6000");
    await confirmButton(page).click();
    const paid = capture(page, id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const payment = (await (await paid).json()).data.payment;
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    await skipReview(page);
    await expect(page.getByRole("status").filter({ hasText: payText("cashResult", { tendered: yen(6000), change: yen(1000) }) })).toBeVisible();

    expect(await status(id)).toBe("COMPLETED");
    expect(await paymentFacts(id)).toEqual([
      { kind: "CAPTURE", method: "CASH", amount: 5000, cash_tendered: 6000, cash_change: 1000, status: "SUCCEEDED" },
    ]);
    expect(await one(`SELECT platform, course_price, payment_method FROM sales_reports WHERE payment_id = $1`, [payment.id])).toEqual({ platform: "APP", course_price: 5000, payment_method: "CASH" });
    expect((await ledgerOf(id)).map((entry) => [entry.type, entry.points_signed])).toEqual([["EARN", 50]]);
  });

  for (const [method, stored] of [["paypay", "PAYPAY"], ["visa", "VISA"]] as const) {
    test(`${methodText(method)}: the amount received must equal the amount due, and the payment is stored as ${stored}`, async ({ page }) => {
      const s = await shop(`co${method}`);
      const manager = await seedAdminAccount("MANAGER", s.branch, `Manager co${method}`);
      const { login: customer } = await appCustomer(method);
      const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
      await toAwaitingPayment(s.branch, booking.id);

      await openCheckout(page, await manager.login(), s.branch, booking.id);
      await chooseMethod(page, method);
      await expect(page.locator("#cash-tendered")).toHaveCount(0);
      const received = page.locator("#amount-received");
      await received.fill("5999");
      await expect(page.locator("#amount-received-feedback")).toHaveText(payText("state.amountReceivedMismatch", { amount: yen(6000) }));
      await expect(confirmButton(page)).toBeDisabled();
      await received.fill("6000");
      await expect(page.locator("#amount-received-feedback")).toHaveText(payText("confirm.amountReceivedMatches", { amount: yen(6000) }));
      await confirmButton(page).click();
      const dialog = confirmDialog(page);
      await expect(line(dialog, payText("confirm.method"))).toHaveText(methodText(method));
      await expect(line(dialog, payText("confirm.amountReceivedResult"))).toHaveText(yen(6000));
      const paid = capture(page, booking.id);
      await dialog.getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
      const answer = await paid;
      expect(answer.status()).toBe(201);
      expect(answer.request().postDataJSON()).toMatchObject({ method: stored, amountReceived: 6000 });
      await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
      await skipReview(page);

      expect(await paymentFacts(booking.id)).toEqual([
        { kind: "CAPTURE", method: stored, amount: 6000, cash_tendered: null, cash_change: null, status: "SUCCEEDED" },
      ]);
      expect(await status(booking.id)).toBe("COMPLETED");
      expect((await one(`SELECT payment_method FROM sales_reports WHERE appointment_id = $1`, [booking.id])).payment_method).toBe(stored);
      await page.getByRole("button", { name: payText("summary.preview") }).click();
      await expect(page.getByRole("dialog", { name: payText("invoice.title") })).toContainText(`Method: ${methodText(method)}`);
    });
  }

  // FINDING E3-CO-4: Payment history prints the API's method enum.
  test("payment history names the method in the reader's language (ja)", async ({ page }) => {
    const s = await shop("cohistory");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager cohistory");
    const { login: customer, name } = await appCustomer("history");
    await paidVisit(s.branch, { id: customer.userId, token: customer.token }, s.tech, s.service, localInstant(TZ, s.tomorrow, "10:00"));
    await openConsole(page, await manager.login(), "/admin/payments", { branch: s.branch, locale: "ja" });
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row).toContainText(yen(6000));
    const methodCell = row.getByRole("cell").nth(3);
    knownFailure("FINDING E3-CO-4: the history table, its method filter and the detail header print CASH/PAYPAY/VISA");
    await expect(methodCell).toHaveText(methodText("cash", "ja"), { timeout: 3_000 });
  });

  // FINDING E3-CO-7: the checkout shows the cashier a developer note that names an API route.
  test("the checkout speaks to the cashier, not about API routes", async ({ page }) => {
    const s = await shop("cocopy");
    const manager = await seedAdminAccount("MANAGER", s.branch, "Manager cocopy");
    const { login: customer } = await appCustomer("copy");
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
    await toAwaitingPayment(s.branch, booking.id);
    await openCheckout(page, await manager.login(), s.branch, booking.id);
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(6000));
    knownFailure("FINDING E3-CO-7: admin.payments.serverBackedNote reads 'payment-quote is called before the payment is recorded' (vi, ja and en)");
    await expect(page.locator("#main-content")).not.toContainText("payment-quote", { timeout: 2_000 });
  });
});

test.describe("checkout refusals", () => {
  /** An app booking for ¥6,000 awaiting payment, the MANAGER on its checkout with cash typed in. */
  async function atTheTill(page: Page, label: string, options: { points?: number; give?: number; tender?: number } = {}) {
    const s = await shop(label);
    const manager = await seedAdminAccount("MANAGER", s.branch, `Manager ${label}`);
    const { login: customer, name } = await appCustomer(label);
    if (options.give) await givePoints(s.branch, customer.userId, options.give);
    const booking = await appBook(customer, { branch: s.branch, service: s.service, date: s.tomorrow, time: "10:00", staff: { mode: "ANY" } });
    if (options.points) await appSetBenefits(customer, booking.id, { points: options.points });
    await toAwaitingPayment(s.branch, booking.id);
    const login = await manager.login();
    await openCheckout(page, login, s.branch, booking.id);
    await chooseMethod(page, "cash");
    await page.locator("#cash-tendered").fill(String(options.tender ?? 6000));
    return { s, booking, customer, name, login };
  }

  test("a double-clicked confirm records one payment", async ({ page }) => {
    const { booking } = await atTheTill(page, "codbl");
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith(`/appointments/${booking.id}/payments`)) sent.push(r.headers()["idempotency-key"] ?? "");
    });
    await confirmButton(page).dblclick();
    await expect(confirmDialog(page)).toHaveCount(1);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).dblclick();
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    await skipReview(page);
    expect(await paymentsOf(booking.id)).toHaveLength(1);
    expect(await status(booking.id)).toBe("COMPLETED");
    expect(new Set(sent).size, "one idempotency key").toBe(1);
    test.info().annotations.push({ type: "requests", description: `${sent.length} payment POST(s), ${new Set(sent).size} key(s)` });
    await expect(page.locator("#main-content").getByRole("alert")).toHaveCount(0);
  });

  test("a second till (another device) that confirms after the first has paid is refused in the reader's language, and there is one payment", async ({ page, browser }) => {
    const { s, booking } = await atTheTill(page, "cotill");
    // The other till is another device: its own browser, its own MANAGER session.
    const other = await browser.newContext();
    const violations: string[] = [];
    await guardContext(other, violations);
    const second = await other.newPage();
    const colleague = await seedAdminAccount("MANAGER", s.branch, "Manager cotill other");
    await openCheckout(second, await colleague.login(), s.branch, booking.id);
    await chooseMethod(second, "cash");
    await second.locator("#cash-tendered").fill("6000");

    await confirmButton(page).click();
    const firstPaid = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    expect((await firstPaid).status()).toBe(201);
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();

    await confirmButton(second).click();
    const secondPaid = capture(second, booking.id);
    await confirmDialog(second).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const refused = await secondPaid;
    expect([refused.status(), (await refused.json()).error.code]).toEqual([409, "INVALID_APPOINTMENT_TRANSITION"]);
    await expect(second.locator("#main-content").getByRole("alert").filter({ hasText: apiErrorText(L, "INVALID_APPOINTMENT_TRANSITION") })).toBeVisible();
    await expectNoRawApiMessage(second);
    expect(await paymentsOf(booking.id)).toHaveLength(1);
    await other.close();
    expect(violations, "the other device called a non-local host").toEqual([]);
  });

  // FINDING E3-CO-6: a second console tab signs the first one out at its next request, and then both.
  test("a second tab of the same console: the first tab still takes the payment", async ({ page, context }) => {
    const { booking } = await atTheTill(page, "cotab");
    const second = await context.newPage();
    await second.goto(`/admin/payments?appointmentId=${booking.id}`);
    await expect(second.getByRole("heading", { name: payText("summary.heading"), exact: true })).toBeVisible();
    expect(await paymentsOf(booking.id)).toEqual([]);
    await confirmButton(page).click();
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    knownFailure(
      "FINDING E3-CO-6: the second tab's boot refresh rotates the session; the first tab's quote gets 401 SESSION_EXPIRED, its in-memory refresh token is refused as SESSION_REUSE_DETECTED, the API revokes the token family, and both tabs land on Admin sign-in",
    );
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible({ timeout: 5_000 });
  });

  test("changed elsewhere between the quote and the record (412): the reason is named, nothing is charged, and the next press pays once", async ({ page }) => {
    const { s, booking } = await atTheTill(page, "co412");
    const { token: ownerToken } = await ownerLogin();
    // Another device saves a checkout note while this press is between its quote and its record:
    // the record then carries a version the API no longer has. The write and the refusal are real;
    // only the moment is held, by letting the record leave after the other write.
    let raced = false;
    await page.route(`**/appointments/${booking.id}/payments`, async (route) => {
      if (route.request().method() === "POST" && !raced) {
        raced = true;
        await ok("PUT", `/admin/branches/${s.branch.id}/appointments/${booking.id}/checkout-adjustments`, {
          token: ownerToken,
          body: { manualDiscount: 0, discountReason: "", checkoutNote: "Written elsewhere" },
          ifMatch: await version(booking.id),
        });
      }
      await route.continue();
    });
    await confirmButton(page).click();
    const refusedAnswer = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const refused = await refusedAnswer;
    expect([refused.status(), (await refused.json()).error.code]).toEqual([412, "VERSION_CONFLICT"]);
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: apiErrorText(L, "VERSION_CONFLICT") })).toBeVisible();
    await expectNoRawApiMessage(page);
    expect(await paymentsOf(booking.id)).toEqual([]);
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");

    await confirmButton(page).click();
    const paid = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    expect((await paid).status()).toBe(201);
    await expect(toast(page, payText("paymentRecorded"))).toBeVisible();
    expect((await paymentsOf(booking.id)).map((p) => [p.kind, p.amount, p.status])).toEqual([["CAPTURE", 6000, "SUCCEEDED"]]);
    expect((await appointmentRow(booking.id)).checkout_note).toBe("Written elsewhere");
  });

  // FINDING E3-CO-2: after a 412 at the record the checkout does not reload the visit (CLIENT-32).
  test("changed elsewhere between the quote and the record (412): the checkout reloads the visit (CLIENT-32)", async ({ page }) => {
    // Every read of one appointment's detail (GET …/appointments/{id}), from the first page load on.
    const reads: Array<{ id: string; at: number }> = [];
    page.on("request", (r) => {
      const match = /\/admin\/branches\/[^/]+\/appointments\/([0-9a-f-]{36})$/.exec(new URL(r.url()).pathname);
      if (r.method() === "GET" && match) reads.push({ id: match[1], at: Date.now() });
    });
    const { s, booking } = await atTheTill(page, "co412reload");
    expect(reads.filter((read) => read.id === booking.id).length, "the checkout's own first read is seen").toBeGreaterThan(0);
    const { token: ownerToken } = await ownerLogin();
    let raced = false;
    let recordSentAt = Number.POSITIVE_INFINITY;
    await page.route(`**/appointments/${booking.id}/payments`, async (route) => {
      if (route.request().method() === "POST" && !raced) {
        raced = true;
        await ok("PUT", `/admin/branches/${s.branch.id}/appointments/${booking.id}/checkout-adjustments`, {
          token: ownerToken,
          body: { manualDiscount: 0, discountReason: "", checkoutNote: "Written elsewhere" },
          ifMatch: await version(booking.id),
        });
        recordSentAt = Date.now();
      }
      await route.continue();
    });
    await confirmButton(page).click();
    const refusedAnswer = capture(page, booking.id);
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const refused = await refusedAnswer;
    expect(refused.status()).toBe(412);
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: apiErrorText(L, "VERSION_CONFLICT") })).toBeVisible();
    knownFailure("FINDING E3-CO-2: the capture's catch only names the reason; it never revalidates the appointment read, so the screen keeps what it read before the change");
    await expect.poll(() => reads.filter((read) => read.id === booking.id && read.at >= recordSentAt).length, { timeout: 5_000 }).toBeGreaterThan(0);
  });

  // FINDING E3-CO-2: after the amount changed elsewhere the checkout keeps its stale total.
  test("a discount saved elsewhere mid-checkout: the confirm names the reason, nothing is charged, and the screen reloads the new amount", async ({ page }) => {
    const { s, booking } = await atTheTill(page, "costale");
    const { token: ownerToken } = await ownerLogin();
    await ok("PUT", `/admin/branches/${s.branch.id}/appointments/${booking.id}/checkout-adjustments`, {
      token: ownerToken,
      body: { manualDiscount: 500, discountReason: "Elsewhere", checkoutNote: "" },
      ifMatch: await version(booking.id),
    });
    await confirmButton(page).click();
    const quoted = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/appointments/${booking.id}/payment-quotes`));
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    expect((await (await quoted).json()).data.amountDue).toBe(5500);
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: payText("error.amountMismatch", { screen: yen(6000), server: yen(5500) }) })).toBeVisible();
    expect(await paymentsOf(booking.id)).toEqual([]);
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");
    knownFailure("FINDING E3-CO-2: the checkout does not refetch after the amount changed elsewhere; it keeps ¥6.000 and every retry fails the same way");
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(5500), { timeout: 5_000 });
  });

  test("points above the invoice limit are refused on the screen in the reader's language, and nothing is charged", async ({ page }) => {
    const { booking, customer } = await atTheTill(page, "colimit", { give: 5000 });
    await expect(page.getByText(payText("summary.pointsAvailable", { points: "5,000" }))).toBeVisible();
    await page.locator("#use-customer-points").check();
    await expect(page.getByText(payText("summary.pointsRule", { maximum: "3,000" }))).toBeVisible();
    await page.locator("#points-requested").fill("4000");
    // The figure the screen shows does not take the refused amount.
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(6000));
    await confirmButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: payText("state.pointsLimit") })).toBeVisible();
    await expect(confirmDialog(page)).toHaveCount(0);
    expect(await paymentsOf(booking.id)).toEqual([]);
    expect(await balanceOf(customer.userId)).toBe(5000);
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");
  });

  test("points above the customer's balance are refused on the screen in the reader's language, and nothing is charged", async ({ page }) => {
    const { booking, customer } = await atTheTill(page, "cobalance", { give: 1000 });
    await expect(page.getByText(payText("summary.pointsAvailable", { points: "1,000" }))).toBeVisible();
    await page.locator("#use-customer-points").check();
    // The invoice alone would allow 3,000; the balance caps it at 1,000.
    await expect(page.getByText(payText("summary.pointsRule", { maximum: "1,000" }))).toBeVisible();
    await page.locator("#points-requested").fill("2000");
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(6000));
    await confirmButton(page).click();
    await expect(page.getByRole("alert").filter({ hasText: payText("state.pointsLimit") })).toBeVisible();
    await expect(confirmDialog(page)).toHaveCount(0);
    expect(await paymentsOf(booking.id)).toEqual([]);
    expect(await balanceOf(customer.userId)).toBe(1000);
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");
  });

  // FINDING E3-CO-3: the API's point refusals reach the checkout as the generic "could not be completed (CODE)".
  test("points spent elsewhere mid-checkout: the API refuses, nothing is charged, and the reason is named in the reader's language", async ({ page }) => {
    const { s, booking, customer } = await atTheTill(page, "coowned", { give: 2000, points: 2000, tender: 4000 });
    await expect(page.locator("#points-requested")).toHaveValue("2000");
    await expect(line(page, payText("summary.grandTotal"))).toHaveText(yen(4000));
    // The customer's points are spent on another device (the console's point adjustment) while the till is open.
    const { token: ownerToken } = await ownerLogin();
    const benefits = await ok("GET", `/admin/branches/${s.branch.id}/customers/${customer.userId}/benefits`, { token: ownerToken });
    await ok("POST", `/admin/branches/${s.branch.id}/customers/${customer.userId}/point-adjustments`, {
      token: ownerToken,
      body: { pointsSigned: -1500, reasonCode: "E2E_SPENT_ELSEWHERE" },
      ifMatch: benefits.version,
    });
    await confirmButton(page).click();
    const quoted = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/appointments/${booking.id}/payment-quotes`));
    await confirmDialog(page).getByRole("button", { name: payText("confirm.submit"), exact: true }).click();
    const refusal = await quoted;
    expect([refusal.status(), (await refusal.json()).error.code]).toEqual([409, "POINT_BALANCE_INSUFFICIENT"]);
    const alert = page.locator("#main-content").getByRole("alert").first();
    await expect(alert).toBeVisible();
    await expectNoRawApiMessage(page);
    expect(await paymentsOf(booking.id)).toEqual([]);
    expect(await balanceOf(customer.userId)).toBe(500);
    expect(await status(booking.id)).toBe("AWAITING_PAYMENT");
    knownFailure("FINDING E3-CO-3: POINT_BALANCE_INSUFFICIENT is not in LOCALIZED_API_ERROR_CODES; the till reads 'could not be completed (POINT_BALANCE_INSUFFICIENT)'");
    await expect(alert).not.toContainText("POINT_BALANCE_INSUFFICIENT", { timeout: 2_000 });
  });
});
