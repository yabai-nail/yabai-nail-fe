import type { Page } from "@playwright/test";

import { customerLogin, freshPhone, ok } from "./support/api";
import { apiErrorText, branchCustomer, moveStart, openConsole, paidVisit, pickAdminDate, toast } from "./support/admin";
import { adminText, expect, knownFailure, test } from "./support/fixtures";
import {
  addDays,
  localDate,
  localInstant,
  one,
  ownerBrowserLogin,
  ownerLogin,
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
 * Console Operations and Payments, full stack: the refund picker (F2,
 * CLIENT-36), a full refund that gives the redeemed points back (Q6), the
 * customer lookup card (CLIENT-34) and the STAFF receipt preview (CLIENT-33).
 */

const L = "en" as const;
const opsText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.operations.${key}`, values);

interface Shop {
  readonly branch: Branch;
  readonly service: Service;
  readonly tech: Technician;
  readonly tomorrow: string;
  readonly today: string;
}

async function shop(label: string, timezone = "Asia/Ho_Chi_Minh"): Promise<Shop> {
  const branch = await seedBranch(label, timezone);
  const service = await seedService(label, 4000, 60);
  const tech = await seedTechnician(branch, `Tech ${label}`, [service.id]);
  const today = localDate(timezone);
  const tomorrow = addDays(today, 1);
  await seedShift(tech, tomorrow, "00:00", "23:45");
  return { branch, service, tech, today, tomorrow };
}

const refundCard = (page: Page) => page.locator("div.grid > *").filter({ has: page.getByRole("heading", { name: opsText("refund.heading"), exact: true }) }).first();

test.describe("refunds", () => {
  test("Q6: a full refund picked in Operations gives the redeemed points back, and the customer's card shows them", async ({ page }) => {
    const s = await shop("refundpts");
    const customer = await customerLogin(freshPhone());
    await sql(`UPDATE user_accounts SET display_name = $2 WHERE id = $1`, [customer.userId, "Refund Points"]);
    const visit = await paidVisit(s.branch, { id: customer.userId, token: customer.token }, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"), { givePoints: 1000, redeemPoints: 200 });
    expect(visit.amount).toBe(3800);
    expect((await one(`SELECT point_balance FROM user_accounts WHERE id = $1`, [customer.userId])).point_balance).toBeLessThan(1000);

    await openConsole(page, await ownerBrowserLogin(), "/admin/operations", { branch: s.branch, locale: L });
    const card = refundCard(page);
    await card.getByRole("button", { name: "Refund Points" }).click();
    await card.getByRole("button", { name: "¥3.800" }).click();
    await expect(card.getByText(opsText("refund.remaining", { amount: "¥3.800" }))).toBeVisible();
    await card.getByLabel(opsText("refund.amount")).fill("3800");
    await card.getByLabel(opsText("refund.reason")).fill("CUSTOMER_REQUEST");
    const refunded = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/payments/${visit.paymentId}/refunds`));
    await card.getByRole("button", { name: opsText("refund.submit"), exact: true }).or(card.getByRole("button", { name: opsText("refund.heading"), exact: true })).first().click();
    expect((await refunded).status()).toBe(201);
    await expect(toast(page, opsText("refund.recorded"))).toBeVisible();

    const ledger = await sql(`SELECT type, points_signed FROM point_transactions WHERE appointment_id = $1 ORDER BY created_at, id`, [visit.id]);
    expect(ledger.filter((row: any) => row.type === "REDEEM_RESTORE").map((row: any) => row.points_signed)).toEqual([200]);
    expect((await one(`SELECT point_balance FROM user_accounts WHERE id = $1`, [customer.userId])).point_balance).toBe(1000);
    expect((await one(`SELECT sum(amount)::int AS refunded FROM payments WHERE appointment_id = $1 AND kind = 'REFUND'`, [visit.id])).refunded).toBe(3800);

    // The restore is visible to the salon: the customer's card shows the balance back at 1,000.
    await page.goto("/admin/customers");
    const points = page.getByRole("term").filter({ hasText: adminText(L, "admin.customers.detail.points") }).locator("xpath=following-sibling::dd[1]");
    // Both the profile and the loyalty panel name the balance.
    await expect(points).toHaveText(["1.000", "1.000"]);
  });

  // FINDING E3-WEB-3: the refund result line prints the API's status enum.
  test("the refund result line names the status in the reader's language", async ({ page }) => {
    knownFailure("FINDING E3-WEB-3: refund.result is filled with the raw status (SUCCEEDED)");
    const s = await shop("refundenum");
    const customer = await branchCustomer(s.branch, "Refund Enum");
    const visit = await paidVisit(s.branch, customer, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"));
    await openConsole(page, await ownerBrowserLogin(), "/admin/operations", { branch: s.branch, locale: L });
    const card = refundCard(page);
    await card.getByRole("button", { name: customer.displayName }).click();
    await card.getByRole("button", { name: "¥4.000" }).click();
    await card.getByLabel(opsText("refund.amount")).fill("1000");
    await card.getByLabel(opsText("refund.reason")).fill("CUSTOMER_REQUEST");
    await card.getByRole("button", { name: opsText("refund.heading"), exact: true }).last().click();
    const result = card.getByText(/^Refund requested ¥1\.000 · /);
    await expect(result).toBeVisible();
    expect((await one(`SELECT status FROM payments WHERE appointment_id = $1 AND kind = 'REFUND'`, [visit.id])).status).toBe("SUCCEEDED");
    await expect(result).not.toContainText("SUCCEEDED", { timeout: 2_000 });
  });

  test.describe("picker window (F2, CLIENT-36)", () => {
    test.use({ timezoneId: "America/Los_Angeles" });

    test("opens 90 salon-local days back, newest first, and an older visit is reached by moving 'from'", async ({ page }) => {
      const s = await shop("picker");
      const recent = await branchCustomer(s.branch, "Picker Recent");
      const older = await branchCustomer(s.branch, "Picker Older");
      const recentVisit = await paidVisit(s.branch, recent, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"));
      const olderVisit = await paidVisit(s.branch, older, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "13:00"));
      await moveStart(recentVisit.id, localInstant(s.branch.timezone, addDays(s.today, -10), "10:00"));
      await moveStart(olderVisit.id, localInstant(s.branch.timezone, addDays(s.today, -120), "10:00"));

      const defaultFrom = addDays(s.today, -90);
      const firstQuery = page.waitForRequest((r) => r.url().includes(`/branches/${s.branch.id}/appointments?`) && r.url().includes("status=COMPLETED"));
      await openConsole(page, await ownerBrowserLogin(), "/admin/operations", { branch: s.branch, locale: L });
      const query = new URL((await firstQuery).url()).searchParams;
      expect({ status: query.get("status"), sort: query.get("sort"), from: query.get("from") }).toEqual({ status: "COMPLETED", sort: "START_DESC", from: defaultFrom });
      const card = refundCard(page);
      await expect(card.getByRole("button", { name: recent.displayName })).toBeVisible();
      await expect(card.getByRole("button", { name: older.displayName })).toHaveCount(0);

      const moved = page.waitForRequest((r) => r.url().includes(`/branches/${s.branch.id}/appointments?`) && r.url().includes(`from=${addDays(s.today, -130)}`));
      await pickAdminDate(page, card.getByRole("button", { name: opsText("refund.from") }), defaultFrom, addDays(s.today, -130));
      await moved;
      const rows = card.getByRole("table").first().getByRole("row");
      await expect(rows.filter({ hasText: older.displayName })).toBeVisible();
      const names = await card.getByRole("table").first().locator("tbody tr td:first-child").allInnerTexts();
      expect(names.map((name) => name.trim())).toEqual([recent.displayName, older.displayName]);
      const api = await ok("GET", `/admin/branches/${s.branch.id}/appointments`, { token: (await ownerLogin()).token, query: { status: "COMPLETED", sort: "START_DESC", from: addDays(s.today, -130) } });
      expect(api.items.map((item: any) => item.id)).toEqual([recentVisit.id, olderVisit.id]);
    });

    // FINDING E3-WEB-2: 'from' goes out as a bare date, which the API reads as UTC midnight, not the salon's.
    test("a visit early on the 'from' day itself is listed (salon-local day)", async ({ page }) => {
      knownFailure("FINDING E3-WEB-2: the picker's from=YYYY-MM-DD is read as 00:00 UTC (09:00 in Tokyo)");
      const s = await shop("pickerday", "Asia/Tokyo");
      const early = await branchCustomer(s.branch, "Picker Early");
      const visit = await paidVisit(s.branch, early, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"));
      const defaultFrom = addDays(s.today, -90);
      await moveStart(visit.id, localInstant(s.branch.timezone, defaultFrom, "08:00"));
      // The API itself: the bare date cuts at 00:00 UTC, the salon's midnight would include the visit.
      const { token } = await ownerLogin();
      const list = (from: string) => ok("GET", `/admin/branches/${s.branch.id}/appointments`, { token, query: { status: "COMPLETED", sort: "START_DESC", from } });
      expect((await list(defaultFrom)).items).toEqual([]);
      expect((await list(localInstant(s.branch.timezone, defaultFrom, "00:00").toISOString())).items.map((item: any) => item.id)).toEqual([visit.id]);
      await openConsole(page, await ownerBrowserLogin(), "/admin/operations", { branch: s.branch, locale: L });
      const card = refundCard(page);
      await expect(card.getByText(opsText("refund.noAppointments")).or(card.getByRole("button", { name: early.displayName }))).toBeVisible();
      await expect(card.getByRole("button", { name: early.displayName })).toBeVisible({ timeout: 3_000 });
    });
  });
});

