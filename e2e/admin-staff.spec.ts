import type { Locator, Page } from "@playwright/test";

import { adminLogin, ok } from "./support/api";
import {
  apiErrorText,
  branchCustomer,
  counterBooking,
  detailPanel,
  openConsole,
  pickAdminOption,
  pickAdminTime,
  toast,
  transition,
} from "./support/admin";
import { adminText, expect, test } from "./support/fixtures";
import {
  addDays,
  localDate,
  localInstant,
  one,
  ownerBrowserLogin,
  ownerLogin,
  RUN,
  seedAdminAccount,
  seedBranch,
  seedService,
  seedShift,
  seedTechnician,
  sql,
  TEMP_PASSWORD,
  type Branch,
  type Service,
  type Technician,
} from "./support/world";

/**
 * Console Staff screen, full stack: CLIENT-20, 21, 22, 23, 43, contracts
 * C1 (SHIFT_HAS_APPOINTMENTS, F1 links), C3 (SKILL_IN_USE), C4
 * (LEAVE_HAS_STARTED_APPOINTMENTS), C12, C13.
 */

const TZ = "Asia/Ho_Chi_Minh";
const L = "en" as const;
const staffText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.staff.${key}`, values);
const commonText = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.common.${key}`, values);
const at = (date: string, time: string) => localInstant(TZ, date, time);
const ddmmyyyy = (date: string) => date.split("-").reverse().join("/");

/** A shift made through the API, as the console makes it (it carries its version). */
async function apiShift(branch: Branch, tech: Technician, date: string, start: string, end: string): Promise<{ id: string; version: number }> {
  const { token } = await ownerLogin();
  return ok("POST", `/admin/branches/${branch.id}/shifts`, {
    token,
    body: { staffId: tech.id, localDate: date, startLocalTime: start, endLocalTime: end, type: "WORK" },
  });
}

async function shiftRow(id: string): Promise<any> {
  return one(`SELECT id, local_date::text AS local_date, start_local_time::text AS start, end_local_time::text AS end, version FROM staff_shifts WHERE id = $1`, [id]).catch(() => null);
}

/**
 * Opens a technician by deep link. Since FE #88 the detail is a drawer with tabs: the
 * shifts live under "Shifts" (month calendar by default; these tests read the list view)
 * and the skills under "Services".
 */
