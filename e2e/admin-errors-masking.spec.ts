import type { Page } from "@playwright/test";

import { freshPhone, ok } from "./support/api";
import { apiErrorText, branchCustomer, counterBooking, detailPanel, heldBooking, expectNoRawApiMessage, newCustomer, openConsole, pickAdminOption, toast } from "./support/admin";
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
  type Technician,
} from "./support/world";

/**
 * CLIENT-19 (every refusal reads in the console's language, never the API's
 * unaccented Vietnamese), BR-46 phone masking per role, the two known masking
 * follow-ups, and the en catalogue's broken dash (E3-WEB-4).
 */

const TZ = "Asia/Ho_Chi_Minh";
type Locale = "vi" | "ja" | "en";

async function ownerToken(): Promise<string> {
  return (await ownerLogin()).token;
}

async function compensation(tech: Technician): Promise<void> {
  await ok("PUT", `/admin/staff/${tech.id}/compensation`, { token: await ownerToken(), body: { baseSalary: 0, commissionRate: 50, appCommissionRate: 50, effectiveFrom: localDate(TZ) }, ifMatch: 0 });
}

async function salesReport(staffId: string): Promise<{ id: string }> {
  return ok("POST", "/admin/sales-reports", { token: await ownerToken(), body: { staffId, platform: "MINIMO", coursePrice: 5000, paymentMethod: "CASH" } });
}

/**
 * Does `act`, which must make the console send one write the API refuses with
 * `code`, then checks what the reader sees: the catalogue's sentence for that
 * code in their language, and never the API's own message.
 */
async function expectRefusal(page: Page, locale: Locale, code: string, act: () => Promise<void>): Promise<void> {
  const refused = page.waitForResponse((r) => r.url().includes("/api/v1/admin/") && r.request().method() !== "GET" && r.status() >= 400);
  await act();
  const answer = await refused;
  const { error } = await answer.json();
  expect(error.code).toBe(code);
  await expect(toast(page, apiErrorText(locale, code))).toBeVisible();
  await expect(page.getByText(error.message)).toHaveCount(0);
  await expectNoRawApiMessage(page);
}