test.describe("refund resilience", () => {
  /** A paid visit that redeemed 200 of 1,000 points, with the full refund typed in but not sent. */
  async function refundTypedIn(page: Page, label: string) {
    const s = await shop(label);
    const customer = await customerLogin(freshPhone());
    const name = `Refund ${label} ${customer.phone.slice(-4)}`;
    await sql(`UPDATE user_accounts SET display_name = $2 WHERE id = $1`, [customer.userId, name]);
    const visit = await paidVisit(s.branch, { id: customer.userId, token: customer.token }, s.tech, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"), { givePoints: 1000, redeemPoints: 200 });
    const balance = (await one(`SELECT point_balance FROM user_accounts WHERE id = $1`, [customer.userId])).point_balance;
    await openConsole(page, await ownerBrowserLogin(), "/admin/operations", { branch: s.branch, locale: L });
    const card = refundCard(page);
    await card.getByRole("button", { name }).click();
    await card.getByRole("button", { name: "¥3.800" }).click();
    await card.getByLabel(opsText("refund.amount")).fill("3800");
    await card.getByLabel(opsText("refund.reason")).fill("CUSTOMER_REQUEST");
    return { customer, name, visit, balance, card };
  }
  const refundsOf = (appointmentId: string) => sql(`SELECT amount FROM payments WHERE appointment_id = $1 AND kind = 'REFUND'`, [appointmentId]);
  const restoresOf = (appointmentId: string) => sql(`SELECT points_signed FROM point_transactions WHERE appointment_id = $1 AND type = 'REDEEM_RESTORE'`, [appointmentId]);
  const balanceOf = async (userId: string) => (await one(`SELECT point_balance FROM user_accounts WHERE id = $1`, [userId])).point_balance;

  test("a double-clicked Refund records one refund and gives the points back once", async ({ page }) => {
    const { customer, visit, card } = await refundTypedIn(page, "dbl");
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith(`/payments/${visit.paymentId}/refunds`)) sent.push(r.headers()["idempotency-key"] ?? "");
    });
    await card.getByRole("button", { name: opsText("refund.submit"), exact: true }).last().dblclick();
    await expect(toast(page, opsText("refund.recorded"))).toBeVisible();
    expect(await refundsOf(visit.id)).toEqual([{ amount: 3800 }]);
    expect(await restoresOf(visit.id)).toEqual([{ points_signed: 200 }]);
    expect(await balanceOf(customer.userId)).toBe(1000);
    expect(sent.length, "refund requests sent").toBeGreaterThan(0);
    test.info().annotations.push({ type: "requests", description: `${sent.length} refund POST(s), ${new Set(sent).size} idempotency key(s)` });
    await expect(page.locator("[data-slot=toast]").filter({ hasText: apiErrorText(L, "REFUND_AMOUNT_INVALID") })).toHaveCount(0);
  });

  test("a reload half-way through the refund form refunds nothing and starts the form over", async ({ page }) => {
    const { customer, name, visit, balance } = await refundTypedIn(page, "reload");
    await page.reload();
    const card = refundCard(page);
    await expect(card.getByRole("button", { name })).toBeVisible();
    await expect(card.getByText(opsText("refund.remaining", { amount: "¥3.800" }))).toHaveCount(0);
    await card.getByRole("button", { name }).click();
    await card.getByRole("button", { name: "¥3.800" }).click();
    await expect(card.getByLabel(opsText("refund.amount"))).not.toHaveValue("3800");
    expect(await refundsOf(visit.id)).toEqual([]);
    expect(await restoresOf(visit.id)).toEqual([]);
    expect(await balanceOf(customer.userId)).toBe(balance);
  });
});

