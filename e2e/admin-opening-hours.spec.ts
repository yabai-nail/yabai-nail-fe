import { call } from "./support/api";
import { apiErrorText, apptText, branchCustomer, openConsole, pickAdminOption, pickAdminTime, type AdminLocale } from "./support/admin";
import { closeDb } from "./support/db";
import { adminText, expect, test } from "./support/fixtures";
import { bookingUrl, pickDate, slotLabels } from "./support/site";
import {
  addDays,
  localDate,
  localInstant,
  one,
  ownerBrowserLogin,
  ownerLogin,
  RUN,
  seedBranch,
  seedService,
  seedShift,
  seedTechnician,
  sql,
} from "./support/world";

/**
 * Branch opening hours, full stack: platform #96 (H1-H5) and FE #87 (W1-W3).
 * Spec: docs/specs/branch-opening-hours/SPEC.md.
 */

test.afterAll(closeDb);

const branchText = (locale: AdminLocale, key: string, values: Record<string, string | number> = {}) => adminText(locale, `admin.branches.${key}`, values);

async function hoursOf(branchId: string): Promise<[string, string]> {
  const row = await one(`SELECT opens_at, closes_at FROM branches WHERE id = $1`, [branchId]);
  return [row.opens_at, row.closes_at];
}

/** A branch that opens 10:00-18:00, with a technician on an approved 09:00-20:00 shift tomorrow. */
async function shortDay(label: string, timezone = "Asia/Tokyo") {
  const branch = await seedBranch(label, timezone);
  await sql(`UPDATE branches SET opens_at = '10:00', closes_at = '18:00' WHERE id = $1`, [branch.id]);
  const service = await seedService(label, 4500, 60);
  const tech = await seedTechnician(branch, `Hours ${label}`, [service.id]);
  const tomorrow = addDays(localDate(timezone), 1);
  await seedShift(tech, tomorrow, "09:00", "20:00");
  return { branch, service, tech, tomorrow };
}