async function openStaff(page: Page, branch: Branch, staffId: string, tab: "shifts" | "skills" = "shifts"): Promise<Locator> {
  await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}&id=${staffId}`, { branch, locale: L });
  const drawer = page.getByRole("dialog").filter({ has: page.getByRole("tablist", { name: staffText("drawer.tabsLabel") }) });
  await drawer.getByRole("tab", { name: staffText(`drawer.tabs.${tab}`) }).click();
  if (tab === "skills") {
    await expect(page.locator("section[aria-labelledby=staff-skills-heading]")).toBeVisible();
    return page.locator("section[aria-labelledby=staff-skills-heading]");
  }
  await drawer.getByRole("button", { name: staffText("shifts.calendar.viewList"), exact: true }).click();
  const shifts = page.locator("section[aria-labelledby=staff-shifts-heading]");
  await expect(shifts.getByRole("heading", { name: staffText("shifts.heading") })).toBeVisible();
  return shifts;
}

/** Presses a day in the shift calendar, stepping to the next month when the day is not shown. */
async function pressDay(dialog: Locator, date: string): Promise<void> {
  const label = new Intl.DateTimeFormat(L, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  const day = dialog.getByRole("button", { name: label, exact: true });
  if (!(await day.count())) {
    const [year, month] = date.split("-").map(Number);
    const title = new Intl.DateTimeFormat(L, { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
    await dialog.getByRole("button", { name: title, exact: true }).click();
  }
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
}

async function salon(label: string): Promise<{ branch: Branch; service: Service; today: string; tomorrow: string }> {
  const branch = await seedBranch(label, TZ);
  const service = await seedService(label, 4000, 60);
  const today = localDate(TZ);
  return { branch, service, today, tomorrow: addDays(today, 1) };
}

test.describe("shifts", () => {
  test("CLIENT-20: a bulk create skips a day taken meanwhile, says so once, and raises no error toast", async ({ page }) => {
    const { branch, service, today } = await salon("bulk");
    const tech = await seedTechnician(branch, "Bulk tech", [service.id]);
    const days = [addDays(today, 3), addDays(today, 4), addDays(today, 5)];
    const shifts = await openStaff(page, branch, tech.id);
    await shifts.getByRole("button", { name: staffText("shifts.addShift") }).click();
    const dialog = page.getByRole("dialog", { name: staffText("shifts.addShift") });
    await pickAdminTime(page, dialog.getByRole("button", { name: staffText("shifts.start") }), "09:00");
    await pickAdminTime(page, dialog.getByRole("button", { name: staffText("shifts.end") }), "17:00");
    for (const day of days) await pressDay(dialog, day);

    // Another manager rosters the middle day while this dialog is open.
    await apiShift(branch, tech, days[1], "08:00", "12:00");
    const overlaps: number[] = [];
    page.on("response", (r) => {
      if (r.request().method() === "POST" && r.url().endsWith(`/branches/${branch.id}/shifts`) && r.status() === 409) overlaps.push(r.status());
    });
    await dialog.getByRole("button", { name: staffText("shifts.saveCount", { count: 3 }) }).click();
    await expect(toast(page, commonText("shiftsCreatedSkipped", { created: 2, skipped: 1 }))).toBeVisible();
    expect(overlaps, "the API refused the taken day").toHaveLength(1);
    await expect(toast(page, apiErrorText(L, "SHIFT_OVERLAP"))).toHaveCount(0);
    const rows = await sql(`SELECT local_date::text AS d, start_local_time::text AS s FROM staff_shifts WHERE staff_id = $1 ORDER BY local_date`, [tech.id]);
    expect(rows.map((row: any) => `${row.d} ${row.s.slice(0, 5)}`)).toEqual([`${days[0]} 09:00`, `${days[1]} 08:00`, `${days[2]} 09:00`]);
  });

  test("edit and delete send the shift's version; a stale one reloads the roster and changes nothing", async ({ page }) => {
    const { branch, service, today } = await salon("ifmatch");
    const tech = await seedTechnician(branch, "Ifmatch tech", [service.id]);
    const day = addDays(today, 3);
    const shift = await apiShift(branch, tech, day, "09:00", "17:00");
    const shifts = await openStaff(page, branch, tech.id);

    const patch = page.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith(`/shifts/${shift.id}`));
    await shifts.getByRole("button", { name: staffText("shifts.editShift", { date: ddmmyyyy(day) }) }).click();
    let dialog = page.getByRole("dialog", { name: staffText("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: staffText("shifts.end") }), "18:00");
    await dialog.getByRole("button", { name: staffText("shifts.save"), exact: true }).click();
    expect((await patch).headers()["if-match"]).toContain(String(shift.version));
    await expect(toast(page, commonText("shiftUpdated"))).toBeVisible();
    const saved = await shiftRow(shift.id);
    expect(saved.end.slice(0, 5)).toBe("18:00");
    expect(saved.version).toBe(shift.version + 1);

    // Changed on another device: the console's copy is now one version behind.
    const { token } = await ownerLogin();
    await ok("PATCH", `/admin/branches/${branch.id}/shifts/${shift.id}`, { token, body: { endLocalTime: "19:00" }, ifMatch: saved.version });
    await shifts.getByRole("button", { name: staffText("shifts.editShift", { date: ddmmyyyy(day) }) }).click();
    dialog = page.getByRole("dialog", { name: staffText("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: staffText("shifts.end") }), "16:00");
    const stale = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().endsWith(`/shifts/${shift.id}`));
    await dialog.getByRole("button", { name: staffText("shifts.save"), exact: true }).click();
    expect((await stale).status()).toBe(412);
    await expect(dialog).toHaveCount(0);
    await expect(shifts.getByText("09:00 → 19:00")).toBeVisible();
    expect((await shiftRow(shift.id)).end.slice(0, 5)).toBe("19:00");

    await shifts.getByRole("button", { name: staffText("shifts.deleteShift", { date: ddmmyyyy(day) }) }).click();
    dialog = page.getByRole("dialog", { name: staffText("shifts.deleteTitle") });
    const del = page.waitForRequest((r) => r.method() === "DELETE" && r.url().endsWith(`/shifts/${shift.id}`));
    await dialog.getByRole("button", { name: staffText("shifts.confirmDelete"), exact: true }).click(); // FE #88: the list delete opens the confirm step
    expect((await del).headers()["if-match"]).toBeTruthy();
    await expect(toast(page, commonText("shiftDeleted"))).toBeVisible();
    expect(await shiftRow(shift.id)).toBeNull();
    await expect(shifts.getByText(staffText("shifts.empty"))).toBeVisible();
  });

  test("F1: SHIFT_HAS_APPOINTMENTS names each stranded booking with a link that opens it", async ({ page, context }) => {
    const { branch, service, tomorrow } = await salon("stranded");
    const tech = await seedTechnician(branch, "Stranded tech", [service.id]);
    const shift = await apiShift(branch, tech, tomorrow, "08:00", "20:00");
    const morning = await branchCustomer(branch, "Khach Sang");
    const afternoon = await branchCustomer(branch, "Khach Chieu");
    const early = await counterBooking(branch, morning.id, tech, service, at(tomorrow, "09:00"));
    const late = await counterBooking(branch, afternoon.id, tech, service, at(tomorrow, "15:00"));
    const shifts = await openStaff(page, branch, tech.id);

    // Shrinking the shift to the morning strands the afternoon booking only.
    await shifts.getByRole("button", { name: staffText("shifts.editShift", { date: ddmmyyyy(tomorrow) }) }).click();
    let dialog = page.getByRole("dialog", { name: staffText("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: staffText("shifts.end") }), "12:00");
    await dialog.getByRole("button", { name: staffText("shifts.save"), exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(staffText("shifts.hasAppointments", { count: 1 }));
    await expect(dialog.getByRole("link")).toHaveCount(1);
    await expect(dialog.getByRole("link", { name: staffText("shifts.openBooking", { ref: late.id.slice(0, 8) }) })).toHaveAttribute("href", `/admin/appointments?id=${late.id}`);
    await expect(toast(page, apiErrorText(L, "SHIFT_HAS_APPOINTMENTS"))).toHaveCount(0);
    await dialog.getByRole("button", { name: staffText("shifts.cancel") }).click();

    // Deleting it strands both; each link opens its own booking in a new tab.
    await shifts.getByRole("button", { name: staffText("shifts.deleteShift", { date: ddmmyyyy(tomorrow) }) }).click();
    dialog = page.getByRole("dialog", { name: staffText("shifts.deleteTitle") });
    await dialog.getByRole("button", { name: staffText("shifts.confirmDelete"), exact: true }).click(); // FE #88: the list delete opens the confirm step
    await expect(dialog.getByRole("alert")).toHaveText(staffText("shifts.hasAppointments", { count: 2 }));
    await expect(dialog.getByRole("link")).toHaveCount(2);
    for (const [booking, customer] of [[early, morning], [late, afternoon]] as const) {
      const opened = context.waitForEvent("page");
      await dialog.getByRole("link", { name: staffText("shifts.openBooking", { ref: booking.id.slice(0, 8) }) }).click();
      const tab = await opened;
      await expect(detailPanel(tab, L).getByRole("heading", { name: customer.displayName })).toBeVisible();
      await tab.close();
    }
    const kept = await shiftRow(shift.id);
    expect(kept).not.toBeNull();
    expect([kept.start.slice(0, 5), kept.end.slice(0, 5)]).toEqual(["08:00", "20:00"]);
  });
});

test.describe("skills (C3, CLIENT-21)", () => {
  test("removing a skill a booking needs is refused with its link; another removal saves, and the next edit is not stale", async ({ page }) => {
    const { branch, service, tomorrow } = await salon("skills");
    const spare = await seedService("skills spare", 3000, 30);
    const tech = await seedTechnician(branch, "Skills tech", [service.id, spare.id]);
    await apiShift(branch, tech, tomorrow, "08:00", "20:00");
    const booking = await counterBooking(branch, (await branchCustomer(branch, "Khach Skill")).id, tech, service, at(tomorrow, "10:00"));
    const skills = await openStaff(page, branch, tech.id, "skills");

    await skills.getByRole("checkbox", { name: service.name }).uncheck();
    const refused = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes(`/staff/${tech.id}/`));
    await skills.getByRole("button", { name: staffText("skills.submit") }).click();
    const answer = await refused;
    expect(answer.status()).toBe(409);
    expect((await answer.json()).error).toMatchObject({ code: "SKILL_IN_USE", affectedAppointmentIds: [booking.id] });
    await expect(skills.getByRole("alert")).toHaveText(staffText("skills.inUse", { count: 1 }));
    await expect(skills.getByRole("link", { name: staffText("shifts.openBooking", { ref: booking.id.slice(0, 8) }) })).toBeVisible();
    expect((await one(`SELECT service_ids FROM staff WHERE id = $1`, [tech.id])).service_ids).toContain(service.id);

    await skills.getByRole("checkbox", { name: service.name }).check();
    await skills.getByRole("checkbox", { name: spare.name }).uncheck();
    await skills.getByRole("button", { name: staffText("skills.submit") }).click();
    await expect(toast(page, commonText("skillsSaved"))).toBeVisible();
    expect((await one(`SELECT service_ids FROM staff WHERE id = $1`, [tech.id])).service_ids).toEqual([service.id]);

    // CLIENT-21: the save bumped the profile's version; an edit right after must not be refused.
    // FE #88: the row's Edit opens the drawer; the drawer header's Edit opens the edit form.
    await page.getByRole("dialog").getByRole("button", { name: staffText("editAction"), exact: true }).click();
    const edit = page.getByRole("dialog", { name: staffText("edit.title") });
    const renamed = `Skills renamed ${RUN}`;
    await edit.getByRole("textbox", { name: staffText("edit.name") }).fill(renamed);
    await edit.getByRole("button", { name: staffText("edit.save"), exact: true }).click();
    await expect(edit).toHaveCount(0);
    expect((await one(`SELECT display_name FROM staff WHERE id = $1`, [tech.id])).display_name).toBe(renamed);
  });
});

test.describe("leave approval (C4)", () => {
  async function leaveFloor(label: string) {
    const { branch, service, tomorrow } = await salon(label);
    const away = await seedTechnician(branch, `Away ${label}`, [service.id]);
    const cover = await seedTechnician(branch, `Cover ${label}`, [service.id]);
    await apiShift(branch, away, tomorrow, "08:00", "20:00");
    await apiShift(branch, cover, tomorrow, "08:00", "20:00");
    const { token } = await ownerLogin();
    const leave = await ok("POST", `/admin/branches/${branch.id}/leave-requests`, { token, body: { staffId: away.id, from: tomorrow, to: tomorrow, reason: "Family" } });
    return { branch, service, tomorrow, away, cover, leave };
  }

  test("CANCEL is refused while a booking has started and names it; REASSIGN approves and moves every booking", async ({ page }) => {
    const { branch, service, tomorrow, away, cover, leave } = await leaveFloor("leavestart");
    const started = await counterBooking(branch, (await branchCustomer(branch, "Khach Started")).id, away, service, at(tomorrow, "10:00"));
    await transition(branch, started.id, "check-in");
    const waiting = await counterBooking(branch, (await branchCustomer(branch, "Khach Waiting")).id, away, service, at(tomorrow, "14:00"));
    const shifts = await openStaff(page, branch, away.id);

    await shifts.getByRole("button", { name: staffText("shifts.approve") }).click();
    const dialog = page.getByRole("dialog", { name: staffText("shifts.resolution.title") });
    await expect(dialog.getByText(staffText("shifts.resolution.affected", { count: 2 }))).toBeVisible();
    await dialog.getByRole("radio", { name: staffText("shifts.resolution.cancel", { count: 2 }) }).check({ force: true });
    const refused = page.waitForResponse((r) => r.url().endsWith(`/leave-requests/${leave.id}/decision`));
    await dialog.getByRole("button", { name: staffText("shifts.resolution.confirm") }).click();
    const answer = await refused;
    expect(answer.status()).toBe(409);
    expect((await answer.json()).error).toMatchObject({ code: "LEAVE_HAS_STARTED_APPOINTMENTS", affectedAppointmentIds: [started.id] });
    await expect(dialog.getByRole("alert")).toHaveText(staffText("shifts.resolution.started", { count: 1 }));
    await expect(dialog.getByRole("link")).toHaveCount(1);
    await expect(dialog.getByRole("radio", { name: staffText("shifts.resolution.cancel", { count: 2 }) })).toBeDisabled();
    expect((await one(`SELECT status FROM domain_records WHERE external_key = $1`, [leave.id])).status).toBe("PENDING");

    await dialog.getByRole("radio", { name: staffText("shifts.resolution.reassign") }).check({ force: true });
    await pickAdminOption(page, dialog.getByRole("button", { name: new RegExp(staffText("shifts.resolution.replacement")) }), cover.displayName);
    await dialog.getByRole("button", { name: staffText("shifts.resolution.confirm") }).click();
    await expect(toast(page, commonText("leaveApproved"))).toBeVisible();
    expect((await one(`SELECT status FROM domain_records WHERE external_key = $1`, [leave.id])).status).toBe("APPROVED");
    const moved = await sql(`SELECT id, staff_id, status FROM appointments WHERE id = ANY($1::uuid[]) ORDER BY starts_at`, [[started.id, waiting.id]]);
    expect(moved.map((row: any) => [row.staff_id, row.status])).toEqual([[cover.id, "CHECKED_IN"], [cover.id, "CONFIRMED"]]);
  });

  test("CANCEL approves the leave and cancels the bookings it overlaps", async ({ page }) => {
    const { branch, service, tomorrow, away } = await leaveFloor("leavecancel");
    const booking = await counterBooking(branch, (await branchCustomer(branch, "Khach Leave")).id, away, service, at(tomorrow, "11:00"));
    const shifts = await openStaff(page, branch, away.id);
    await shifts.getByRole("button", { name: staffText("shifts.approve") }).click();
    const dialog = page.getByRole("dialog", { name: staffText("shifts.resolution.title") });
    await dialog.getByRole("radio", { name: staffText("shifts.resolution.cancel", { count: 1 }) }).check({ force: true });
    await dialog.getByRole("button", { name: staffText("shifts.resolution.confirm") }).click();
    await expect(toast(page, commonText("leaveApproved"))).toBeVisible();
    expect((await one(`SELECT status FROM appointments WHERE id = $1`, [booking.id])).status).toMatch(/^CANCELLED/);
    await expect(shifts.getByText(`Family · ${staffText("shifts.requestStatus.APPROVED")}`)).toBeVisible();
  });
});

test.describe("roster and accounts (C12, C13)", () => {
  test("CLIENT-22: the roster shows a technician's phone and finds them by it", async ({ page }) => {
    const { branch } = await salon("phone");
    const withLogin = await seedAdminAccount("STAFF", branch, "Phone tech");
    await seedTechnician(branch, "Phone other", []);
    await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}`, { branch, locale: L });
    const table = page.getByRole("table");
    await expect(table.getByRole("row").filter({ hasText: withLogin.displayName })).toContainText(withLogin.phone);
    await page.getByRole("searchbox", { name: staffText("searchLabel") }).fill(withLogin.phone);
    await expect(table.getByRole("row").filter({ hasText: RUN })).toHaveCount(1);
    await expect(table.getByRole("row").filter({ hasText: withLogin.displayName })).toBeVisible();
    const listed = await ok("GET", "/admin/staff", { token: (await ownerLogin()).token, query: { branchId: branch.id, q: withLogin.phone } });
    expect(listed.items.map((item: any) => item.id)).toEqual([(await one(`SELECT id FROM staff WHERE account_id = $1`, [withLogin.id])).id]);
  });

  test("CLIENT-23: a login given from Accounts to an existing technician keeps one profile and its history", async ({ page }) => {
    const { branch, service, tomorrow } = await salon("linklogin");
    const tech = await seedTechnician(branch, "Linked tech", [service.id]);
    await apiShift(branch, tech, tomorrow, "08:00", "20:00");
    const history = await counterBooking(branch, (await branchCustomer(branch, "Khach Linked")).id, tech, service, at(tomorrow, "10:00"));
    const phone = `071${String(Date.now()).slice(-7)}`;

    await openConsole(page, await ownerBrowserLogin(), "/admin/accounts", { branch, locale: L });
    await page.getByRole("button", { name: adminText(L, "admin.accounts.add"), exact: true }).click();
    const modal = page.getByRole("dialog", { name: adminText(L, "admin.accounts.modal.addTitle") });
    await modal.getByLabel(adminText(L, "admin.accounts.modal.phone")).fill(phone);
    await modal.getByLabel(adminText(L, "admin.accounts.modal.displayName")).fill(tech.displayName);
    await pickAdminOption(page, modal.getByRole("button", { name: new RegExp(adminText(L, "admin.accounts.columns.role")) }), adminText(L, "admin.accounts.role.STAFF"));
    await pickAdminOption(page, modal.getByRole("button", { name: new RegExp(adminText(L, "admin.accounts.modal.staffProfile")) }), tech.displayName);
    await modal.getByLabel(adminText(L, "admin.accounts.modal.tempPassword")).fill(TEMP_PASSWORD);
    const branchBox = modal.getByRole("checkbox", { name: branch.name });
    if (!(await branchBox.isChecked())) await branchBox.check();
    const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/admin/accounts"));
    await modal.getByRole("button", { name: adminText(L, "admin.accounts.modal.add"), exact: true }).click();
    const answer = await created;
    expect(answer.status()).toBe(201);
    expect(JSON.parse(answer.request().postData() ?? "{}")).toMatchObject({ role: "STAFF", staffId: tech.id });
    const account = await one(`SELECT id FROM user_accounts WHERE phone = $1`, [phone]);
    expect((await sql(`SELECT id, account_id FROM staff WHERE branch_id = $1 AND display_name = $2`, [branch.id, tech.displayName])).map((row: any) => [row.id, row.account_id])).toEqual([[tech.id, account.id]]);

    // The new login is the technician: it sees the booking made before the link.
    const login = await adminLogin(phone);
    const seen = await ok("GET", `/admin/branches/${branch.id}/appointments`, { token: login.token });
    expect(seen.items.map((item: any) => item.id)).toContain(history.id);
  });
});

