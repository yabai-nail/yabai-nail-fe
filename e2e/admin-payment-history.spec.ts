import type { Page } from "@playwright/test";

import { call, ok } from "./support/api";
import { apiErrorText, branchCustomer, counterBooking, openConsole, pickAdminOption, transition, version } from "./support/admin";
import { closeDb } from "./support/db";
import { adminText, expect, test } from "./support/fixtures";
import { readFirstSheet } from "./support/xlsx";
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
  type Branch,
  type Service,
  type Technician,
} from "./support/world";

/**
 * Payment history: 80mm receipt print and Excel export, full stack. FE #89, platform #97,
 * docs/specs/payment-history-print-export/SPEC.md (W1, W2, P1-P4).
 *
 * The export is written to object storage. The local stack runs a throwaway S3 (adobe/s3mock,
 * 127.0.0.1:9451, no credentials) when E2E_EXPORT_STORAGE=s3 (default); with
 * E2E_EXPORT_STORAGE=none the API runs with no bucket and the storage-failure test runs instead.
 */

test.afterAll(closeDb);

const TZ = "Asia/Tokyo";
const STORAGE = process.env.E2E_EXPORT_STORAGE ?? "s3";
const h = (locale: "vi" | "ja" | "en", key: string, values: Record<string, string | number> = {}) => adminText(locale, `admin.payments.history.${key}`, values);
const at = (date: string, time: string) => localInstant(TZ, date, time);
/** ¥ amounts as the console prints them in vi (formatMoney). */
const yen = (amount: number) => `¥${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

interface Shop {
  readonly branch: Branch;
  readonly service: Service;
  readonly tech: Technician;
  readonly day: string;
  readonly payments: { id: string; customer: string; phone: string; method: string; amount: number }[];
}

/** A visit taken through check-in, service and capture by API, as the till does. */
async function visit(shop: Omit<Shop, "payments">, customer: { id: string }, time: string, method: string, tendered?: number) {
  const booking = await counterBooking(shop.branch, customer.id, shop.tech, shop.service, at(shop.day, time));
  for (const step of ["check-in", "service-start", "service-completion"]) await transition(shop.branch, booking.id, step);
  const { token } = await ownerLogin();
  const total = (await one(`SELECT total FROM appointments WHERE id = $1`, [booking.id])).total;
  const body = method === "CASH" ? { method, cashTendered: tendered ?? total } : { method, amountReceived: total };
  const capture = await ok("POST", `/admin/branches/${shop.branch.id}/appointments/${booking.id}/payments`, { token, body, ifMatch: await version(booking.id) });
  return { id: capture.payment.id as string, amount: capture.payment.amount as number };
}

async function shop(label: string): Promise<Shop> {
  const branch = await seedBranch(label, TZ);
  const service = await seedService(`${label} gel`, 6600, 60);
  const tech = await seedTechnician(branch, `Tech ${label}`, [service.id]);
  const day = addDays(localDate(TZ), 1);
  await seedShift(tech, day, "08:00", "22:00");
  const base = { branch, service, tech, day };
  const payments = [];
  for (const [index, method] of (["CASH", "PAYPAY", "CASH"] as const).entries()) {
    const customer = await branchCustomer(branch, `Khach ${label} ${index}`);
    const paid = await visit(base, customer, ["09:00", "11:00", "14:00"][index], method, index === 0 ? 10_000 : undefined);
    payments.push({ ...paid, customer: customer.displayName, phone: customer.phone, method });
  }
  return { ...base, payments };
}

async function openHistory(page: Page, branch: Branch, login = ownerBrowserLogin(), locale: "vi" | "ja" | "en" = "vi") {
  await openConsole(page, await login, "/admin/payments", { branch, locale });
  await expect(page.getByRole("heading", { name: h(locale, "title") })).toBeVisible();
}

function historyRow(page: Page, customer: string) {
  return page.getByRole("row").filter({ hasText: customer });
}

test.describe("receipt (W1)", () => {
  test("In hóa đơn calls print; in print media only the 72mm monospace receipt shows, with shop, branch, time, code, customer without phone, services, totals, method, cash given/change and points", async ({ page }) => {
    const s = await shop("receipt");
    const cash = s.payments[0];
    await openHistory(page, s.branch);
    await page.evaluate(() => { (window as any).__printed = 0; window.print = () => { (window as any).__printed += 1; }; });
    await historyRow(page, cash.customer).getByRole("button", { name: h("vi", "viewDetail") }).click();
    const modal = page.getByRole("dialog", { name: h("vi", "detailTitle") });
    await modal.getByRole("button", { name: h("vi", "print") }).click();
    expect(await page.evaluate(() => (window as any).__printed)).toBe(1);

    const { token } = await ownerLogin();
    const detail = await ok("GET", `/admin/branches/${s.branch.id}/payments/${cash.id}`, { token });
    const receipt = page.locator("body > .payment-receipt");
    await expect(receipt).toBeHidden();
    await page.emulateMedia({ media: "print" });
    await expect(receipt).toBeVisible();
    // Nothing else of the page is laid out on paper.
    expect(await page.evaluate(() => [...document.body.children].filter((el) => !el.classList.contains("payment-receipt") && getComputedStyle(el).display !== "none").map((el) => el.tagName))).toEqual([]);
    const style = await receipt.evaluate((el) => ({ width: el.getBoundingClientRect().width, font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize, color: getComputedStyle(el).color }));
    expect(Math.abs(style.width - (72 / 25.4) * 96)).toBeLessThan(1.5);
    expect(style.font).toMatch(/monospace/);
    expect(style.size).toBe("12px");
    expect(style.color).toBe("rgb(0, 0, 0)");

    const text = await receipt.innerText();
    const paidAt = new Intl.DateTimeFormat("vi", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(detail.paidAt));
    for (const expected of [
      "YABAI NAIL", s.branch.name, "receipt street", paidAt,
      cash.id.slice(0, 8).toUpperCase(), cash.customer, s.service.name, yen(s.service.price),
      h("vi", "serviceSubtotal"), h("vi", "totalPaid"), yen(cash.amount),
      adminText("vi", "admin.paymentMethod.cash"), h("vi", "cashTendered"), yen(10_000), h("vi", "cashChange"), yen(10_000 - cash.amount),
      h("vi", "receiptThanks"),
    ]) expect(text, expected).toContain(expected);
    if (detail.points.earned) expect(text).toContain(`+${detail.points.earned}`);
    expect(text, "the receipt never prints the customer's phone").not.toContain(cash.phone);
    await page.screenshot({ path: "e2e/artifacts/screenshots/payment-receipt-print.png" });

    // The PayPay receipt has no cash lines.
    await page.emulateMedia({ media: "screen" });
    await modal.getByRole("button", { name: h("vi", "close") }).click();
    await historyRow(page, s.payments[1].customer).getByRole("button", { name: h("vi", "viewDetail") }).click();
    await expect(page.getByRole("dialog", { name: h("vi", "detailTitle") }).getByRole("button", { name: h("vi", "print") })).toBeEnabled();
    await page.emulateMedia({ media: "print" });
    const paypay = await page.locator("body > .payment-receipt").innerText();
    expect(paypay).toContain(adminText("vi", "admin.paymentMethod.paypay"));
    expect(paypay).not.toContain(h("vi", "cashTendered"));
  });
});

test.describe("filters and export (W2, P1-P4)", () => {
  test("filters narrow the list and the export sends exactly the list's filters; Lấy link tải gives a 17-column file whose totals row equals the list totals", async ({ page }) => {
    test.skip(STORAGE !== "s3", "needs the local S3 (E2E_EXPORT_STORAGE=s3)");
    const s = await shop("export");
    await openHistory(page, s.branch);
    const rows = page.getByRole("table").getByRole("row");
    await expect(rows.filter({ hasText: "Khach export" })).toHaveCount(3);

    await pickAdminOption(page, page.getByRole("button", { name: new RegExp(h("vi", "methodLabel")) }), adminText("vi", "admin.paymentMethod.cash"));
    await expect(rows.filter({ hasText: "Khach export" })).toHaveCount(2);
    const paidDay = localDate(TZ);
    await page.getByLabel(h("vi", "fromDate")).fill(paidDay);
    await page.getByLabel(h("vi", "toDate")).fill(paidDay);
    const listed = page.waitForRequest((r) => r.method() === "GET" && r.url().includes(`/admin/branches/${s.branch.id}/payments?`) && r.url().includes("q="));
    await page.getByRole("searchbox", { name: h("vi", "searchLabel") }).fill("Khach export 2");
    const listUrl = new URL((await listed).url());
    await expect(rows.filter({ hasText: "Khach export" })).toHaveCount(1);
    const totals = { collected: yen(s.payments[2].amount), refunded: yen(0), net: yen(s.payments[2].amount) };
    await expect(page.getByText(totals.collected).first()).toBeVisible();

    const created = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/admin/report-exports"));
    await page.getByRole("button", { name: h("vi", "exportExcel") }).click();
    const body = (await created).postDataJSON();
    expect(body).toMatchObject({ reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi" });
    expect(body.filters).toEqual({
      branchId: s.branch.id,
      q: listUrl.searchParams.get("q"),
      method: listUrl.searchParams.get("method"),
      from: listUrl.searchParams.get("from"),
      to: listUrl.searchParams.get("to"),
    });
    expect(new Date(body.filters.from).toISOString()).toBe(at(paidDay, "00:00").toISOString());
    expect(new Date(body.filters.to).toISOString()).toBe(at(addDays(paidDay, 1), "00:00").toISOString());

    // Queued → ready (the API's outbox worker builds the file), then a link, then the file.
    const getLink = page.getByRole("button", { name: h("vi", "getLink") });
    await expect(async () => {
      await page.getByRole("button", { name: h("vi", "refresh") }).click();
      await expect(getLink).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await getLink.click();
    const link = page.getByRole("link", { name: h("vi", "download") });
    await expect(link).toBeVisible();
    const href = await link.getAttribute("href");
    expect(href, "a local signed URL").toMatch(/^http:\/\/localhost:9451\//);
    // The link opens in a new tab (target=_blank); the file is read from the same signed URL.
    const [popup] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await popup.close();
    const fileResponse = await fetch(href!);
    expect(fileResponse.status).toBe(200);
    expect(fileResponse.headers.get("content-disposition")).toMatch(/attachment/);
    const sheet = readFirstSheet(Buffer.from(await fileResponse.arrayBuffer()));
    expect(sheet[0]).toHaveLength(17);
    expect(sheet[0][1]).toBe("Mã giao dịch");
    expect(sheet).toHaveLength(3);
    const [, data, total] = sheet;
    expect(data[1]).toBe(s.payments[2].id);
    expect(data[2]).toBe("Khach export 2");
    expect(data[8]).toBe(s.payments[2].amount);
    // Totals row: Đã thu, Hoàn tiền, Thực thu equal the list's summary tiles.
    expect([total[8], total[10], total[11]]).toEqual([s.payments[2].amount, 0, s.payments[2].amount]);
    expect(totals.net).toBe(yen(Number(total[11])));

    // Changing a filter hides the file that no longer matches the list.
    await page.getByRole("button", { name: h("vi", "clearFilters") }).click();
    await expect(link).toHaveCount(0);
    await expect(rows.filter({ hasText: "Khach export" })).toHaveCount(3);
  });

  test("a refused export shows its reason, a filter change clears it, and a double-clicked Xuất Excel queues one file", async ({ page }) => {
    const s = await shop("export-err");
    await openHistory(page, s.branch);
    // 'to' before 'from' typed past the inputs' min/max: the API refuses the range.
    await page.getByLabel(h("vi", "fromDate")).fill(addDays(s.day, 2));
    await page.getByLabel(h("vi", "toDate")).fill(s.day);
    const refused = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/admin/report-exports"));
    await page.getByRole("button", { name: h("vi", "exportExcel") }).click();
    expect((await refused).status()).toBe(422);
    const alert = page.locator("#main-content").getByRole("alert").filter({ hasText: apiErrorText("vi", "VALIDATION_FAILED") });
    await expect(alert).toBeVisible();
    await page.getByLabel(h("vi", "fromDate")).fill(s.day);
    await expect(alert).toHaveCount(0);

    const posts: number[] = [];
    page.on("response", (r) => { if (r.request().method() === "POST" && r.url().endsWith("/admin/report-exports")) posts.push(r.status()); });
    await page.getByRole("button", { name: h("vi", "exportExcel") }).dblclick();
    await expect(page.getByRole("button", { name: h("vi", "refresh") })).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(posts, "one export queued").toHaveLength(1);
  });

  test("storage not configured: the export ends FAILED and the console names the storage reason (vi, ja)", async ({ page }) => {
    test.skip(STORAGE !== "none", "needs the API without object storage (E2E_EXPORT_STORAGE=none)");
    // The outbox worker ticks on its own schedule and retries a missing bucket; give it room.
    test.setTimeout(420_000);
    const s = await shop("export-nostore");
    for (const locale of ["vi", "ja"] as const) {
      await openHistory(page, s.branch, ownerBrowserLogin(), locale);
      const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/admin/report-exports"));
      await page.getByRole("button", { name: h(locale, "exportExcel") }).click();
      const exportId = (await (await created).json()).data.exportId;
      // The worker retries a missing bucket with backoff (6 tries); bring the last try forward.
      await expect.poll(async () => (await sql(`SELECT 1 FROM outbox_messages o JOIN domain_records r ON r.id::text = o.payload->>'exportId' WHERE r.external_key = $1`, [exportId])).length, { timeout: 30_000 }).toBe(1);
      await sql(`UPDATE outbox_messages SET attempt_count = 5, next_attempt_at = now() WHERE payload->>'exportId' = (SELECT id::text FROM domain_records WHERE external_key = $1)`, [exportId]);
      await expect.poll(async () => (await one(`SELECT status FROM domain_records WHERE external_key = $1`, [exportId])).status, { timeout: 180_000, intervals: [2_000] }).toBe("FAILED");
      await page.getByRole("button", { name: h(locale, "refresh") }).click();
      await expect(page.getByRole("alert").filter({ hasText: adminText(locale, "admin.dashboard.overview.export.failedStorage") })).toBeVisible();
    }
  });
});

test.describe("permissions (P1, W2)", () => {
  test("STAFF sees no history and no export, and the API refuses its export; a MANAGER exports their branch but not another; the OWNER exports any", async ({ page }) => {
    const s = await shop("export-perm");
    const other = await seedBranch("export-perm other", TZ);
    const staff = await seedAdminAccount("STAFF", s.branch, "Perm staff");
    await openHistory(page, s.branch, staff.login());
    await expect(page.getByRole("alert").filter({ hasText: h("vi", "noPermission") })).toBeVisible();
    await expect(page.getByRole("button", { name: h("vi", "exportExcel") })).toHaveCount(0);
    const staffToken = (await staff.login()).token;
    const asStaff = await call("POST", "/admin/report-exports", { token: staffToken, body: { reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi", filters: { branchId: s.branch.id } } });
    expect(asStaff.status).toBe(403);

    const manager = await seedAdminAccount("MANAGER", s.branch, "Perm manager");
    const managerToken = (await manager.login()).token;
    const own = await call("POST", "/admin/report-exports", { token: managerToken, body: { reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi", filters: { branchId: s.branch.id } } });
    expect(own.status).toBe(202);
    const foreign = await call("POST", "/admin/report-exports", { token: managerToken, body: { reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi", filters: { branchId: other.id } } });
    expect(foreign.status).toBe(403);
    const { token } = await ownerLogin();
    expect((await call("POST", "/admin/report-exports", { token, body: { reportType: "PAYMENT_HISTORY", format: "XLSX", locale: "vi", filters: { branchId: other.id } } })).status).toBe(202);

    await page.context().clearCookies();
    const managerPage = await page.context().newPage();
    await openHistory(managerPage, s.branch, manager.login());
    await expect(managerPage.getByRole("button", { name: h("vi", "exportExcel") })).toBeEnabled();
    await expect(managerPage.getByRole("table").getByRole("row").filter({ hasText: "Khach export-perm" })).toHaveCount(3);
  });

  test("empty branch: the list says so and the export still builds a file with headers and zero totals (P4)", async ({ page }) => {
    test.skip(STORAGE !== "s3", "needs the local S3 (E2E_EXPORT_STORAGE=s3)");
    const branch = await seedBranch("export-empty", TZ);
    await openHistory(page, branch);
    await expect(page.getByText(h("vi", "empty"))).toBeVisible();
    await page.getByRole("button", { name: h("vi", "exportExcel") }).click();
    const getLink = page.getByRole("button", { name: h("vi", "getLink") });
    await expect(async () => {
      await page.getByRole("button", { name: h("vi", "refresh") }).click();
      await expect(getLink).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await getLink.click();
    const href = await page.getByRole("link", { name: h("vi", "download") }).getAttribute("href");
    const sheet = readFirstSheet(Buffer.from(await (await fetch(href!)).arrayBuffer()));
    expect(sheet).toHaveLength(2);
    expect(sheet[0]).toHaveLength(17);
    expect([sheet[1][8], sheet[1][10], sheet[1][11]]).toEqual([0, 0, 0]);
  });
});
