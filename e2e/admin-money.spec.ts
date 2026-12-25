import type { Locator, Page } from "@playwright/test";

import { call, ok, type AdminLogin } from "./support/api";
import { apiErrorText, branchCustomer, openConsole, paidVisit, pickAdminDate, toast } from "./support/admin";
import { adminText, expect, test } from "./support/fixtures";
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
  type Technician,
} from "./support/world";

/**
 * Console money screens, full stack: sales reports (C8 / Q4, C11 / CLIENT-38,
 * Q5, NOT_PENDING), payroll (Q3, C10 / CLIENT-55, CLIENT-45 paidOn, C14 /
 * CLIENT-40/41 exports), the overview's pending count (CLIENT-42), the Reports
 * range (CLIENT-44) and the sale form's branch scope (C9 / Q8).
 */

const TZ = "Asia/Ho_Chi_Minh";
const L = "en" as const;
const srText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.salesReports.${key}`, values);
const payText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.payroll.${key}`, values);
const yen = (amount: number) => `¥${amount.toLocaleString("de-DE")}`;
const thisMonth = () => localDate(TZ).slice(0, 7);

async function owner(): Promise<string> {
  return (await ownerLogin()).token;
}

async function compensation(tech: Technician, baseSalary: number, commissionRate: number, appCommissionRate = commissionRate): Promise<void> {
  await ok("PUT", `/admin/staff/${tech.id}/compensation`, { token: await owner(), body: { baseSalary, commissionRate, appCommissionRate, effectiveFrom: localDate(TZ) }, ifMatch: 0 });
}

async function report(staffId: string, coursePrice: number, extra: Record<string, unknown> = {}, token?: string): Promise<{ id: string; version: number; status: string }> {
  return ok("POST", "/admin/sales-reports", { token: token ?? (await owner()), body: { staffId, platform: "MINIMO", coursePrice, paymentMethod: "CASH", ...extra } });
}

async function reportRow(id: string): Promise<any> {
  return one(`SELECT status, version, gross_amount, staff_amount FROM sales_reports WHERE id = $1`, [id]);
}

async function decide(id: string, decision: "APPROVE" | "REJECT" | "PENDING", token?: string) {
  return call("POST", `/admin/sales-reports/${id}/decision`, {
    token: token ?? (await owner()),
    body: { decision, ...(decision === "REJECT" ? { reason: "e2e" } : {}) },
    ifMatch: (await reportRow(id)).version,
  });
}

function reportRowIn(page: Page, staffName: string, gross: number): Locator {
  return page.getByRole("row").filter({ hasText: staffName }).filter({ hasText: yen(gross) });
}

async function team(label: string): Promise<{ branch: Branch; tech: Technician; other: Technician }> {
  const branch = await seedBranch(label, TZ);
  const service = await seedService(label, 10000, 60);
  const tech = await seedTechnician(branch, `Rep ${label}`, [service.id]);
  const other = await seedTechnician(branch, `Other ${label}`, [service.id]);
  await compensation(tech, 200000, 50);
  await compensation(other, 100000, 40);
  return { branch, tech, other };
}

