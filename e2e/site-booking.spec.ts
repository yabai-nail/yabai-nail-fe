import type { Page, Route } from "@playwright/test";

import { call, customerLogin, freshPhone, ok } from "./support/api";
import { expect, knownFailure, plain, siteText, test, openAsCustomer } from "./support/fixtures";
import {
  bookingUrl,
  displayCode,
  fillContact,
  pickDate,
  signInOnSite,
  slotButton,
  slotLabels,
  staffRegion,
  step2,
  submitButton,
  timeRegion,
  waitForCreate,
  yen,
  type SiteLocale,
} from "./support/site";
import {
  addDays,
  localDate,
  localInstant,
  localTime,
  one,
  ownerLogin,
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
 * Customer web booking, full stack: the real site (pnpm start) on the real
 * local API and Postgres. Every UI step is paired with the row it left.
 * Contracts: C5 (staffMode ANY), C6 (15-minute grid), C7 (expectedTotal /
 * QUOTE_EXPIRED); owner decisions Q9, Q12, QC-13, QC-14; FE #77 items
 * CLIENT-4..8 and CLIENT-52..54.
 */

interface Salon {
  readonly branch: Branch;
  readonly service: Service;
  readonly first: Technician;
  readonly second: Technician;
  readonly day: string;
}

/** A branch of its own with two qualified technicians working 09:00-13:00 two days ahead. */
async function salon(label: string, price = 5000, timezone = "Asia/Ho_Chi_Minh"): Promise<Salon> {
  const branch = await seedBranch(label, timezone);
  const service = await seedService(label, price, 60);
  const first = await seedTechnician(branch, `Mai ${label}`, [service.id]);
  const second = await seedTechnician(branch, `Hana ${label}`, [service.id]);
  const day = addDays(localDate(timezone), 2);
  await seedShift(first, day, "09:00", "13:00");
  await seedShift(second, day, "09:00", "13:00");
  return { branch, service, first, second, day };
}

async function availability(s: Salon, date = s.day, staffId?: string) {
  return call("GET", "/availability", {
    query: { branchId: s.branch.id, serviceIds: s.service.id, date, ...(staffId ? { staffId } : {}) },
  });
}

/** The appointments of the customer behind a phone, oldest first. */
async function bookingsOf(phone: string): Promise<any[]> {
  return sql(
    `SELECT a.* FROM appointments a JOIN user_accounts u ON u.id = a.customer_id WHERE u.phone = $1 ORDER BY a.created_at`,
    [phone],
  );
}

async function signedIn(page: Page): Promise<string> {
  const phone = freshPhone();
  await openAsCustomer(page, await customerLogin(phone));
  return phone;
}

for (const locale of ["vi", "ja"] as const satisfies readonly SiteLocale[]) {
  test.describe(`customer booking (${locale})`, () => {
    test(`${locale}: any technician, signed in by OTP: the booking is CONFIRMED with the slot's first option (Q12, CLIENT-4..7)`, async ({ page }) => {
      const s = await salon(`any-${locale}`);
      const slots = (await availability(s)).data.slots;
      const nine = slots.find((slot: any) => localTime(s.branch.timezone, slot.startAt) === "09:00");
      expect(nine?.available, "09:00 is open").toBe(true);
      const expectedStaff = nine.staffOptions[0].staffId;

      await page.goto(bookingUrl(locale, s.branch.id, s.service.id));
      const phone = freshPhone();
      await signInOnSite(page, locale, phone);
      await pickDate(page, locale, s.day);
      // CLIENT-4: slot chips are labelled from startAt and enabled from `available`.
      await slotButton(page, locale, "09:00").click();
      await expect(slotButton(page, locale, "09:00")).toHaveAttribute("aria-pressed", "true");
      await fillContact(page, locale, "Khach E2E", phone);
      const create = waitForCreate(page);
      await submitButton(page, locale).click();

      // CLIENT-5 / C5 / C7: the body is exactly the DTO, ANY mode names staffOptions[0].
      const body = (await create).postDataJSON();
      expect(body).toMatchObject({
        branchId: s.branch.id,
        staffId: expectedStaff,
        staffMode: "ANY",
        serviceIds: [s.service.id],
        startsAt: nine.startAt,
        contactPhone: phone,
        expectedTotal: s.service.price,
      });
      expect(body.quoteToken, "the quote token rides along").toEqual(expect.any(String));
      expect(body).not.toHaveProperty("customer");

      // CLIENT-6: the confirmation shows the salon's YN- code and the branch-time start.
      await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
      const [row] = await bookingsOf(phone);
      await expect(
        page.getByText(siteText(locale, "booking", "confirmation.bookingNumber", { id: displayCode(row.id) })),
      ).toBeVisible();
      await expect(page.getByText(/09:00/).first()).toBeVisible();
      // CLIENT-7: the page confirmed the hold; the API row is CONFIRMED, not a 15-minute hold.
      expect(row).toMatchObject({ status: "CONFIRMED", staff_id: expectedStaff, total: s.service.price, contact_phone: phone });
      expect(new Date(row.starts_at).toISOString()).toBe(localInstant(s.branch.timezone, s.day, "09:00").toISOString());
      const holds = await sql(`SELECT state FROM resource_reservations WHERE appointment_id = $1`, [row.id]);
      expect(holds.map((hold) => hold.state).sort()).toEqual(["BOOKED", "BOOKED"]);
    });

    test(`${locale}: a specific technician is booked as SPECIFIC, and changing the technician drops the chosen time (Q12, CLIENT-52)`, async ({ page }) => {
      const s = await salon(`specific-${locale}`);
      const phone = await signedIn(page);
      await page.goto(bookingUrl(locale, s.branch.id, s.service.id));
      await pickDate(page, locale, s.day);

      await staffRegion(page, locale).getByRole("button", { name: s.second.displayName }).click();
      await slotButton(page, locale, "10:00").click();
      await expect(slotButton(page, locale, "10:00")).toHaveAttribute("aria-pressed", "true");
      // CLIENT-52: another technician is another set of free times, so the pick is dropped.
      await staffRegion(page, locale).getByRole("button", { name: step2(locale, "anyStaff") }).click();
      await expect(timeRegion(page, locale).locator("button[aria-pressed=true]")).toHaveCount(0);
      await fillContact(page, locale, "Khach E2E", phone);
      await expect(submitButton(page, locale)).toBeDisabled();

      await staffRegion(page, locale).getByRole("button", { name: s.second.displayName }).click();
      await slotButton(page, locale, "10:00").click();
      const create = waitForCreate(page);
      await submitButton(page, locale).click();
      const body = (await create).postDataJSON();
      expect(body.staffId).toBe(s.second.id);
      expect(body.staffMode ?? "SPECIFIC").toBe("SPECIFIC");
      await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
      const [row] = await bookingsOf(phone);
      await expect(page.getByText(siteText(locale, "booking", "confirmation.bookingNumber", { id: displayCode(row.id) }))).toBeVisible();
      expect(row).toMatchObject({ status: "CONFIRMED", staff_id: s.second.id });
    });
  });
}

test.describe("any technician when the first option was just taken (Q12, C5)", () => {
  test("the server moves the booking to the next eligible technician inside the create", async ({ page }) => {
    const s = await salon("race");
    const nine = (await availability(s)).data.slots.find((slot: any) => localTime(s.branch.timezone, slot.startAt) === "09:00");
    const [taken, next] = nine.staffOptions.map((option: any) => option.staffId);
    expect(next, "two technicians are offered").toBeTruthy();

    const phone = await signedIn(page);
    await page.goto(bookingUrl("ja", s.branch.id, s.service.id));
    await pickDate(page, "ja", s.day);
    await slotButton(page, "ja", "09:00").click();
    await fillContact(page, "ja", "E2E", phone);

    // Another customer takes the first option while this page still shows it.
    const rival = await customerLogin(freshPhone());
    const rivalBooking = await ok("POST", "/appointments", {
      token: rival.token,
      body: { branchId: s.branch.id, staffId: taken, serviceIds: [s.service.id], startsAt: nine.startAt },
    });
    await ok("POST", `/appointments/${rivalBooking.appointment.id}/confirmation`, { token: rival.token, body: {} });

    const create = waitForCreate(page);
    await submitButton(page, "ja").click();
    expect((await create).postDataJSON()).toMatchObject({ staffId: taken, staffMode: "ANY" });
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const [row] = await bookingsOf(phone);
    expect(row).toMatchObject({ status: "CONFIRMED", staff_id: next });
  });
});

test.describe("slot times in the branch time zone, browser elsewhere (QC-13, C6)", () => {
  test.use({ timezoneId: "America/Los_Angeles", locale: "en-US" });

  test("a Los Angeles browser sees the Ho Chi Minh branch's 15-minute grid and books the time it picked", async ({ page }) => {
    const s = await salon("tz");
    const api = (await availability(s)).data;
    expect(api.branchTimeZone).toBe("Asia/Ho_Chi_Minh");
    const expected = api.slots.map((slot: any) => localTime(s.branch.timezone, slot.startAt));
    expect(expected.length).toBeGreaterThan(4);

    const phone = await signedIn(page);
    await page.goto(bookingUrl("vi", s.branch.id, s.service.id));
    // The date picker starts on the branch's today, not the browser's.
    await expect(page.getByLabel(step2("vi", "date"))).toHaveAttribute("min", localDate(s.branch.timezone));
    await pickDate(page, "vi", s.day);
    const shown = await slotLabels(page, "vi");
    expect(shown).toEqual(expected);
    expect(shown[0]).toBe("09:00");
    for (const label of shown) expect(label, "on the 15-minute grid").toMatch(/^\d{2}:(00|15|30|45)$/);

    await slotButton(page, "vi", "09:15").click();
    await fillContact(page, "vi", "Khach LA", phone);
    await submitButton(page, "vi").click();
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const [row] = await bookingsOf(phone);
    expect(new Date(row.starts_at).toISOString()).toBe(localInstant(s.branch.timezone, s.day, "09:15").toISOString());
  });
});

test.describe("the 60-day window (CLIENT-48, CLIENT-54)", () => {
  test("the date picker stops at day +60, and a later date says why instead of 'no free times'", async ({ page }) => {
    const s = await salon("window");
    const today = localDate(s.branch.timezone);
    await signedIn(page);
    await page.goto(bookingUrl("ja", s.branch.id, s.service.id));
    await expect(page.getByLabel(step2("ja", "date"))).toHaveAttribute("max", addDays(today, 60));

    const beyond = addDays(today, 61);
    expect((await availability(s, beyond)).error?.code).toBe("OUTSIDE_BOOKING_WINDOW");
    await pickDate(page, "ja", beyond);
    const alert = timeRegion(page, "ja").getByRole("alert");
    await expect(alert).toContainText(siteText("ja", "booking", "errors.outsideWindow"));
    await expect(alert.getByRole("button", { name: step2("ja", "retry") })).toBeVisible();
    await expect(page.getByText(step2("ja", "noSlots"))).toHaveCount(0);
  });

  test("on day +60 every time shown can be booked: the last one books", async ({ page }) => {
    const s = await salon("day60");
    const last = addDays(localDate(s.branch.timezone), 60);
    // The window ends at now + 60 days; open the branch all day (#96) so a run before 09:00 branch time still has slots.
    await sql(`UPDATE branches SET opens_at = '00:00', closes_at = '23:45' WHERE id = $1`, [s.branch.id]);
    await seedShift(s.first, last, "00:00", "23:45");
    const phone = await signedIn(page);
    await page.goto(bookingUrl("vi", s.branch.id, s.service.id));
    await pickDate(page, "vi", last);
    await staffRegion(page, "vi").getByRole("button", { name: s.first.displayName }).click();
    const shown = await slotLabels(page, "vi");
    const latest = shown[shown.length - 1];
    await slotButton(page, "vi", latest).click();
    await fillContact(page, "vi", "Khach 60", phone);
    await submitButton(page, "vi").click();
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const [row] = await bookingsOf(phone);
    expect(row.status).toBe("CONFIRMED");
    expect(localTime(s.branch.timezone, row.starts_at)).toBe(latest);
  });
});

test.describe("price guard (Q9, C7)", () => {
  for (const locale of ["ja", "vi"] as const) {
    test(`${locale}: a price raised after the page loaded is shown, nothing is booked, and the next press books at the new price`, async ({ page }) => {
      const s = await salon(`price-${locale}`, 5000);
      const phone = await signedIn(page);
      await page.goto(bookingUrl(locale, s.branch.id, s.service.id));
      const chosen = page.getByRole("region", { name: step2(locale, "chosenService") });
      await expect(chosen).toContainText(yen(5000, locale));
      await pickDate(page, locale, s.day);
      await slotButton(page, locale, "10:00").click();
      await fillContact(page, locale, "Khach gia", phone);

      // The salon raises the price through the console API between the page load and the press.
      const { token } = await ownerLogin();
      const { version } = await one(`SELECT version FROM services WHERE id = $1`, [s.service.id]);
      await ok("PATCH", `/admin/services/${s.service.id}`, { token, body: { price: 6000 }, ifMatch: version });

      await submitButton(page, locale).click();
      await expect(page.getByRole("alert").filter({ hasText: siteText(locale, "booking", "errors.priceChanged") })).toBeVisible();
      await expect(chosen).toContainText(yen(6000, locale));
      expect(await bookingsOf(phone), "nothing is booked at an unseen price").toHaveLength(0);

      // No dead end: the same press, now at the price on screen, books.
      const create = waitForCreate(page);
      await submitButton(page, locale).click();
      expect((await create).postDataJSON().expectedTotal).toBe(6000);
      await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
      const [row] = await bookingsOf(phone);
      expect(row).toMatchObject({ status: "CONFIRMED", total: 6000 });
    });
  }

  /**
   * The server's own QUOTE_EXPIRED (F1 of #77). The create request is held in flight while the
   * salon raises the price, then goes on unchanged: timing control only, nothing is fulfilled or
   * rewritten, and the API answers its real 409. The safety guard still sees every other request.
   */
  async function pressWhilePriceRises(page: Page, label: string) {
    const locale = "vi" as const;
    const s = await salon(label, 5000);
    const phone = await signedIn(page);
    await page.goto(bookingUrl(locale, s.branch.id, s.service.id));
    const chosen = page.getByRole("region", { name: step2(locale, "chosenService") });
    await expect(chosen).toContainText(yen(5000, locale));
    await pickDate(page, locale, s.day);
    await slotButton(page, locale, "10:00").click();
    await fillContact(page, locale, "Khach gia server", phone);

    const isCreate = (url: URL) => /\/api\/v1\/appointments$/.test(url.pathname);
    let held = false;
    const hold = async (route: Route) => {
      if (held || route.request().method() !== "POST") return route.fallback();
      held = true;
      const { token } = await ownerLogin();
      const { version } = await one(`SELECT version FROM services WHERE id = $1`, [s.service.id]);
      await ok("PATCH", `/admin/services/${s.service.id}`, { token, body: { price: 6000 }, ifMatch: version });
      await route.continue();
    };
    await page.route(isCreate, hold);
    const answered = page.waitForResponse((r) => r.request().method() === "POST" && isCreate(new URL(r.url())));
    await submitButton(page, locale).click();
    const response = await answered;
    await page.unroute(isCreate, hold);
    return { s, phone, chosen, locale, response, sent: response.request().postDataJSON(), body: await response.json() };
  }

  test("vi: a price raised while the create is in flight gets the server's QUOTE_EXPIRED; the new price shows, nothing is booked, and the next press books at it", async ({ page }) => {
    const { phone, chosen, locale, response, sent, body } = await pressWhilePriceRises(page, "price-server");
    expect(sent).toMatchObject({ expectedTotal: 5000, quoteToken: expect.any(String) });
    expect([response.status(), body.error.code]).toEqual([409, "QUOTE_EXPIRED"]);
    test.info().annotations.push({ type: "api", description: `409 ${body.error.code}; details.total ${body.error.details?.total ?? "absent"}` });
    await expect(page.getByRole("alert").filter({ hasText: siteText(locale, "booking", "errors.priceChanged") })).toBeVisible();
    await expect(chosen).toContainText(yen(6000, locale));
    expect(await bookingsOf(phone), "nothing is booked at an unseen price").toHaveLength(0);

    // No dead end: one more press books at the price now on screen.
    const create = waitForCreate(page);
    await submitButton(page, locale).click();
    expect((await create).postDataJSON().expectedTotal).toBe(6000);
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const rows = await bookingsOf(phone);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "CONFIRMED", total: 6000 });
  });

  // E3-WEB-6 (fixed on platform main, confirmed in batch 5): QUOTE_EXPIRED now carries details.total (C7).
  test("the server's QUOTE_EXPIRED for a quoted create names the new total in details.total (C7)", async ({ page }) => {
    const { response, body } = await pressWhilePriceRises(page, "price-server-c7");
    expect([response.status(), body.error.code]).toEqual([409, "QUOTE_EXPIRED"]);
    expect(body.error.details?.total).toBe(6000);
  });

  test("a running sale shows on both booking steps and the booking is stored at the sale price (CLIENT-8)", async ({ page }) => {
    const s = await salon("sale", 5000);
    const { token } = await ownerLogin();
    const now = Date.now();
    await ok("POST", "/admin/sales", {
      token,
      body: {
        name: `E2E sale ${s.service.id.slice(0, 6)}`,
        startsAt: new Date(now - 60_000).toISOString(),
        endsAt: new Date(now + 7 * 86_400_000).toISOString(),
        rule: { type: "PERCENT", value: 20 },
        designs: { mode: "NONE", ids: [] },
        services: { mode: "ITEMS", ids: [s.service.id] },
      },
    });
    const phone = await signedIn(page);
    await page.goto(`/ja/booking/services?branchId=${s.branch.id}`);
    const card = page.getByRole("listitem").filter({ hasText: s.service.nameJa });
    await expect(card).toContainText(yen(4000, "ja"));

    await page.goto(bookingUrl("ja", s.branch.id, s.service.id));
    await expect(page.getByRole("region", { name: step2("ja", "chosenService") })).toContainText(yen(4000, "ja"));
    await pickDate(page, "ja", s.day);
    await slotButton(page, "ja", "11:00").click();
    await fillContact(page, "ja", "E2E", phone);
    await submitButton(page, "ja").click();
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const [row] = await bookingsOf(phone);
    expect(row).toMatchObject({ status: "CONFIRMED", total: 4000 });
  });
});