test.describe("CLIENT-19: refusals in the console's language", () => {
  for (const locale of ["vi", "ja", "en"] as const) {
    test(`${locale}: five API refusals each read as the catalogue's sentence`, async ({ page }) => {
      const t = (key: string, values: Record<string, string | number> = {}) => adminText(locale, key, values);
      const branch = await seedBranch(`errors-${locale}`, TZ);
      const service = await seedService(`errors-${locale}`, 5000, 60);
      const stale = await seedTechnician(branch, `Stale ${locale}`, [service.id]);
      const busy = await seedTechnician(branch, `Busy ${locale}`, [service.id]);
      const past = await seedTechnician(branch, `Past ${locale}`, [service.id]);
      for (const tech of [stale, busy, past]) await compensation(tech);
      const tomorrow = addDays(localDate(TZ), 1);
      await seedShift(busy, tomorrow, "00:00", "23:45");
      const booking = await counterBooking(branch, (await branchCustomer(branch, `Errors ${locale}`)).id, busy, service, localInstant(TZ, tomorrow, "10:00"));
      await salesReport(past.id);

      await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}`, { branch, locale });
      const deleteDialog = page.getByRole("dialog");
      const openDelete = async (tech: Technician) => {
        await page.getByRole("button", { name: t("admin.staff.delete.ariaLabel", { name: tech.displayName }) }).click();
        await expect(deleteDialog).toContainText(tech.displayName);
      };
      const confirmDelete = () => deleteDialog.getByRole("button", { name: t("admin.staff.delete.action") }).click();

      // 1. VERSION_CONFLICT: the technician was edited elsewhere while the dialog was open.
      await openDelete(stale);
      const before = await one(`SELECT version FROM staff WHERE id = $1`, [stale.id]);
      await ok("PATCH", `/admin/staff/${stale.id}`, { token: await ownerToken(), body: { displayName: `${stale.displayName} renamed` }, ifMatch: before.version });
      expect((await one(`SELECT version FROM staff WHERE id = $1`, [stale.id])).version).toBeGreaterThan(before.version);
      await expectRefusal(page, locale, "VERSION_CONFLICT", confirmDelete);
      await deleteDialog.getByRole("button", { name: t("admin.staff.delete.cancel") }).click();

      // 2. RESOURCE_HAS_OPEN_APPOINTMENTS: the technician still has a confirmed booking.
      await openDelete(busy);
      await expectRefusal(page, locale, "RESOURCE_HAS_OPEN_APPOINTMENTS", confirmDelete);
      await expect(deleteDialog).toContainText(t("admin.staff.delete.openAppointments"));
      await deleteDialog.getByRole("button", { name: t("admin.staff.delete.close") }).first().click();

      // 3. STAFF_HAS_HISTORY: a sales report is enough history to keep them.
      await openDelete(past);
      await expectRefusal(page, locale, "STAFF_HAS_HISTORY", confirmDelete);
      await expect(deleteDialog).toContainText(t("admin.staff.delete.historyTitle"));
      await deleteDialog.getByRole("button", { name: t("admin.staff.delete.close") }).first().click();
      expect(await one(`SELECT count(*)::int AS n FROM staff WHERE id = ANY($1::uuid[])`, [[stale.id, busy.id, past.id]])).toEqual({ n: 3 });
      expect((await one(`SELECT status FROM appointments WHERE id = $1`, [booking.id])).status).toBe("CONFIRMED");

      // 4. PAYROLL_HAS_PENDING_REPORTS: a report is filed while the payout is being confirmed.
      await openConsole(page, await ownerBrowserLogin(), "/admin/payroll", { branch, locale });
      await page.getByRole("row").filter({ hasText: stale.displayName }).getByRole("button", { name: t("admin.payroll.actions.pay") }).click();
      const payDialog = page.getByRole("dialog", { name: t("admin.payroll.confirm.pay.title") });
      await expect(payDialog).toBeVisible();
      await salesReport(stale.id);
      await expectRefusal(page, locale, "PAYROLL_HAS_PENDING_REPORTS", () => payDialog.getByRole("button", { name: t("admin.payroll.confirm.pay.action") }).click());
      expect(await one(`SELECT count(*)::int AS n FROM payroll_periods WHERE staff_id = $1 AND status = 'PAID'`, [stale.id])).toEqual({ n: 0 });

      // 5. SELF_APPROVAL_FORBIDDEN: a manager approving their own report (Q4).
      const manager = await seedAdminAccount("MANAGER", branch, `Errors manager ${locale}`);
      const managerStaff = await seedTechnician(branch, `Manager staff ${locale}`, [], manager.id);
      await compensation(managerStaff);
      const own = await salesReport(managerStaff.id);
      await openConsole(page, await manager.login(), "/admin/sales-reports", { branch, locale });
      await expectRefusal(page, locale, "SELF_APPROVAL_FORBIDDEN", () =>
        page.getByRole("row").filter({ hasText: managerStaff.displayName }).getByRole("button", { name: t("admin.salesReports.actions.approve") }).click(),
      );
      expect((await one(`SELECT status FROM sales_reports WHERE id = $1`, [own.id])).status).toBe("PENDING");
    });
  }
});

test.describe("BR-46: phone masking", () => {
  /** A customer's own online booking with a separate contact phone, assigned to a STAFF login's profile. */
  async function bookedVisit(label: string) {
    const branch = await seedBranch(label, TZ);
    const service = await seedService(label, 5000, 60);
    const staffAccount = await seedAdminAccount("STAFF", branch, `Mask staff ${label}`);
    const tech = await staffOfAccount(staffAccount.id);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [tech.id, [service.id]]);
    const tomorrow = addDays(localDate(TZ), 1);
    await seedShift(tech, tomorrow, "00:00", "23:45");
    const login = await newCustomer();
    const customer = { name: `Mask customer ${label} ${login.phone.slice(-4)}`, phone: login.phone };
    await sql(`UPDATE user_accounts SET display_name = $2 WHERE id = $1`, [login.userId, customer.name]);
    const contactPhone = freshPhone("070");
    const { appointment } = await ok("POST", "/appointments", {
      token: login.token,
      body: { branchId: branch.id, staffId: tech.id, serviceIds: [service.id], startsAt: localInstant(TZ, tomorrow, "11:00").toISOString(), contactPhone },
    });
    return { branch, staffAccount, customer, contactPhone, booking: appointment as { id: string } };
  }
  const masked = (phone: string) => `${phone.slice(0, 2)}******${phone.slice(-2)}`;
  const detail = (branchId: string, id: string, token: string) => ok("GET", `/admin/branches/${branchId}/appointments/${id}`, { token });

  test("STAFF reads a booking's phones masked; MANAGER and OWNER read its contact phone in full", async ({ page }) => {
    const { branch, staffAccount, customer, contactPhone, booking } = await bookedVisit("mask");
    const manager = await seedAdminAccount("MANAGER", branch, "Mask manager");
    const staff = await staffAccount.login();
    const owner = await ownerBrowserLogin();
    // API first: the browser's boot refresh retires the access token it is given.
    expect((await detail(branch.id, booking.id, staff.token)).contactPhone).toBe(masked(contactPhone));
    expect((await detail(branch.id, booking.id, (await manager.login()).token)).contactPhone).toBe(contactPhone);
    expect((await detail(branch.id, booking.id, owner.token)).contactPhone).toBe(contactPhone);

    for (const [login, shown, hidden] of [[staff, masked(customer.phone), customer.phone], [owner, customer.phone, null]] as const) {
      await openConsole(page, login, `/admin/appointments?id=${booking.id}`, { branch, locale: "en" });
      const panel = detailPanel(page, "en");
      await expect(panel).toContainText(customer.name);
      await expect(panel).toContainText(shown);
      if (hidden) await expect(panel).not.toContainText(hidden);
    }
  });

  // KNOWN crm-list-masks-manager: the booking panel prints the customer phone from the same reads, masked for MANAGER.
  test("the booking panel shows a MANAGER the customer's full phone", async ({ page }) => {
    knownFailure("KNOWN crm-list-masks-manager: customer phones are masked for MANAGER (final-report-batch2 section 4); the booking panel shows the same");
    const { branch, customer, booking } = await bookedVisit("mask-mgr");
    const manager = await seedAdminAccount("MANAGER", branch, "Mask panel manager");
    await openConsole(page, await manager.login(), `/admin/appointments?id=${booking.id}`, { branch, locale: "en" });
    const panel = detailPanel(page, "en");
    await expect(panel).toContainText(customer.name);
    await expect(panel).toContainText(customer.phone);
  });

  // KNOWN crm-list-masks-manager: BR-46 says a MANAGER sees phones in full; the CRM list masks them.
  test("the customer list shows a MANAGER the full phone", async ({ page }) => {
    knownFailure("KNOWN crm-list-masks-manager: the CRM list masks phones for MANAGER (final-report-batch2 section 4)");
    const branch = await seedBranch("crm-mask", TZ);
    const customer = await branchCustomer(branch, "Crm Masked");
    const manager = await seedAdminAccount("MANAGER", branch, "Crm manager");
    await openConsole(page, await manager.login(), "/admin/customers", { branch, locale: "en" });
    const row = page.getByRole("row").filter({ hasText: customer.displayName });
    await expect(row).toBeVisible();
    await expect(row).toContainText(customer.phone);
  });

  /**
   * A customer who wrote in and whose booking at `branch` with `tech` is confirmed: confirming adds the
   * branch to the conversation (what a MANAGER's inbox holds), and the booking makes it the
   * technician's customer (what a STAFF inbox holds).
   */
  async function chatCustomer(branch: Branch, tech: Technician, label: string) {
    const service = await seedService(label, 5000, 60);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [tech.id, [service.id]]);
    const tomorrow = addDays(localDate(TZ), 1);
    await seedShift(tech, tomorrow, "00:00", "23:45");
    const login = await newCustomer();
    const name = `${label} ${login.phone.slice(-4)}`;
    await sql(`UPDATE user_accounts SET display_name = $2 WHERE id = $1`, [login.userId, name]);
    await ok("POST", "/me/conversation/messages", { token: login.token, body: { content: "Hello from e2e" } });
    const held = await heldBooking(branch, login, tech, service, localInstant(TZ, tomorrow, "12:00"));
    await ok("POST", `/appointments/${held.id}/confirmation`, { token: login.token, body: {} });
    const conversation = await one(`SELECT payload->'branchIds' AS branches FROM domain_records WHERE kind = 'CONVERSATION' AND external_key = $1`, [login.userId]);
    expect(conversation.branches).toContain(branch.id);
    return { name, phone: login.phone };
  }

  /** Opens the customer's thread; returns the header block, whose phone line the Call button dials. */
  async function openThread(page: Page, name: string, call = true) {
    await page.getByRole("button", { name: new RegExp(name) }).first().click();
    const heading = page.getByRole("heading", { name });
    await expect(heading).toBeVisible();
    // FE #85: Call shows only for a number that can be dialled (no '*', not blank).
    if (call) await expect(page.getByRole("button", { name: adminText("en", "admin.messages.call") })).toBeEnabled();
    else await expect(page.getByRole("button", { name: adminText("en", "admin.messages.call") })).toHaveCount(0);
    return heading.locator("xpath=..");
  }

  // KNOWN messages-call-masked (final-report-batch2 section 4) does not reproduce against API 9642dd3:
  // the conversation read carries the full phone, so a MANAGER sees and dials the whole number.
  test("the Messages call button dials the full number for a MANAGER", async ({ page }) => {
    const branch = await seedBranch("chat-mgr", TZ);
    const customer = await chatCustomer(branch, await seedTechnician(branch, "Chat tech", []), "Chat Manager View");
    const manager = await seedAdminAccount("MANAGER", branch, "Chat manager");
    const listed = await ok("GET", "/admin/conversations", { token: (await manager.login()).token, query: { q: customer.name } });
    expect(listed.items.map((item: any) => item.customer.phone)).toEqual([customer.phone]);
    await openConsole(page, await manager.login(), "/admin/messages", { branch, locale: "en" });
    await expect(await openThread(page, customer.name)).toContainText(customer.phone);
  });

  // E3-WEB-5, fixed: the platform masks the conversation read for STAFF and FE #85 hides Call for a masked number.
  test("Messages shows a STAFF login the customer's phone masked, with no Call button (#85)", async ({ page }) => {
    const branch = await seedBranch("chat-staff", TZ);
    const staffAccount = await seedAdminAccount("STAFF", branch, "Chat staff");
    const customer = await chatCustomer(branch, await staffOfAccount(staffAccount.id), "Chat Staff View");
    const staff = await staffAccount.login();
    const listed = await ok("GET", "/admin/conversations", { token: staff.token, query: { q: customer.name } });
    test.info().annotations.push({ type: "api", description: `GET /admin/conversations as STAFF → customer.phone ${listed.items[0]?.customer?.phone}` });
    await openConsole(page, staff, "/admin/messages", { branch, locale: "en" });
    expect(listed.items[0]?.customer?.phone).toMatch(/\*/);
    const header = await openThread(page, customer.name, false);
    await expect(header).not.toContainText(customer.phone);
    await expect(header).toContainText(listed.items[0].customer.phone);
    // Nothing in the thread (header or booking card) dials or prints the full number.
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.getByText(customer.phone)).toHaveCount(0);
  });

  test("the OWNER sees the full number and the Call button (#85)", async ({ page }) => {
    const branch = await seedBranch("chat-owner", TZ);
    const customer = await chatCustomer(branch, await seedTechnician(branch, "Chat owner tech", []), "Chat Owner View");
    await openConsole(page, await ownerBrowserLogin(), "/admin/messages", { branch, locale: "en" });
    await expect(await openThread(page, customer.name)).toContainText(customer.phone);
  });
});

test.describe("catalogue text", () => {
  test("the customer-credentials hint reads 3–60 in every console language", async ({ page }) => {
    for (const locale of ["ja", "vi", "en"] as const) {
      await openConsole(page, await ownerBrowserLogin(), "/admin/accounts", { locale });
      await page.getByRole("button", { name: adminText(locale, "admin.accounts.add"), exact: true }).click();
      const modal = page.getByRole("dialog", { name: adminText(locale, "admin.accounts.modal.addTitle") });
      await pickAdminOption(page, modal.getByRole("button", { name: new RegExp(adminText(locale, "admin.accounts.columns.role")) }), adminText(locale, "admin.accounts.role.CUSTOMER"));
      const hint = modal.getByRole("alert");
      await expect(hint).toHaveText(adminText(locale, "admin.accounts.modal.customerCredentialsInvalid"));
      await expect(hint).not.toContainText("â€");
      await expect(hint).toContainText(/3\s*[–〜～~-]\s*60/);
    }
  });
});