test.describe("customer lookup (CLIENT-34)", () => {
  test("STAFF gets the card; 2 characters search by name; a phone fragment finds nobody, the full number does (BR-46)", async ({ page }) => {
    const s = await shop("lookup");
    const staff = await seedAdminAccount("STAFF", s.branch, "Lookup staff");
    const customer = await branchCustomer(s.branch, "Zq Lookup");
    await openConsole(page, await staff.login(), "/admin/operations", { branch: s.branch, locale: L });
    const card = page.locator("div").filter({ has: page.getByRole("heading", { name: opsText("customerLookup.heading"), exact: true }) }).last();
    const field = card.getByLabel(opsText("customerLookup.queryLabel"));
    const submit = card.getByRole("button", { name: opsText("lookupSubmit"), exact: true });
    await field.fill("Z");
    await expect(submit).toBeDisabled();

    async function search(text: string): Promise<number> {
      await field.fill(text);
      const answered = page.waitForResponse((r) => r.url().includes(`/branches/${s.branch.id}/customers/lookup`));
      await submit.click();
      const answer = await answered;
      expect(answer.status()).toBe(200);
      return (await answer.json()).data.items.length;
    }

    expect(await search("Zq")).toBe(1);
    await expect(card.getByText(customer.displayName)).toBeVisible();
    await expect(card.getByText(`${customer.phone.slice(0, 2)}******${customer.phone.slice(-2)}`)).toBeVisible();
    await expect(card.getByText(customer.phone)).toHaveCount(0);
    expect(await search(customer.phone.slice(-4))).toBe(0);
    await expect(card.getByText(customer.displayName)).toHaveCount(0);
    expect(await search(customer.phone)).toBe(1);
    await expect(card.getByText(customer.displayName)).toBeVisible();
  });
});