test.describe("session and errors (CLIENT-53, CLIENT-54)", () => {
  test("a stale customer token is refreshed once and the booking still goes through (CLIENT-53)", async ({ page }) => {
    const s = await salon("refresh");
    const phone = await signedIn(page);
    await page.goto(bookingUrl("vi", s.branch.id, s.service.id));
    await pickDate(page, "vi", s.day);
    await slotButton(page, "vi", "09:30").click();
    await fillContact(page, "vi", "Khach token", phone);
    // The access token the page holds goes stale (as after its hour), the refresh token stays valid.
    await sql(`UPDATE user_accounts SET authorization_version = authorization_version + 1 WHERE phone = $1`, [phone]);
    const refreshed = page.waitForResponse((response) => response.url().endsWith("/auth/sessions/refresh") && response.ok());
    await submitButton(page, "vi").click();
    await refreshed;
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    expect((await bookingsOf(phone))[0].status).toBe("CONFIRMED");
  });

  test("a technician who can no longer take bookings shows the reason and a retry, an empty day says so (CLIENT-54)", async ({ page }) => {
    const s = await salon("errors");
    await signedIn(page);
    await page.goto(bookingUrl("ja", s.branch.id, s.service.id));
    await pickDate(page, "ja", addDays(s.day, 1));
    await expect(timeRegion(page, "ja")).toContainText(step2("ja", "noSlots"));

    await staffRegion(page, "ja").getByRole("button", { name: s.second.displayName }).click();
    await sql(`UPDATE staff SET active = false WHERE id = $1`, [s.second.id]);
    expect((await availability(s, s.day, s.second.id)).error?.code).toBe("STAFF_UNAVAILABLE");
    await pickDate(page, "ja", s.day);
    const alert = timeRegion(page, "ja").getByRole("alert");
    await expect(alert).toContainText(siteText("ja", "booking", "errors.staffUnavailable"));
    await expect(alert.getByRole("button", { name: step2("ja", "retry") })).toBeVisible();
  });
});