test.describe("branch form (W1, H1, H2)", () => {
  test("vi: create defaults to 09:00 – 23:00, refuses closing before opening, saves the hours, and the list and edit form show them", async ({ page }) => {
    const L: AdminLocale = "vi";
    await openConsole(page, await ownerBrowserLogin(), "/admin/branches", { locale: L });
    await page.getByRole("button", { name: branchText(L, "add") }).click();
    const modal = page.getByRole("dialog", { name: branchText(L, "add") });
    const opens = modal.getByRole("button", { name: new RegExp(branchText(L, "modal.opensAt")) });
    const closes = modal.getByRole("button", { name: new RegExp(branchText(L, "modal.closesAt")) });
    await expect(opens).toContainText("09:00");
    await expect(closes).toContainText("23:00");

    const name = `E2E Hours form ${RUN}`;
    await modal.getByPlaceholder(branchText(L, "modal.namePlaceholder")).fill(name);
    await modal.getByPlaceholder(branchText(L, "modal.addressPlaceholder")).fill("Hours street");
    const save = modal.getByRole("button", { name: branchText(L, "modal.add"), exact: true });

    // Closing before opening, and closing equal to opening, are refused in the form.
    await pickAdminOption(page, opens, "18:00");
    await pickAdminOption(page, closes, "10:00");
    await expect(modal.getByRole("alert")).toHaveText(branchText(L, "modal.hoursOrderInvalid"));
    await expect(save).toBeDisabled();
    await pickAdminOption(page, closes, "18:00");
    await expect(modal.getByRole("alert")).toHaveText(branchText(L, "modal.hoursOrderInvalid"));
    await expect(save).toBeDisabled();

    await pickAdminOption(page, opens, "10:00");
    await expect(modal.getByRole("alert")).toHaveCount(0);
    const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/admin/branches"));
    // Resilience: a double-clicked save creates one branch (one() below fails on two rows).
    await save.dblclick();
    const answer = await created;
    expect(answer.status()).toBe(201);
    expect(answer.request().postDataJSON()).toMatchObject({ opensAt: "10:00", closesAt: "18:00" });
    await expect(modal).toHaveCount(0);
    const row = await one(`SELECT id FROM branches WHERE name = $1`, [name]);
    expect(await hoursOf(row.id)).toEqual(["10:00", "18:00"]);

    // The list column, then the edit form, read the saved hours back.
    await page.getByRole("searchbox").fill(name);
    const listRow = page.getByRole("row").filter({ hasText: name });
    await expect(listRow).toContainText("10:00 – 18:00");
    await listRow.getByRole("button", { name: branchText(L, "edit"), exact: true }).click();
    const edit = page.getByRole("dialog", { name: branchText(L, "modal.editTitle") });
    await expect(edit.getByRole("button", { name: new RegExp(branchText(L, "modal.opensAt")) })).toContainText("10:00");
    await expect(edit.getByRole("button", { name: new RegExp(branchText(L, "modal.closesAt")) })).toContainText("18:00");

    // Closing the form without saving keeps the hours.
    await pickAdminOption(page, edit.getByRole("button", { name: new RegExp(branchText(L, "modal.closesAt")) }), "21:45");
    await edit.getByPlaceholder(branchText(L, "modal.addressPlaceholder")).focus();
    await page.keyboard.press("Escape");
    await expect(edit).toHaveCount(0);
    expect(await hoursOf(row.id)).toEqual(["10:00", "18:00"]);

    await listRow.getByRole("button", { name: branchText(L, "edit"), exact: true }).click();
    await pickAdminOption(page, edit.getByRole("button", { name: new RegExp(branchText(L, "modal.closesAt")) }), "21:45");
    const patched = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().endsWith(`/admin/branches/${row.id}`));
    await edit.getByRole("button", { name: branchText(L, "modal.save"), exact: true }).click();
    expect((await patched).status()).toBe(200);
    await expect(edit).toHaveCount(0);
    expect(await hoursOf(row.id)).toEqual(["10:00", "21:45"]);
    await expect(listRow).toContainText("10:00 – 21:45");
    await sql(`UPDATE branches SET active = false WHERE id = $1`, [row.id]);
  });

  test("the API refuses hours off the 15-minute grid, overnight, or reversed with VALIDATION_FAILED (H2)", async () => {
    const branch = await seedBranch("Hours api");
    const { token } = await ownerLogin();
    const version = (await one(`SELECT version FROM branches WHERE id = $1`, [branch.id])).version;
    for (const body of [{ opensAt: "09:10", closesAt: "18:00" }, { opensAt: "22:00", closesAt: "02:00" }, { opensAt: "18:00", closesAt: "18:00" }, { opensAt: "9:00", closesAt: "18:00" }]) {
      const answer = await call("PATCH", `/admin/branches/${branch.id}`, { token, body, ifMatch: version });
      expect([answer.status, answer.error?.code], JSON.stringify(body)).toEqual([422, "VALIDATION_FAILED"]);
    }
    expect(await hoursOf(branch.id)).toEqual(["09:00", "23:00"]);
  });
});