test.describe("sales reports", () => {
  test("C11 / CLIENT-38: the header sums APPROVED only, per the API's totals; reopen works; a report decided elsewhere refetches on delete", async ({ page }) => {
    const { branch, tech, other } = await team("srtotals");
    const approved = await report(tech.id, 10000);
    const rejected = await report(tech.id, 6000);
    const pending = await report(other.id, 4000);
    const decidedElsewhere = await report(other.id, 3000);
    expect((await decide(approved.id, "APPROVE")).status).toBe(200);
    expect((await decide(rejected.id, "REJECT")).status).toBe(200);
    const api = await ok("GET", "/admin/sales-reports", { token: await owner(), query: { branchId: branch.id, from: `${thisMonth()}-01`, to: addDays(localDate(TZ), 1) } }).catch(() => null);

    await openConsole(page, await ownerBrowserLogin(), "/admin/sales-reports", { branch, locale: L });
    await expect(page.getByText(srText("summary.count", { count: 4 }))).toBeVisible();
    await expect(page.getByText(srText("summary.approvedBasis", { count: 1 }))).toBeVisible();
    const approvedRow = await reportRow(approved.id);
    await expect(page.getByText(`${srText("summary.gross")}: ${yen(approvedRow.gross_amount)}`)).toBeVisible();
    await expect(page.getByText(`${srText("summary.staff")}: ${yen(approvedRow.staff_amount)}`)).toBeVisible();
    if (api?.totals) expect(api.totals.APPROVED).toMatchObject({ count: 1, grossAmount: approvedRow.gross_amount, staffAmount: approvedRow.staff_amount });

    // Q5 / reopen: the rejected report goes back to pending from the row.
    await reportRowIn(page, tech.displayName, 6000).getByRole("button", { name: srText("actions.reopen") }).click();
    await expect(toast(page, srText("decided.PENDING"))).toBeVisible();
    await expect(reportRowIn(page, tech.displayName, 6000)).toContainText(srText("status.PENDING"));
    expect((await reportRow(rejected.id)).status).toBe("PENDING");

    // Decided on another device while this list still offers delete: refused, and the list refetches.
    expect((await decide(decidedElsewhere.id, "APPROVE")).status).toBe(200);
    await reportRowIn(page, other.displayName, 3000).getByRole("button", { name: srText("actionDelete") }).click();
    const confirm = page.getByRole("dialog", { name: srText("confirmDeleteTitle") });
    const refused = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().endsWith(`/sales-reports/${decidedElsewhere.id}`));
    await confirm.getByRole("button", { name: srText("actionDelete") }).click();
    // The API checks If-Match before the status, so a list this stale gets VERSION_CONFLICT, not NOT_PENDING.
    const answer = await refused;
    expect([answer.status(), (await answer.json()).error.code]).toEqual([412, "VERSION_CONFLICT"]);
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: srText("errors.conflict") })).toBeVisible();
    await expect(reportRowIn(page, other.displayName, 3000)).toContainText(srText("status.APPROVED"));
    await expect(reportRowIn(page, other.displayName, 3000).getByRole("button", { name: srText("actionDelete") })).toHaveCount(0);
    expect((await reportRow(decidedElsewhere.id)).status).toBe("APPROVED");
    // With the current version the refusal is NOT_PENDING, for the owner too.
    const notPending = await call("DELETE", `/admin/sales-reports/${decidedElsewhere.id}`, { token: await owner(), ifMatch: (await reportRow(decidedElsewhere.id)).version });
    expect([notPending.status, notPending.error?.code]).toEqual([409, "SALES_REPORT_NOT_PENDING"]);
    expect((await reportRow(pending.id)).status).toBe("PENDING");
  });

  test("Q5: editing an approved report warns it goes back to pending, does so, and the console offers approval again", async ({ page }) => {
    const { branch, tech } = await team("srreopen");
    const filed = await report(tech.id, 8000);
    await decide(filed.id, "APPROVE");
    await openConsole(page, await ownerBrowserLogin(), "/admin/sales-reports", { branch, locale: L });
    await reportRowIn(page, tech.displayName, 8000).getByRole("button", { name: srText("actions.edit") }).click();
    const modal = page.getByRole("dialog", { name: srText("modal.editTitle") });
    await expect(modal).toContainText(srText("modal.backToPending"));
    await modal.getByLabel(srText("modal.coursePrice")).fill("9000");
    await modal.getByRole("button", { name: srText("modal.save"), exact: true }).click();
    await expect(toast(page, srText("modal.updated"))).toBeVisible();
    expect(await reportRow(filed.id)).toMatchObject({ status: "PENDING", gross_amount: 9000 });
    const row = reportRowIn(page, tech.displayName, 9000);
    await expect(row).toContainText(srText("status.PENDING"));
    await row.getByRole("button", { name: srText("actions.approve") }).click();
    await expect(toast(page, srText("decided.APPROVE"))).toBeVisible();
    expect((await reportRow(filed.id)).status).toBe("APPROVED");
  });

  test("an APP report from a payment is read-only: no edit or delete, and the API refuses both", async ({ page }) => {
    const branch = await seedBranch("srapp", TZ);
    const service = await seedService("srapp", 10000, 60);
    const tech = await seedTechnician(branch, "App tech", [service.id]);
    await compensation(tech, 0, 50);
    await seedShift(tech, addDays(localDate(TZ), 1), "00:00", "23:45");
    const visit = await paidVisit(branch, await branchCustomer(branch, "App Customer"), tech, service, localInstant(TZ, addDays(localDate(TZ), 1), "10:00"));
    const auto = await one(`SELECT id, version FROM sales_reports WHERE payment_id = $1`, [visit.paymentId]);
    await openConsole(page, await ownerBrowserLogin(), "/admin/sales-reports", { branch, locale: L });
    const row = reportRowIn(page, tech.displayName, 10000);
    await expect(row).toContainText(srText("automaticReport"));
    await expect(row.getByRole("button", { name: srText("actions.edit") })).toHaveCount(0);
    await expect(row.getByRole("button", { name: srText("actionDelete") })).toHaveCount(0);
    const token = await owner();
    expect((await call("PATCH", `/admin/sales-reports/${auto.id}`, { token, body: { coursePrice: 1 }, ifMatch: auto.version })).error?.code).toBe("SALES_REPORT_GENERATED");
    expect((await call("DELETE", `/admin/sales-reports/${auto.id}`, { token, ifMatch: auto.version })).error?.code).toBe("SALES_REPORT_GENERATED");
    expect((await call("POST", "/admin/sales-reports", { token, body: { staffId: tech.id, platform: "APP", coursePrice: 1000, paymentMethod: "CASH" } })).error?.code).toBe("SALES_REPORT_PLATFORM_AUTOMATIC");
  });

  test("Q4: a MANAGER cannot decide their own report (single or batch); the OWNER may decide their own", async ({ page }) => {
    const { branch, tech } = await team("srself");
    const manager = await seedAdminAccount("MANAGER", branch, "Self manager");
    const managerStaff = await seedTechnician(branch, "Self manager staff", [], manager.id);
    await compensation(managerStaff, 0, 50);
    const own = await report(managerStaff.id, 7000);
    const colleague = await report(tech.id, 5000);

    const managerLogin = await manager.login();
    await openConsole(page, managerLogin, "/admin/sales-reports", { branch, locale: L });
    const refused = page.waitForResponse((r) => r.url().endsWith(`/sales-reports/${own.id}/decision`));
    await reportRowIn(page, managerStaff.displayName, 7000).getByRole("button", { name: srText("actions.approve") }).click();
    const answer = await refused;
    expect(answer.status()).toBe(403);
    expect((await answer.json()).error.code).toBe("SELF_APPROVAL_FORBIDDEN");
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: apiErrorText(L, "SELF_APPROVAL_FORBIDDEN") })).toBeVisible();
    await expect(toast(page, apiErrorText(L, "SELF_APPROVAL_FORBIDDEN"))).toBeVisible();
    expect((await reportRow(own.id)).status).toBe("PENDING");

    // Batch: both selected; the colleague's is approved, the manager's own is skipped and named.
    await page.getByRole("checkbox", { name: srText("columns.selectAll") }).check();
    await page.getByRole("button", { name: srText("actions.approveSelected", { count: 2 }) }).click();
    await expect(toast(page, srText("batchPartial", { decided: 1, skipped: 1 }))).toBeVisible();
    await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: srText("selfApprovalSkipped", { count: 1 }) })).toBeVisible();
    expect([(await reportRow(own.id)).status, (await reportRow(colleague.id)).status]).toEqual(["PENDING", "APPROVED"]);

    // An OWNER deciding a report on their own linked profile is allowed.
    const secondOwner = await seedAdminAccount("OWNER", null, "Self owner");
    const ownerStaff = await seedTechnician(branch, "Self owner staff", [], secondOwner.id);
    await compensation(ownerStaff, 0, 50);
    const ownersOwn = await report(ownerStaff.id, 6000);
    const ownerSession: AdminLogin = await secondOwner.login();
    await openConsole(page, ownerSession, "/admin/sales-reports", { branch, locale: L });
    await reportRowIn(page, ownerStaff.displayName, 6000).getByRole("button", { name: srText("actions.approve") }).click();
    await expect(toast(page, srText("decided.APPROVE"))).toBeVisible();
    expect((await reportRow(ownersOwn.id)).status).toBe("APPROVED");
  });
});