test.describe("resilience", () => {
  test("a reload mid-flow drops the pick and books nothing; a double-click books once; back returns to step 1", async ({ page }) => {
    const s = await salon("resilience");
    const phone = await signedIn(page);
    await page.goto(`/vi/booking/services?branchId=${s.branch.id}`);
    await page.getByRole("listitem").filter({ hasText: s.service.name }).getByRole("link").click();
    await expect(page).toHaveURL(/\/vi\/booking\?/);
    await page.goBack();
    await expect(page).toHaveURL(/\/vi\/booking\/services/);
    await page.goForward();
    await expect(page).toHaveURL(/\/vi\/booking\?/);

    await pickDate(page, "vi", s.day);
    await slotButton(page, "vi", "10:30").click();
    await fillContact(page, "vi", "Khach reload", phone);
    await page.reload();
    await expect(submitButton(page, "vi")).toBeDisabled();
    expect(await bookingsOf(phone)).toHaveLength(0);

    await pickDate(page, "vi", s.day);
    await slotButton(page, "vi", "10:30").click();
    await fillContact(page, "vi", "Khach double", phone);
    await submitButton(page, "vi").dblclick();
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    const rows = await bookingsOf(phone);
    expect(rows, "one press-pair, one booking").toHaveLength(1);
    expect(rows[0].status).toBe("CONFIRMED");
  });
});

