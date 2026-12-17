import type { Locator, Page } from "@playwright/test";

import { ok } from "./support/api";
import { branchCustomer, counterBooking, openConsole, pickAdminTime, toast } from "./support/admin";
import { closeDb } from "./support/db";
import { adminText, expect, knownFailure, test } from "./support/fixtures";
import {
  addDays,
  localDate,
  localInstant,
  one,
  ownerBrowserLogin,
  ownerLogin,
  seedBranch,
  seedService,
  seedTechnician,
  sql,
  type Branch,
  type Technician,
} from "./support/world";

/**
 * Staff detail drawer, full stack: FE #88 (docs/specs/staff-detail-drawer/SPEC.md,
 * layout + revision 2: save footer, month shift calendar, one edit/delete dialog).
 */

test.afterAll(closeDb);

const L = "vi" as const;
const TZ = "Asia/Tokyo";
const s = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.staff.${key}`, values);
const c = (key: string, values: Record<string, string | number> = {}) => adminText(L, `admin.common.${key}`, values);
const TAB_ORDER = ["overview", "compensation", "skills", "shifts", "performance", "orders"];
const short = (date: string) => `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;

async function team(label: string, size = 3, timezone = TZ) {
  const branch = await seedBranch(label, timezone);
  const service = await seedService(`${label} gel`, 4000, 60);
  const spare = await seedService(`${label} spare`, 2500, 30);
  const techs: Technician[] = [];
  for (let index = 0; index < size; index++) techs.push(await seedTechnician(branch, `${String.fromCharCode(65 + index)} ${label}`, [service.id]));
  return { branch, service, spare, techs, today: localDate(timezone) };
}