test.describe("receipt preview (CLIENT-33)", () => {
  test("STAFF opens the invoice preview of their own paid visit, with the branch header", async ({ page }) => {
    const s = await shop("receipt");
    const account = await seedAdminAccount("STAFF", s.branch, "Receipt staff");
    const me = await staffOfAccount(account.id);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [me.id, [s.service.id]]);
    await seedShift(me, s.tomorrow, "00:00", "23:45");
    const customer = await branchCustomer(s.branch, "Receipt Customer");
    const visit = await paidVisit(s.branch, customer, me, s.service, localInstant(s.branch.timezone, s.tomorrow, "10:00"));

    const branchRead = page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname.endsWith(`/admin/branches/${s.branch.id}`));
    await openConsole(page, await account.login(), `/admin/payments?appointmentId=${visit.id}`, { branch: s.branch, locale: L });
    await page.getByRole("button", { name: adminText(L, "admin.payments.summary.preview") }).click();
    expect((await branchRead).status()).toBe(200);
    const modal = page.getByRole("dialog", { name: adminText(L, "admin.payments.invoice.title") });
    await expect(modal.getByText(s.branch.name)).toBeVisible();
    await expect(modal.getByText("receipt street")).toBeVisible();
    await expect(modal.getByText(adminText(L, "admin.payments.invoice.statusPaid"), { exact: true })).toBeVisible();
    await expect(modal.getByRole("button", { name: adminText(L, "admin.payments.invoice.print") })).toBeEnabled();
    await expect(modal.getByText(visit.paymentId)).toBeVisible();
  });
});