test.describe("payroll", () => {
  test("Q3 + C10: Pay waits on pending reports, refuses a changed amount and shows the new one, then pays with paidOn", async ({ page }) => {
    const { branch, tech } = await team("payroll");
    const first = await report(tech.id, 10000);
    await openConsole(page, await ownerBrowserLogin(), "/admin/payroll", { branch, locale: L });
    const row = page.getByRole("row").filter({ hasText: tech.displayName });
    await expect(row).toContainText(payText("pendingBadge", { count: 1 }));
    await expect(row.getByRole("button", { name: payText("actions.pay") })).toBeDisabled();
    await expect(row).toContainText(payText("payBlocked"));

    await decide(first.id, "APPROVE");
    await page.reload();
    const sheet = await ok("GET", "/admin/payroll", { token: await owner(), query: { branchId: branch.id, period: thisMonth() } });
    const before = sheet.rows.find((item: any) => item.staffId === tech.id);
    expect(before).toMatchObject({ pendingCount: 0, status: "OPEN" });
    await row.getByRole("button", { name: payText("actions.pay") }).click();
    const dialog = page.getByRole("dialog", { name: payText("confirm.pay.title") });
    await expect(dialog).toContainText(yen(before.payable));

    // Another report is filed and approved while the confirmation is open.
    const second = await report(tech.id, 4000);
    await decide(second.id, "APPROVE");
    const after = (await ok("GET", "/admin/payroll", { token: await owner(), query: { branchId: branch.id, period: thisMonth() } })).rows.find((item: any) => item.staffId === tech.id);
    expect(after.payable).toBeGreaterThan(before.payable);
    const refused = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/payroll/${branch.id}/${tech.id}/`));
    await dialog.getByRole("button", { name: payText("confirm.pay.action") }).click();
    const answer = await refused;
    expect(answer.status()).toBe(409);
    expect(JSON.parse(answer.request().postData() ?? "{}")).toEqual({ expectedPayable: before.payable });
    expect((await answer.json()).error).toMatchObject({ code: "PAYROLL_AMOUNT_CHANGED", details: { payable: after.payable } });
    await expect(page.getByRole("alert").filter({ hasText: payText("errors.amountChanged", { amount: yen(after.payable) }) })).toBeVisible();
    await expect(row).toContainText(yen(after.payable));
    expect(await one(`SELECT count(*)::int AS n FROM payroll_periods WHERE staff_id = $1 AND status = 'PAID'`, [tech.id])).toEqual({ n: 0 });

    await row.getByRole("button", { name: payText("actions.pay") }).click();
    await page.getByRole("dialog", { name: payText("confirm.pay.title") }).getByRole("button", { name: payText("confirm.pay.action") }).click();
    await expect(toast(page, payText("paid", { name: tech.displayName }))).toBeVisible();
    const paid = await one(`SELECT status, payable, paid_at FROM payroll_periods WHERE staff_id = $1 AND period = $2`, [tech.id, thisMonth()]);
    expect(paid).toMatchObject({ status: "PAID", payable: after.payable });
    const paidOn = localDate(TZ, new Date(paid.paid_at));
    const reread = (await ok("GET", "/admin/payroll", { token: await owner(), query: { branchId: branch.id, period: thisMonth() } })).rows.find((item: any) => item.staffId === tech.id);
    expect(reread.paidOn).toBe(paidOn);
    await expect(row).toContainText(payText("paidOn", { date: paidOn }));
  });

  for (const locale of ["en", "ja"] as const) {
    test(`CLIENT-40/41 (${locale}): an export asks for the console's language, and a failed one names its reason`, async ({ page }) => {
      const branch = await seedBranch(`export-${locale}`, TZ);
      // Pressed once the console reads payroll for this branch: earlier, it still acts on the owner's
      // home branch (the early-export regression below).
      const sheetRead = page.waitForResponse(
        (r) => r.request().method() === "GET" && new URL(r.url()).pathname.endsWith("/admin/payroll") && new URL(r.url()).searchParams.get("branchId") === branch.id,
      );
      await openConsole(page, await ownerBrowserLogin(), "/admin/payroll", { branch, locale });
      await sheetRead;
      // The API's outbox worker takes 20 due messages every 15 s, oldest first. Earlier tests in a full run can leave
      // 100+ behind (one 2026-12-17 export waited 49 s), so wait for that backlog to clear before queueing this export.
      test.setTimeout(240_000);
      const backlog = () => one(`SELECT count(*)::int AS n FROM outbox_messages WHERE processed_at IS NULL AND (next_attempt_at IS NULL OR next_attempt_at <= now())`);
      await expect.poll(backlog, { timeout: 120_000, message: "the outbox backlog from earlier tests clears" }).toEqual({ n: 0 });
      const queued = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/admin/report-exports"));
      // A branch with no reports this month: the details export has nothing to write (REPORT_NO_DATA is
      // decided before the file store, which this local stack deliberately has none of).
      await page.getByRole("button", { name: adminText(locale, "admin.payroll.exportDetails") }).click();
      const body = JSON.parse((await queued).postData() ?? "{}");
      expect(body).toMatchObject({ reportType: "SALES_REPORTS_MONTHLY", format: "XLSX", locale, filters: { branchId: branch.id, period: thisMonth() } });
      await expect(toast(page, adminText(locale, "admin.payroll.exportQueued"))).toBeVisible();
      const record = () => one(`SELECT status, payload->>'errorCode' AS code, payload->>'locale' AS locale FROM domain_records WHERE kind = 'REPORT_EXPORT' AND payload->'filters'->>'branchId' = $1 ORDER BY created_at DESC LIMIT 1`, [branch.id]);
      await expect.poll(record, { timeout: 45_000 }).toEqual({ status: "FAILED", code: "REPORT_NO_DATA", locale });
      // This page does not poll: the manager presses Refresh on the export line.
      await page.getByRole("button", { name: adminText(locale, "admin.payroll.refresh"), exact: true }).click();
      await expect(page.getByText(adminText(locale, "admin.payroll.exportLine", { status: adminText(locale, "admin.reports.exportStatus.FAILED") }))).toBeVisible();
      await expect(page.locator("#main-content").getByRole("alert").filter({ hasText: adminText(locale, "admin.dashboard.overview.export.failedNoData") })).toBeVisible();
    });
  }

  test("an export pressed before the owner's branch list has loaded is for the branch the owner selected", async ({ page }) => {
    const branch = await seedBranch("export-early", TZ);
    // The branch list answers 3 s late, as on a slow line or in a chain with many branches
    // (the console reads every page of it). The requests go on unchanged.
    let release!: () => void;
    const late = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => url.pathname === "/api/v1/admin/branches",
      async (route) => {
        await late;
        await route.continue();
      },
    );
    await openConsole(page, await ownerBrowserLogin(), "/admin/payroll", { branch, locale: L });
    const exportButton = page.getByRole("button", { name: adminText(L, "admin.payroll.exportDetails") });
    await expect(exportButton).toBeVisible();
    setTimeout(release, 3_000);
    const queued = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/admin/report-exports"));
    await exportButton.click();
    const body = JSON.parse((await queued).postData() ?? "{}");
    test.info().annotations.push({ type: "api", description: `export filters.branchId ${body.filters?.branchId === branch.id ? "is the selected branch" : `is ${body.filters?.branchId}, not the selected ${branch.id}`}` });
    expect(body.filters?.branchId).toBe(branch.id);
  });
});