async function openRoster(page: Page, branch: Branch): Promise<void> {
  await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}`, { branch, locale: L });
  await expect(page.getByRole("table").getByRole("row")).not.toHaveCount(0);
}

function row(page: Page, tech: Technician): Locator {
  return page.getByRole("table").getByRole("row").filter({ hasText: tech.displayName });
}

function drawerOf(page: Page, tech: Technician): Locator {
  return page.getByRole("dialog", { name: tech.displayName });
}

async function openDrawer(page: Page, tech: Technician, tab?: string): Promise<Locator> {
  await row(page, tech).getByRole("button", { name: s("editAction"), exact: true }).click();
  const drawer = drawerOf(page, tech);
  await expect(drawer.getByRole("tab", { name: s("drawer.tabs.overview") })).toHaveAttribute("aria-selected", "true");
  if (tab) await drawer.getByRole("tab", { name: s(`drawer.tabs.${tab}`) }).click();
  return drawer;
}

/** Steps the month calendar until `date`'s month shows. */
async function showMonth(drawer: Locator, today: string, date: string): Promise<void> {
  const months = (Number(date.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(today.slice(5, 7));
  for (let step = 0; step < Math.abs(months); step++) {
    await drawer.getByRole("button", { name: s(months > 0 ? "shifts.calendar.nextMonth" : "shifts.calendar.previousMonth") }).click();
  }
}

async function apiShift(branch: Branch, tech: Technician, date: string, start: string, end: string) {
  const { token } = await ownerLogin();
  return ok("POST", `/admin/branches/${branch.id}/shifts`, { token, body: { staffId: tech.id, localDate: date, startLocalTime: start, endLocalTime: end, type: "WORK" } });
}

async function shiftsOf(tech: Technician): Promise<string[]> {
  const rows = await sql(`SELECT local_date::text AS d, start_local_time::text AS a, end_local_time::text AS b FROM staff_shifts WHERE staff_id = $1 AND type = 'WORK' ORDER BY local_date`, [tech.id]);
  return rows.map((r: any) => `${r.d} ${r.a.slice(0, 5)}-${r.b.slice(0, 5)}`);
}

test.describe("drawer shell", () => {
  test("no auto-open; the row's Chỉnh sửa opens Tổng quan; six tabs in order; ‹ › keep the tab and stop at the ends; Escape closes and focus goes back to the table", async ({ page }) => {
    const { branch, techs } = await team("drawer-shell");
    await openRoster(page, branch);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // The order the ‹ › buttons walk is the table's order (filtered, sorted page).
    const order = await page.getByRole("table").getByRole("row").filter({ hasText: "drawer-shell" }).allInnerTexts();
    const ordered = techs.slice().sort((a, b) => order.findIndex((t) => t.includes(a.displayName)) - order.findIndex((t) => t.includes(b.displayName)));
    const [first, middle, last] = ordered;

    const drawer = await openDrawer(page, first);
    await expect(row(page, first)).toHaveClass(/bg-admin-soft/);
    expect(await drawer.getByRole("tab").allInnerTexts()).toEqual(TAB_ORDER.map((id) => s(`drawer.tabs.${id}`)));
    await expect(drawer.getByRole("button", { name: s("drawer.previous") })).toBeDisabled();

    await drawer.getByRole("tab", { name: s("drawer.tabs.shifts") }).click();
    await expect(drawer.getByRole("grid")).toBeVisible();
    await drawer.getByRole("button", { name: s("drawer.next") }).click();
    const second = drawerOf(page, middle);
    await expect(second.getByRole("tab", { name: s("drawer.tabs.shifts") })).toHaveAttribute("aria-selected", "true");
    await second.getByRole("button", { name: s("drawer.next") }).click();
    const third = drawerOf(page, last);
    await expect(third.getByRole("button", { name: s("drawer.next") })).toBeDisabled();
    await expect(third.getByRole("tab", { name: s("drawer.tabs.shifts") })).toHaveAttribute("aria-selected", "true");

    // Keyboard: tabs use manual activation, arrows move focus and Enter selects.
    await third.getByRole("tab", { name: s("drawer.tabs.shifts") }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(third.getByRole("tab", { name: s("drawer.tabs.performance") })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(third.getByRole("tab", { name: s("drawer.tabs.performance") })).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("table"))), "focus returns to the table").toBe(true);
  });

  for (const [width, expected] of [[1280, 900], [390, 390]] as const) {
    test(`${width}px: the drawer is ${expected}px wide, only the tab strip scrolls sideways, header controls are at least 44px below 768px`, async ({ page }) => {
      const { branch, techs } = await team(`drawer-w${width}`, 1);
      await page.setViewportSize({ width, height: 844 });
      await openRoster(page, branch);
      const drawer = await openDrawer(page, techs[0], "shifts");
      const box = await page.locator("[role=dialog]").filter({ has: page.getByRole("tablist") }).boundingBox();
      expect(Math.round(box!.width)).toBe(expected);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), "the page itself never scrolls sideways").toBe(true);
      if (width < 768) {
        for (const name of [s("drawer.previous"), s("drawer.next"), s("drawer.close")]) {
          expect((await drawer.getByRole("button", { name }).boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
        }
        expect((await drawer.getByRole("tab").first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `e2e/artifacts/screenshots/staff-drawer-${width}.png` });
    });
  }
});

test.describe("save footer (revision 2, R1)", () => {
  test("Lưu kỹ năng is off until a change; switching person drops the unsaved change; a real change saves", async ({ page }) => {
    const { branch, techs, spare } = await team("drawer-dirty", 2);
    await openRoster(page, branch);
    const drawer = await openDrawer(page, techs[0], "skills");
    const save = drawer.getByRole("button", { name: s("skills.submit") });
    await expect(save).toBeDisabled();
    await drawer.getByRole("checkbox", { name: spare.name }).check();
    await expect(save).toBeEnabled();

    // ‹ › while dirty: the next person starts clean, nothing was written for anyone.
    const order = await page.getByRole("table").getByRole("row").filter({ hasText: "drawer-dirty" }).allInnerTexts();
    const nextTech = order[0].includes(techs[0].displayName) ? techs[1] : techs[0];
    const step = order[0].includes(techs[0].displayName) ? "drawer.next" : "drawer.previous";
    await drawer.getByRole("button", { name: s(step) }).click();
    const other = drawerOf(page, nextTech);
    await expect(other.getByRole("checkbox", { name: spare.name })).not.toBeChecked();
    await expect(other.getByRole("button", { name: s("skills.submit") })).toBeDisabled();
    for (const tech of techs) expect((await one(`SELECT service_ids FROM staff WHERE id = $1`, [tech.id])).service_ids).not.toContain(spare.id);

    await other.getByRole("checkbox", { name: spare.name }).check();
    await other.getByRole("button", { name: s("skills.submit") }).click();
    await expect(toast(page, c("skillsSaved"))).toBeVisible();
    await expect(other.getByRole("button", { name: s("skills.submit") })).toBeDisabled();
    expect((await one(`SELECT service_ids FROM staff WHERE id = $1`, [nextTech.id])).service_ids).toContain(spare.id);
  });
});

test.describe("i18n (R3)", () => {
  test("ja: the Services tab writes a service's duration in Japanese, not with the Vietnamese 'p' (phút)", async ({ page }) => {
    const { branch, service, techs } = await team("drawer-ja", 1);
    const ja = (key: string) => adminText("ja", `admin.staff.${key}`);
    await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}&id=${techs[0].id}`, { branch, locale: "ja" });
    const drawer = drawerOf(page, techs[0]);
    await drawer.getByRole("tab", { name: ja("drawer.tabs.skills") }).click();
    const line = drawer.getByRole("listitem").filter({ hasText: service.name });
    await expect(line).toContainText("60");
    await page.screenshot({ path: "e2e/artifacts/findings/E5-WEB-2-skills-duration-p-in-ja.png" });
    // FINDING E5-WEB-2: StaffSkillsPanel prints `{durationMinutes}p` in every console language.
    knownFailure("FINDING E5-WEB-2: StaffSkillsPanel hard-codes the Vietnamese minute suffix p");
    await expect(line).toContainText(adminText("ja", "admin.appointments.booking.minutes", { count: 60 }));
  });
});