test.describe("appointment modal (W2, H4)", () => {
  for (const L of ["vi", "ja", "en"] as const) {
    test(`${L}: the modal shows the branch hours next to 'other time', and a visit past closing reads OUTSIDE_OPENING_HOURS in the console's language`, async ({ page }) => {
      const { branch, tech, tomorrow } = await shortDay(`hours-modal-${L}`);
      const customer = await branchCustomer(branch, `Khach gio ${L}`);
      await openConsole(page, await ownerBrowserLogin(), "/admin/appointments", { branch, locale: L });
      await page.getByRole("button", { name: apptText(L, "toolbar.create"), exact: true }).click();
      const form = page.getByRole("dialog", { name: apptText(L, "form.addTitle") });
      await expect(form.getByText(apptText(L, "booking.openingHours", { opensAt: "10:00", closesAt: "18:00" }))).toBeVisible();

      await form.getByRole("textbox", { name: apptText(L, "form.customerSearch") }).fill(customer.phone);
      await form.getByRole("radio", { name: new RegExp(customer.displayName) }).click();
      await form.getByRole("button", { name: apptText(L, "booking.tomorrow"), exact: true }).click();
      // The grid offers nothing before opening and nothing that ends after closing.
      await expect(form.getByRole("radio", { name: "10:00", exact: true })).toBeEnabled();
      await expect(form.getByRole("radio", { name: "09:45", exact: true })).toHaveCount(0);
      await expect(form.getByRole("radio", { name: "17:00", exact: true })).toBeEnabled();
      await expect(form.getByRole("radio", { name: "17:15", exact: true })).toHaveCount(0);

      const otherTime = form.getByRole("checkbox", { name: apptText(L, "booking.otherTime") });
      await otherTime.check();
      await expect(otherTime).toHaveAccessibleDescription(apptText(L, "booking.openingHours", { opensAt: "10:00", closesAt: "18:00" }));
      await form.getByRole("radio", { name: tech.displayName, exact: true }).check();
      await pickAdminTime(page, form.getByRole("button", { name: apptText(L, "form.startTime") }), "17:15");
      const refused = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/branches/${branch.id}/appointments`));
      await form.getByRole("button", { name: apptText(L, "form.create") }).click();
      const answer = await refused;
      expect(answer.status()).toBe(422);
      expect((await answer.json()).error.code).toBe("OUTSIDE_OPENING_HOURS");
      await expect(form.getByRole("alert").filter({ hasText: apiErrorText(L, "OUTSIDE_OPENING_HOURS") })).toBeVisible();
      await expect(page.getByText(/Khong|ngoai gio/)).toHaveCount(0);
      expect(await sql(`SELECT id FROM appointments WHERE customer_id = $1`, [customer.id])).toHaveLength(0);

      // 17:00 ends exactly at closing and on the shift: it books (H3, H5).
      await pickAdminTime(page, form.getByRole("button", { name: apptText(L, "form.startTime") }), "17:00");
      const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/branches/${branch.id}/appointments`));
      await form.getByRole("button", { name: apptText(L, "form.create") }).click();
      expect((await created).status()).toBe(201);
      const row = await one(`SELECT starts_at, ends_at FROM appointments WHERE customer_id = $1`, [customer.id]);
      expect(new Date(row.ends_at).toISOString()).toBe(localInstant(branch.timezone, tomorrow, "18:00").toISOString());
    });
  }
});

test.describe("customer site (H3, platform #98)", () => {
  // A browser far from the salon: the site must still use the branch's own clock.
  test.use({ timezoneId: "America/New_York", locale: "en-US" });

  for (const locale of ["vi", "ja"] as const) {
    test(`${locale}: slots run from opening to the last start that ends by closing, in the branch time zone; eligible-staff nextAvailableAt is the first slot`, async ({ page }) => {
      const { branch, service, tech, tomorrow } = await shortDay(`hours-site-${locale}`);
      const day = addDays(tomorrow, 1);
      await seedShift(tech, day, "09:00", "20:00");
      await page.goto(bookingUrl(locale, branch.id, service.id));
      await pickDate(page, locale, day);
      const labels = await slotLabels(page, locale);
      expect(labels[0]).toBe("10:00");
      expect(labels.at(-1)).toBe("17:00");
      expect(labels).toHaveLength(29);

      const eligible = await call("GET", `/branches/${branch.id}/eligible-staff`, { query: { serviceIds: service.id } });
      const listed = (eligible.data.items ?? eligible.data).find((item: any) => (item.staffId ?? item.id) === tech.id);
      expect(listed?.nextAvailableAt, "#98: the technician's next free start").toBe(localInstant(branch.timezone, tomorrow, "10:00").toISOString());
    });
  }
});