test.describe("overview staff panel (CLIENT-43)", () => {
  test("lists every technician past 20 and marks only those rostered today as working", async ({ page }) => {
    const { branch, service, today } = await salon("overview43");
    const techs: Technician[] = [];
    for (let index = 0; index < 22; index++) techs.push(await seedTechnician(branch, `Panel${String(index).padStart(2, "0")}`, [service.id]));
    for (const tech of techs.slice(0, 21)) await seedShift(tech, today, "00:00", "23:45");
    await openConsole(page, await ownerBrowserLogin(), "/admin", { branch, locale: L });
    const cards = page.locator("article").filter({ has: page.getByRole("heading", { name: new RegExp(`Panel\\d\\d ${RUN}`) }) });
    await expect(cards).toHaveCount(22);
    const working = adminText(L, "admin.dashboard.staff.working");
    const off = adminText(L, "admin.dashboard.staff.off");
    await expect(cards.filter({ hasText: techs[21].displayName })).toContainText(off);
    await expect(cards.filter({ has: page.getByText(working, { exact: true }) })).toHaveCount(21);
    await expect(cards.filter({ has: page.getByText(off, { exact: true }) })).toHaveCount(1);
    const rostered = await one(`SELECT count(DISTINCT staff_id)::int AS n FROM staff_shifts WHERE branch_id = $1 AND local_date = $2 AND type = 'WORK'`, [branch.id, today]);
    expect(rostered.n).toBe(21);
  });
});