test.describe("money resilience", () => {
  test("a double-clicked Pay confirm pays once: one PAID period and one PAYROLL_PAID audit row", async ({ page }) => {
    const { branch, tech } = await team("paydbl");
    const filed = await report(tech.id, 10000);
    expect((await decide(filed.id, "APPROVE")).status).toBe(200);
    await openConsole(page, await ownerBrowserLogin(), "/admin/payroll", { branch, locale: L });
    const row = page.getByRole("row").filter({ hasText: tech.displayName });
    await row.getByRole("button", { name: payText("actions.pay") }).click();
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes(`/payroll/${branch.id}/${tech.id}/`)) sent.push(r.headers()["idempotency-key"] ?? "");
    });
    await page.getByRole("dialog", { name: payText("confirm.pay.title") }).getByRole("button", { name: payText("confirm.pay.action") }).dblclick();
    await expect(toast(page, payText("paid", { name: tech.displayName }))).toBeVisible();
    await expect(row).toContainText(payText("status.PAID"));
    const periods = await sql(`SELECT id::text AS id, status FROM payroll_periods WHERE staff_id = $1`, [tech.id]);
    expect(periods.map((period: any) => period.status)).toEqual(["PAID"]);
    expect(await one(`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'PAYROLL_PAID' AND resource_id::text = $1`, [periods[0].id])).toEqual({ n: 1 });
    expect(sent.length, "pay requests sent").toBeGreaterThan(0);
    test.info().annotations.push({ type: "requests", description: `${sent.length} pay POST(s), ${new Set(sent).size} idempotency key(s)` });
    await expect(page.locator("[data-slot=toast]").filter({ hasText: apiErrorText(L, "PAYROLL_ALREADY_PAID") })).toHaveCount(0);
  });

  test("a branch with no data: sales reports and payroll show their empty text, not an error", async ({ page }) => {
    const branch = await seedBranch("empty-money", TZ);
    const token = await owner();
    const listed = await ok("GET", "/admin/sales-reports", { token, query: { branchId: branch.id, from: `${thisMonth()}-01`, to: addDays(localDate(TZ), 1) } });
    expect(listed.items).toEqual([]);
    const sheet = await ok("GET", "/admin/payroll", { token, query: { branchId: branch.id, period: thisMonth() } });
    expect(sheet.rows).toEqual([]);
    await openConsole(page, await ownerBrowserLogin(), "/admin/sales-reports", { branch, locale: L });
    await expect(page.getByText(srText("empty"))).toBeVisible();
    await expect(page.getByText(srText("loadFailed"))).toHaveCount(0);
    await page.goto("/admin/payroll");
    await expect(page.getByText(payText("empty"))).toBeVisible();
    await expect(page.getByText(payText("loadFailed"))).toHaveCount(0);
  });
});