test.describe("web is book-only; the 2-hour cutoff and cancel live in the API (QC-14, BUG-STAFF-1, C6)", () => {
  test("a web booking inside 2 hours can be neither rescheduled nor cancelled by the customer; one outside 2 hours cancels", async ({ page }) => {
    // A zone where it is daytime now, so the next hours are on today's shift.
    const zone = ["Asia/Ho_Chi_Minh", "Europe/London", "America/New_York", "Pacific/Auckland", "Asia/Tokyo", "America/Los_Angeles"].find((tz) => {
      const hour = Number(localTime(tz, new Date()).slice(0, 2));
      return hour >= 6 && hour <= 17;
    })!;
    const branch = await seedBranch("cutoff", zone);
    const service = await seedService("cutoff", 3000, 30);
    const tech = await seedTechnician(branch, "Cutoff", [service.id]);
    const today = localDate(zone);
    await seedShift(tech, today, "00:00", "23:45");
    const phone = await signedIn(page);
    await page.goto(bookingUrl("vi", branch.id, service.id));
    await pickDate(page, "vi", today);
    const first = (await slotLabels(page, "vi"))[0];
    await slotButton(page, "vi", first).click();
    await fillContact(page, "vi", "Khach cutoff", phone);
    await submitButton(page, "vi").click();
    await expect(page.getByText(/YN-[0-9A-F]{8}/)).toBeVisible();
    // The confirmation offers no reschedule or cancel: the web is book-only (QC-14).
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);

    const [row] = await bookingsOf(phone);
    expect(new Date(row.starts_at).getTime() - Date.now()).toBeLessThan(2 * 3_600_000);
    const customer = await customerLogin(phone);
    const later = new Date(new Date(row.starts_at).getTime() + 30 * 60_000).toISOString();
    const moved = await call("POST", `/me/appointments/${row.id}/reschedule`, { token: customer.token, body: { startsAt: later }, ifMatch: row.version });
    expect(moved.status).toBe(409);
    expect(moved.error?.code).toBe("RESCHEDULE_NOT_ALLOWED");
    // A CONFIRMED booking inside the 2-hour cutoff is not the customer's to cancel either (BR cutoff).
    const late = await call("POST", `/me/appointments/${row.id}/cancellation`, { token: customer.token, body: { reasonCode: "CUSTOMER_REQUEST" }, ifMatch: row.version });
    expect(late.status).toBe(409);
    expect((await one(`SELECT status FROM appointments WHERE id = $1`, [row.id])).status).toBe("CONFIRMED");

    // Outside the cutoff, cancel works and frees the technician's slot.
    const tomorrow = addDays(today, 2);
    await seedShift(tech, tomorrow, "09:00", "12:00");
    const startsAt = localInstant(zone, tomorrow, "10:00").toISOString();
    const held = await ok("POST", "/appointments", { token: customer.token, body: { branchId: branch.id, staffId: tech.id, serviceIds: [service.id], startsAt } });
    const confirmed = await ok("POST", `/appointments/${held.appointment.id}/confirmation`, { token: customer.token, body: {} });
    const cancelled = await call("POST", `/me/appointments/${held.appointment.id}/cancellation`, { token: customer.token, body: { reasonCode: "CUSTOMER_REQUEST" }, ifMatch: confirmed.version });
    expect(cancelled.status).toBe(200);
    expect((await one(`SELECT status FROM appointments WHERE id = $1`, [held.appointment.id])).status).toMatch(/^CANCELLED/);
    const states = await sql(`SELECT state FROM resource_reservations WHERE appointment_id = $1`, [held.appointment.id]);
    expect(states.map((hold) => hold.state)).toEqual(["RELEASED", "RELEASED"]);
  });
});