test.describe("month shift calendar (revision 2, R2)", () => {
  test("T2…CN header, today marked, past empty days locked; an empty future day adds a shift for that date; a shift day edits, deletes after a confirm, and Quay lại keeps the edit", async ({ page }) => {
    const { branch, techs, today } = await team("drawer-cal", 1);
    const [tech] = techs;
    const day = addDays(today, 2);
    await openRoster(page, branch);
    const drawer = await openDrawer(page, tech, "shifts");
    const grid = drawer.getByRole("grid");
    expect(await grid.getByRole("columnheader").allInnerTexts()).toEqual(["T2", "T3", "T4", "T5", "T6", "T7", "CN"]);
    await expect(grid.locator("[aria-current=date]")).toHaveAttribute("data-date", today);
    const yesterday = addDays(today, -1);
    if (yesterday.slice(0, 7) === today.slice(0, 7)) await expect(grid.getByRole("button", { name: s("shifts.calendar.addOn", { date: short(yesterday) }) })).toBeDisabled();
    await expect(grid.getByRole("button", { name: s("shifts.calendar.addOn", { date: short(today) }) })).toBeEnabled();

    await showMonth(drawer, today, day);
    await drawer.getByRole("grid").getByRole("button", { name: s("shifts.calendar.addOn", { date: short(day) }) }).click();
    const add = page.getByRole("dialog", { name: s("shifts.addShift") });
    await expect(add.getByText(s("shifts.selectedCount", { count: 1 }))).toBeVisible();
    const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/branches/${branch.id}/shifts`));
    await add.getByRole("button", { name: s("shifts.saveCount", { count: 1 }) }).click();
    expect((await created).status()).toBe(201);
    await expect(add).toHaveCount(0);
    expect(await shiftsOf(tech)).toEqual([`${day} 09:00-17:00`]);

    const chip = drawer.getByRole("grid").getByRole("button", { name: `${short(day)} 09:00–17:00` });
    await chip.click();
    let dialog = page.getByRole("dialog", { name: s("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: s("shifts.end") }), "18:00");
    await dialog.getByRole("button", { name: s("shifts.save"), exact: true }).click();
    await expect(toast(page, c("shiftUpdated"))).toBeVisible();
    expect(await shiftsOf(tech)).toEqual([`${day} 09:00-18:00`]);

    await drawer.getByRole("grid").getByRole("button", { name: `${short(day)} 09:00–18:00` }).click();
    dialog = page.getByRole("dialog", { name: s("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: s("shifts.end") }), "19:00");
    await dialog.getByRole("button", { name: s("shifts.delete"), exact: true }).click();
    const confirm = page.getByRole("dialog", { name: s("shifts.deleteTitle") });
    await confirm.getByRole("button", { name: s("shifts.backToEdit"), exact: true }).click();
    dialog = page.getByRole("dialog", { name: s("shifts.editTitle") });
    await expect(dialog.getByRole("button", { name: s("shifts.end") })).toContainText("19:00");
    await dialog.getByRole("button", { name: s("shifts.delete"), exact: true }).click();
    const deleted = page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().includes(`/branches/${branch.id}/shifts/`));
    await confirm.getByRole("button", { name: s("shifts.confirmDelete"), exact: true }).click();
    expect([200, 204]).toContain((await deleted).status());
    await expect(toast(page, c("shiftDeleted"))).toBeVisible();
    expect(await shiftsOf(tech)).toEqual([]);
    await expect(drawer.getByRole("grid").getByRole("button", { name: s("shifts.calendar.addOn", { date: short(day) }) })).toBeEnabled();
  });

  test("SHIFT_HAS_APPOINTMENTS from the calendar: edit and delete name the stranded booking with a link, nothing changes; a double-clicked confirm deletes once", async ({ page }) => {
    const { branch, service, techs, today } = await team("drawer-strand", 1);
    const [tech] = techs;
    const day = addDays(today, 1);
    const free = addDays(today, 3);
    const shift = await apiShift(branch, tech, day, "09:00", "20:00");
    await apiShift(branch, tech, free, "09:00", "17:00");
    const booking = await counterBooking(branch, (await branchCustomer(branch, "Khach strand")).id, tech, service, localInstant(TZ, day, "15:00"));
    await openRoster(page, branch);
    const drawer = await openDrawer(page, tech, "shifts");

    await showMonth(drawer, today, day);
    await drawer.getByRole("grid").getByRole("button", { name: `${short(day)} 09:00–20:00` }).click();
    let dialog = page.getByRole("dialog", { name: s("shifts.editTitle") });
    await pickAdminTime(page, dialog.getByRole("button", { name: s("shifts.end") }), "12:00");
    await dialog.getByRole("button", { name: s("shifts.save"), exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(s("shifts.hasAppointments", { count: 1 }));
    await expect(dialog.getByRole("link", { name: s("shifts.openBooking", { ref: booking.id.slice(0, 8) }) })).toHaveAttribute("href", `/admin/appointments?id=${booking.id}`);
    await dialog.getByRole("button", { name: s("shifts.delete"), exact: true }).click();
    dialog = page.getByRole("dialog", { name: s("shifts.deleteTitle") });
    await dialog.getByRole("button", { name: s("shifts.confirmDelete"), exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(s("shifts.hasAppointments", { count: 1 }));
    await expect(dialog.getByRole("link")).toHaveCount(1);
    const kept = await one(`SELECT start_local_time::text AS a, end_local_time::text AS b FROM staff_shifts WHERE id = $1`, [shift.id]);
    expect([kept.a.slice(0, 5), kept.b.slice(0, 5)]).toEqual(["09:00", "20:00"]);
    await dialog.getByRole("button", { name: s("shifts.backToEdit"), exact: true }).click();
    await page.getByRole("dialog", { name: s("shifts.editTitle") }).getByRole("button", { name: s("shifts.cancel"), exact: true }).click();
    await expect(page.getByRole("dialog", { name: s("shifts.editTitle") })).toHaveCount(0);

    // Resilience: the free day's delete confirm pressed twice sends one DELETE.
    await showMonth(drawer, day, free);
    await drawer.getByRole("grid").getByRole("button", { name: `${short(free)} 09:00–17:00` }).click();
    await page.getByRole("dialog", { name: s("shifts.editTitle") }).getByRole("button", { name: s("shifts.delete"), exact: true }).click();
    const deletes: number[] = [];
    page.on("response", (r) => { if (r.request().method() === "DELETE" && r.url().includes("/shifts/")) deletes.push(r.status()); });
    await page.getByRole("dialog", { name: s("shifts.deleteTitle") }).getByRole("button", { name: s("shifts.confirmDelete"), exact: true }).dblclick();
    await expect(toast(page, c("shiftDeleted"))).toBeVisible();
    await page.waitForTimeout(1000);
    expect(deletes).toHaveLength(1);
    expect([200, 204]).toContain(deletes[0]);
    expect(await shiftsOf(tech)).toEqual([`${day} 09:00-20:00`]);
  });

  test("keyboard: after the API refuses a delete, focus stays in the dialog and Escape closes it (E5-WEB-3)", async ({ page }) => {
    const { branch, service, techs, today } = await team("drawer-focus", 1);
    const [tech] = techs;
    const day = addDays(today, 1);
    await apiShift(branch, tech, day, "09:00", "17:00");
    await counterBooking(branch, (await branchCustomer(branch, "Khach focus")).id, tech, service, localInstant(TZ, day, "10:00"));
    await openRoster(page, branch);
    const drawer = await openDrawer(page, tech, "shifts");
    await showMonth(drawer, today, day);
    await drawer.getByRole("grid").getByRole("button", { name: `${short(day)} 09:00–17:00` }).click();
    await page.getByRole("dialog", { name: s("shifts.editTitle") }).getByRole("button", { name: s("shifts.delete"), exact: true }).click();
    const dialog = page.getByRole("dialog", { name: s("shifts.deleteTitle") });
    // The focus loss is a race: on a fast machine focus usually stays in the dialog, on a busy one it falls to <body>.
    // A 10x slower CPU (as a loaded PC or a cheap laptop) during the refused delete makes it happen every time;
    // the CPU is back to normal speed before focus is read, so a late recovery would still pass.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 10 });
    await dialog.getByRole("button", { name: s("shifts.confirmDelete"), exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText(s("shifts.hasAppointments", { count: 1 }));
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.waitForTimeout(3_000);
    const focused = await page.evaluate(() => document.activeElement?.tagName ?? "none");
    test.info().annotations.push({ type: "focus", description: focused });
    await page.screenshot({ path: "e2e/artifacts/findings/E5-WEB-3-focus-on-body-after-refusal.png" });
    // FINDING E5-WEB-3: the confirm button is disabled while the request runs; focus falls to <body> and stays there.
    knownFailure("FINDING E5-WEB-3: after a refused shift delete, focus is on <body>, outside the dialog, and Escape does not close it");
    expect(focused, "focus is inside the dialog").not.toBe("BODY");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("reload with the drawer open keeps the roster usable; back after a deep link leaves no drawer over another page", async ({ page }) => {
    const { branch, techs } = await team("drawer-reload", 1);
    await openConsole(page, await ownerBrowserLogin(), `/admin/staff?branchId=${branch.id}&id=${techs[0].id}`, { branch, locale: L });
    await expect(drawerOf(page, techs[0])).toBeVisible();
    await page.reload();
    await expect(drawerOf(page, techs[0])).toBeVisible();
    await drawerOf(page, techs[0]).getByRole("button", { name: s("drawer.close") }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/admin/branches");
    await page.goBack();
    await expect(page.getByRole("table").getByRole("row").filter({ hasText: techs[0].displayName })).toBeVisible();
  });

  test("a branch in another time zone: the calendar marks the branch's today, not Tokyo's", async ({ page }) => {
    const zone = "Asia/Ho_Chi_Minh";
    const { branch, techs } = await team("drawer-tz", 1, zone);
    // 00:30 in Tokyo on the 15th is still 22:30 on the 14th in Ho Chi Minh City.
    const month = localDate(TZ).slice(0, 7);
    const instant = localInstant(TZ, `${month}-15`, "00:30");
    await page.clock.setFixedTime(instant);
    await openRoster(page, branch);
    const drawer = await openDrawer(page, techs[0], "shifts");
    const grid = drawer.getByRole("grid");
    await expect(grid).toBeVisible();
    await page.screenshot({ path: "e2e/artifacts/findings/E5-WEB-1-shift-calendar-today-tokyo.png" });
    // FINDING E5-WEB-1: the shift calendar takes "today" from the default salon zone (Asia/Tokyo).
    knownFailure("FINDING E5-WEB-1: ShiftMonthCalendar/StaffShiftsPanel use todayAtSalon() (Asia/Tokyo), not the branch time zone");
    await expect(grid.locator("[aria-current=date]")).toHaveAttribute("data-date", localDate(zone, instant));
    await expect(grid.getByRole("button", { name: s("shifts.calendar.addOn", { date: short(localDate(zone, instant)) }) })).toBeEnabled();
  });
});