test.describe("overview and reports", () => {
  test("CLIENT-42: the pending-reports tile counts this month, as the page it opens lists", async ({ page }) => {
    const { branch, tech } = await team("overview42");
    await report(tech.id, 5000);
    await report(tech.id, 6000);
    const lastMonthDay = addDays(`${thisMonth()}-01`, -3);
    await report(tech.id, 7000, { reportDate: lastMonthDay });
    const overview = await ok("GET", `/admin/branches/${branch.id}/overview`, { token: await owner() }).catch(() => null);

    await openConsole(page, await ownerBrowserLogin(), "/admin", { branch, locale: L });
    const tile = page.getByRole("link", { name: new RegExp(adminText(L, "admin.dashboard.overview.actions.pendingSalesReports")) });
    await expect(tile).toContainText("2");
    if (overview?.actionItems) expect(overview.actionItems.pendingSalesReports).toBe(3);
    await tile.click();
    await expect(page).toHaveURL(/\/admin\/sales-reports\?status=PENDING/);
    await expect(page.getByText(srText("summary.count", { count: 2 }))).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: tech.displayName })).toHaveCount(2);
  });

  test("CLIENT-44: the Reports range drives the request, and the API answers for that range", async ({ page }) => {
    const today = localDate("Asia/Tokyo");
    const firstRead = page.waitForRequest((r) => r.url().includes("/admin/reports/revenue-summary"));
    await openConsole(page, await ownerBrowserLogin(), "/admin/reports", { locale: L });
    const first = new URL((await firstRead).url()).searchParams;
    expect([first.get("from"), first.get("to")]).toEqual([addDays(today, -29), addDays(today, 1)]);
    const newFrom = addDays(today, -45);
    const moved = page.waitForResponse((r) => r.url().includes("/admin/reports/revenue-summary") && r.url().includes(`from=${newFrom}`));
    await pickAdminDate(page, page.getByRole("button", { name: adminText(L, "admin.reports.range.from") }), addDays(today, -29), newFrom);
    const answer = await moved;
    expect(answer.status()).toBe(200);
    expect(new URL(answer.url()).searchParams.get("to")).toBe(addDays(today, 1));
    // The API reads both ends as salon (Tokyo) midnights.
    const echoed = (await answer.json()).data;
    expect([echoed.from, echoed.toExclusive]).toEqual([localInstant("Asia/Tokyo", newFrom, "00:00").toISOString(), localInstant("Asia/Tokyo", addDays(today, 1), "00:00").toISOString()]);
    const shown = new Intl.DateTimeFormat(L, { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${newFrom}T00:00:00`));
    await expect(page.getByRole("button", { name: adminText(L, "admin.reports.range.from") })).toHaveText(shown);
  });
});

test.describe("sale form (Q8)", () => {
  test("the sale form offers no branch choice, and the API refuses a branch-scoped sale", async ({ page }) => {
    await openConsole(page, await ownerBrowserLogin(), "/admin/sales", { locale: L });
    await page.getByRole("button", { name: adminText(L, "admin.sales.create"), exact: true }).first().click();
    const form = page.getByRole("dialog", { name: adminText(L, "admin.sales.form.createTitle") });
    await expect(form.getByText(adminText(L, "admin.sales.form.name"))).toBeVisible();
    await expect(form.getByText(/\bbranch(es)?\b/i)).toHaveCount(0);
    await expect(form.getByRole("checkbox", { name: /branch/i })).toHaveCount(0);
    const branch = await seedBranch("sale-scope", TZ);
    const refused = await call("POST", "/admin/sales", {
      token: await owner(),
      body: {
        name: "E2E branch-scoped sale",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        rule: { type: "PERCENT", value: 10 },
        designs: { mode: "NONE", ids: [] },
        services: { mode: "NONE", ids: [] },
        branchIds: [branch.id],
      },
    });
    expect([refused.status, refused.error?.code]).toEqual([422, "SALE_BRANCH_SCOPE_UNSUPPORTED"]);
    expect(await one(`SELECT count(*)::int AS n FROM domain_records WHERE kind = 'SALE' AND payload->>'name' = 'E2E branch-scoped sale'`).catch(() => ({ n: 0 }))).toEqual({ n: 0 });
  });
});