test.describe("known follow-ups, confirmed (final-report-batch2 section 4)", () => {
  // KNOWN web-name-field: the step-2 "Name" field is required but never sent to the API.
  test("the name typed on step 2 reaches the booking", async ({ page }) => {
    knownFailure("KNOWN web-name-field: the name is required but not sent");
    const s = await salon("name");
    const phone = await signedIn(page);
    await page.goto(bookingUrl("vi", s.branch.id, s.service.id));
    await pickDate(page, "vi", s.day);
    await slotButton(page, "vi", "11:00").click();
    await fillContact(page, "vi", "Ten Rieng E2E", phone);
    const create = waitForCreate(page);
    await submitButton(page, "vi").click();
    expect(JSON.stringify((await create).postDataJSON())).toContain("Ten Rieng E2E");
  });

  // KNOWN web-sms-confirm-page: the SMS link /appointments/{id}/confirm has no page on the web.
  test("the SMS confirmation link opens a page", async ({ page }) => {
    knownFailure("KNOWN web-sms-confirm-page: no page for /appointments/{id}/confirm");
    const response = await page.goto(`/appointments/00000000-0000-4000-8000-000000000000/confirm`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: plain(siteText("ja", "booking", "stepTwo.title")) })).toHaveCount(0);
    await expect(page.getByText(/404|見つかりません|không tìm thấy/i)).toHaveCount(0);
  });
});
