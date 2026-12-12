import { call, ok } from "./support/api";
import {
  apiErrorText,
  apptText,
  branchCustomer,
  counterBooking,
  detailPanel,
  expireHoldNow,
  expectNoRawApiMessage,
  heldBooking,
  moveStart,
  newCustomer,
  openConsole,
  pickAdminDate,
  pickAdminTime,
  status,
  toast,
  transition,
  version,
  type AdminLocale,
} from "./support/admin";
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
 * Console Appointments screen, full stack. Items: CLIENT-13, CLIENT-28..32,
 * CLIENT-35, CLIENT-37 (FE #78) on the API of platform #90.
 */

const TZ = "Asia/Ho_Chi_Minh";

interface Floor {
  readonly branch: Branch;
  readonly service: Service;
  readonly techs: Technician[];
  readonly today: string;
  readonly tomorrow: string;
}

/** A branch with `count` qualified technicians on shift today and tomorrow. */
async function floor(label: string, count: number): Promise<Floor> {
  const branch = await seedBranch(label, TZ);
  const service = await seedService(label, 4000, 60);
  const today = localDate(TZ);
  const tomorrow = addDays(today, 1);
  const techs: Technician[] = [];
  for (let index = 0; index < count; index++) {
    const tech = await seedTechnician(branch, `Tech${index + 1} ${label}`, [service.id]);
    await seedShift(tech, today, "00:00", "23:45");
    await seedShift(tech, tomorrow, "00:00", "23:45");
    techs.push(tech);
  }
  return { branch, service, techs, today, tomorrow };
}

const at = (date: string, time: string) => localInstant(TZ, date, time);

function button(page: import("@playwright/test").Page, locale: AdminLocale, key: string) {
  return detailPanel(page, locale).getByRole("button", { name: apptText(locale, key), exact: true });
}

async function openAppointment(page: import("@playwright/test").Page, branch: Branch, id: string, locale: AdminLocale = "en") {
  await openConsole(page, await ownerBrowserLogin(), `/admin/appointments?id=${id}`, { branch, locale });
  await expect(detailPanel(page, locale).getByRole("heading", { name: apptText(locale, "detail.heading") })).toBeVisible();
}

function statusLabel(locale: AdminLocale, key: string) {
  return adminText(locale, `admin.appointmentStatus.${key}`);
}

test.describe("appointment status buttons (CLIENT-28, CLIENT-29)", () => {
  test("each status offers only the actions the API takes, EXPIRED reads as expired, and the offered no-show works", async ({ page }) => {
    const f = await floor("status", 7);
    const [t1, t2, t3, t4, t5, t6, t7] = f.techs;
    const pending = await heldBooking(f.branch, await newCustomer(), t1, f.service, at(f.tomorrow, "10:00"));
    const confirmed = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach Confirmed")).id, t2, f.service, at(f.tomorrow, "10:00"));
    const late = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach Late")).id, t3, f.service, at(f.tomorrow, "12:00"));
    await moveStart(late.id, new Date(Date.now() - 25 * 60_000));
    const checkedIn = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach Checkin")).id, t4, f.service, at(f.tomorrow, "10:00"));
    await transition(f.branch, checkedIn.id, "check-in");
    const inService = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach Service")).id, t5, f.service, at(f.tomorrow, "10:00"));
    await transition(f.branch, inService.id, "check-in");
    await transition(f.branch, inService.id, "service-start");
    const cancelled = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach Cancel")).id, t6, f.service, at(f.tomorrow, "10:00"));
    await transition(f.branch, cancelled.id, "cancellation", { reasonCode: "ADMIN_CALENDAR_CANCEL" });
    const expired = await heldBooking(f.branch, await newCustomer(), t7, f.service, at(f.tomorrow, "15:00"));
    await expireHoldNow(f.branch, expired.id);

    const L: AdminLocale = "en";
    const expectations: Array<[string, string, Record<string, boolean>]> = [
      [pending.id, "PENDING", { checkIn: false, noShow: false, edit: true, cancel: true, assign: true }],
      [confirmed.id, "CONFIRMED", { checkIn: true, noShow: false, edit: true, cancel: true, assign: true }],
      [late.id, "CONFIRMED", { checkIn: true, noShow: true, edit: true, cancel: true, assign: true }],
      [checkedIn.id, "CHECKED_IN", { checkIn: false, serviceStart: true, noShow: false, edit: false, cancel: true, assign: true }],
      [inService.id, "IN_SERVICE", { serviceStart: false, serviceComplete: true, edit: false, cancel: false, assign: true }],
      [cancelled.id, "CANCELLED", { checkIn: false, edit: false, cancel: false, assign: false }],
      [expired.id, "EXPIRED", { checkIn: false, noShow: false, edit: false, cancel: false, assign: false }],
    ];
    const keyOf: Record<string, string> = {
      checkIn: "lifecycle.checkIn",
      serviceStart: "lifecycle.serviceStart",
      serviceComplete: "lifecycle.serviceComplete",
      noShow: "lifecycle.noShow",
      edit: "detail.edit",
      cancel: "detail.cancel",
      assign: "detail.assignStaff",
    };
    for (const [id, statusKey, offered] of expectations) {
      await test.step(`${statusKey} ${id.slice(0, 8)}`, async () => {
        await openAppointment(page, f.branch, id, L);
        await expect(detailPanel(page, L).getByText(statusLabel(L, statusKey), { exact: true })).toBeVisible();
        for (const [action, shown] of Object.entries(offered)) {
          await expect(button(page, L, keyOf[action]), `${statusKey}: ${action}`).toHaveCount(shown ? 1 : 0);
        }
      });
    }
    // The no-show the panel offered past start + 20 minutes is taken by the API.
    await openAppointment(page, f.branch, late.id, L);
    await button(page, L, "lifecycle.noShow").click();
    await expect(detailPanel(page, L).getByText(statusLabel(L, "NO_SHOW"), { exact: true })).toBeVisible();
    expect(await status(late.id)).toBe("NO_SHOW");
  });
});

test.describe("412 refetch (CLIENT-32)", () => {
  for (const L of ["en", "ja", "vi"] as const) {
    test(`${L}: a booking changed elsewhere shows the localized reason, reloads, and the next action works`, async ({ page }) => {
      const f = await floor(`refetch-${L}`, 2);
      const cancelledElsewhere = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach 409")).id, f.techs[0], f.service, at(f.tomorrow, "10:00"));
      const checkedElsewhere = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach 412")).id, f.techs[1], f.service, at(f.tomorrow, "10:00"));

      // 409: cancelled on another device while this screen still offers check-in.
      await openAppointment(page, f.branch, cancelledElsewhere.id, L);
      await expect(button(page, L, "lifecycle.checkIn")).toBeVisible();
      await transition(f.branch, cancelledElsewhere.id, "cancellation", { reasonCode: "ADMIN_CALENDAR_CANCEL" });
      const refused = page.waitForResponse((r) => r.url().endsWith(`/${cancelledElsewhere.id}/check-in`));
      await button(page, L, "lifecycle.checkIn").click();
      const answer = await refused;
      expect(answer.status()).toBe(412);
      expect((await answer.json()).error.code).toBe("VERSION_CONFLICT");
      // The reason is raised as a toast; the panel's lifecycle row (and its inline alert) is gone
      // once the reload shows the visit as cancelled.
      await expect(toast(page, apiErrorText(L, "VERSION_CONFLICT"))).toBeVisible();
      await expect(detailPanel(page, L).getByText(statusLabel(L, "CANCELLED"), { exact: true })).toBeVisible();
      await expect(button(page, L, "lifecycle.checkIn")).toHaveCount(0);
      await expectNoRawApiMessage(page);
      expect(await status(cancelledElsewhere.id)).toMatch(/^CANCELLED/);

      // 412: checked in on another device; the stale version is refused, the screen reloads,
      // and the step it offers next goes through.
      await openAppointment(page, f.branch, checkedElsewhere.id, L);
      await expect(button(page, L, "lifecycle.checkIn")).toBeVisible();
      await transition(f.branch, checkedElsewhere.id, "check-in");
      const stale = page.waitForResponse((r) => r.url().endsWith(`/${checkedElsewhere.id}/check-in`));
      await button(page, L, "lifecycle.checkIn").click();
      const staleAnswer = await stale;
      expect(staleAnswer.status()).toBe(412);
      await expect(detailPanel(page, L).getByRole("alert")).toHaveText(apiErrorText(L, "VERSION_CONFLICT"));
      await expect(toast(page, apiErrorText(L, "VERSION_CONFLICT"))).toBeVisible();
      await button(page, L, "lifecycle.serviceStart").click();
      await expect(detailPanel(page, L).getByText(statusLabel(L, "IN_SERVICE"), { exact: true })).toBeVisible();
      expect(await status(checkedElsewhere.id)).toBe("IN_SERVICE");
    });
  }
});

test.describe("reassign staff (CLIENT-30)", () => {
  /** Opens the reassign modal on a booking whose branch has free, off-shift, busy, on-leave and unskilled technicians. */
  async function reassignFloor(page: import("@playwright/test").Page, label: string) {
    const f = await floor(label, 2);
    const [current, free] = f.techs;
    const offShift = await seedTechnician(f.branch, `Offshift ${label}`, [f.service.id]);
    await seedShift(offShift, f.tomorrow, "15:00", "20:00");
    const busy = await seedTechnician(f.branch, `Busy ${label}`, [f.service.id]);
    await seedShift(busy, f.tomorrow, "00:00", "23:45");
    await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach busy")).id, busy, f.service, at(f.tomorrow, "10:30"));
    const onLeave = await seedTechnician(f.branch, `Leave ${label}`, [f.service.id]);
    await seedShift(onLeave, f.tomorrow, "00:00", "23:45");
    const { token } = await ownerLogin();
    const leave = await ok("POST", `/admin/branches/${f.branch.id}/leave-requests`, { token, body: { staffId: onLeave.id, from: f.tomorrow, to: f.tomorrow, reason: "e2e" } });
    await ok("POST", `/admin/branches/${f.branch.id}/leave-requests/${leave.id}/decision`, { token, body: { decision: "APPROVE" } });
    const unskilled = await seedTechnician(f.branch, `Unskilled ${label}`, []);
    await seedShift(unskilled, f.tomorrow, "00:00", "23:45");

    const booking = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach assign")).id, current, f.service, at(f.tomorrow, "10:00"));
    await openAppointment(page, f.branch, booking.id, "en");
    await button(page, "en", "detail.assignStaff").click();
    const modal = page.getByRole("dialog", { name: apptText("en", "assign.title") });
    await expect(modal.getByRole("radio").first()).toBeVisible();
    return { f, current, free, booking, modal };
  }

  async function assignTo(page: import("@playwright/test").Page, modal: import("@playwright/test").Locator, bookingId: string, name: string) {
    await modal.getByRole("radio", { name }).check();
    const assigned = page.waitForResponse((r) => r.url().endsWith(`/${bookingId}/assignment`));
    await modal.getByRole("button", { name: apptText("en", "assign.submit") }).click();
    expect((await assigned).status()).toBe(200);
    await expect(modal).toHaveCount(0);
  }

  test("the modal lists only technicians who can take the slot, and the pick is saved", async ({ page }) => {
    const { current, free, booking, modal } = await reassignFloor(page, "assign");
    const names = await modal.locator("label").filter({ has: page.getByRole("radio") }).allInnerTexts();
    expect(names.map((name) => name.trim()).sort()).toEqual([current.displayName, free.displayName].sort());
    await assignTo(page, modal, booking.id, free.displayName);
    expect((await one(`SELECT staff_id FROM appointments WHERE id = $1`, [booking.id])).staff_id).toBe(free.id);
    expect((await one(`SELECT resource_key FROM resource_reservations WHERE appointment_id = $1 AND resource_key LIKE 'STAFF:%' AND state = 'BOOKED'`, [booking.id])).resource_key).toBe(`STAFF:${free.id}`);
    await page.reload();
    await expect(detailPanel(page, "en")).toContainText(free.displayName);
  });

  test("the detail panel names the new technician right after the reassign", async ({ page }) => {
    const { free, booking, modal } = await reassignFloor(page, "assignname");
    await assignTo(page, modal, booking.id, free.displayName);
    expect((await one(`SELECT staff_id FROM appointments WHERE id = $1`, [booking.id])).staff_id).toBe(free.id);
    await expect(detailPanel(page, "en").getByRole("definition").filter({ hasText: free.displayName })).toBeVisible({ timeout: 8_000 });
  });
});

test.describe("counter create form (CLIENT-31, CLIENT-35, CLIENT-37)", () => {
  test("as MANAGER: a full phone finds a masked customer, the local turnaround check agrees with the API, a released hold does not block, and day +61 is refused", async ({ page }) => {
    const f = await floor("counter", 1);
    const [tech] = f.techs;
    const manager = await seedAdminAccount("MANAGER", f.branch, "Manager counter");
    const walkIn = await branchCustomer(f.branch, "Walkin Counter");
    const regular = await branchCustomer(f.branch, "Regular Counter");
    const regularBooking = await counterBooking(f.branch, regular.id, tech, f.service, at(f.tomorrow, "10:00"));
    const expiredHold = await heldBooking(f.branch, await newCustomer(), tech, f.service, at(f.tomorrow, "14:00"));
    await expireHoldNow(f.branch, expiredHold.id);

    const L: AdminLocale = "en";
    // Deep-link the booked day, independent of the browser and branch midnight boundary.
    await openConsole(page, await manager.login(), `/admin/appointments?id=${regularBooking.id}`, { branch: f.branch, locale: L });
    await expect(detailPanel(page, L)).toContainText(regular.displayName);
    await page.getByRole("button", { name: apptText(L, "toolbar.create") }).click();
    const form = page.getByRole("dialog", { name: apptText(L, "form.addTitle") });

    // CLIENT-35: the list masks phones for a manager; the full number still finds the customer.
    await form.getByRole("textbox", { name: apptText(L, "form.customerSearch") }).fill(walkIn.phone);
    const match = form.getByRole("radio", { name: new RegExp(walkIn.displayName) });
    await expect(match).toBeVisible();
    await expect(match).not.toContainText(walkIn.phone);
    await match.click();
    await expect(form.getByRole("radiogroup").getByRole("radio")).toHaveCount(1);

    await form.getByRole("checkbox", { name: apptText(L, "booking.otherTime") }).check();
    await form.getByRole("radio", { name: tech.displayName, exact: true }).check();

    // CLIENT-31: 11:15 is inside the 30-minute turnaround after 10:00-11:00. The form refuses
    // it locally, and the API agrees.
    await pickAdminTime(page, form.getByRole("button", { name: apptText(L, "form.startTime") }), "11:15");
    await form.getByRole("button", { name: apptText(L, "form.create") }).click();
    await expect(form.getByRole("alert")).toHaveText(apptText(L, "form.conflict"));
    const { token } = await ownerLogin();
    const api = await call("POST", `/admin/branches/${f.branch.id}/appointments`, {
      token,
      body: { customerId: walkIn.id, staffId: tech.id, serviceIds: [f.service.id], startsAt: at(f.tomorrow, "11:15").toISOString() },
    });
    expect(api.status, "the API refuses the slot the console refused").toBe(409);

    // CLIENT-37: past day +60 the form refuses before calling the API.
    const beyond = addDays(f.today, 61);
    const calendar = form.getByRole("application", { name: new RegExp(apptText(L, "form.date")) });
    const fromMonth = new Date(`${f.tomorrow}T12:00:00Z`);
    const endMonth = new Date(`${beyond}T12:00:00Z`);
    const months = (endMonth.getUTCFullYear() - fromMonth.getUTCFullYear()) * 12 + endMonth.getUTCMonth() - fromMonth.getUTCMonth();
    for (let index = 0; index < months; index++) await calendar.locator('button[slot="next"]').click();
    const beyondLabel = new Intl.DateTimeFormat("en", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(endMonth);
    await expect(calendar.getByRole("button", { name: beyondLabel, exact: true })).toBeDisabled();
    expect((await call("POST", `/admin/branches/${f.branch.id}/appointments`, {
      token,
      body: { customerId: walkIn.id, staffId: tech.id, serviceIds: [f.service.id], startsAt: at(beyond, "10:00").toISOString() },
    })).error?.code).toBe("OUTSIDE_BOOKING_WINDOW");

    // An EXPIRED hold keeps nobody: 14:00 is free for the console and for the API.
    await form.getByRole("button", { name: apptText(L, "booking.tomorrow"), exact: true }).click();
    await pickAdminTime(page, form.getByRole("button", { name: apptText(L, "form.startTime") }), "14:00");
    const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`/branches/${f.branch.id}/appointments`));
    await form.getByRole("button", { name: apptText(L, "form.create") }).click();
    expect((await created).status()).toBe(201);
    await expect(form).toHaveCount(0);
    const row = await one(`SELECT status, staff_id, starts_at, source FROM appointments WHERE customer_id = $1`, [walkIn.id]);
    expect(row).toMatchObject({ status: "CONFIRMED", staff_id: tech.id, source: "COUNTER" });
    expect(new Date(row.starts_at).toISOString()).toBe(at(f.tomorrow, "14:00").toISOString());
  });

  test("a salon reschedule past day +60 is refused by the API and the console says why (CLIENT-37)", async ({ page }) => {
    const f = await floor("resched", 1);
    const booking = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach resched")).id, f.techs[0], f.service, at(f.tomorrow, "10:00"));
    const { token } = await ownerLogin();
    const beyond = await call("POST", `/admin/branches/${f.branch.id}/appointments/${booking.id}/reschedule`, {
      token,
      body: { startsAt: at(addDays(f.today, 62), "10:00").toISOString() },
      ifMatch: booking.version,
    });
    expect(beyond.error?.code).toBe("OUTSIDE_BOOKING_WINDOW");
    const past = await call("POST", `/admin/branches/${f.branch.id}/appointments/${booking.id}/reschedule`, {
      token,
      body: { startsAt: at(addDays(f.today, -1), "10:00").toISOString() },
      ifMatch: booking.version,
    });
    expect(past.error?.code).toBe("OUTSIDE_BOOKING_WINDOW");

    await openAppointment(page, f.branch, booking.id, "ja");
    await button(page, "ja", "detail.edit").click();
    const form = page.getByRole("dialog", { name: apptText("ja", "form.editTitle") });
    await pickAdminDate(page, form.getByRole("button", { name: apptText("ja", "form.date") }), f.tomorrow, addDays(f.today, 61));
    await form.getByRole("button", { name: apptText("ja", "form.save") }).click();
    await expect(form.getByText(apptText("ja", "validation.dateBeyondWindow", { days: 60 }))).toBeVisible();
    expect((await one(`SELECT starts_at, version FROM appointments WHERE id = $1`, [booking.id])).version).toBe(booking.version);
  });
});

test.describe("technician view (CLIENT-13)", () => {
  test("a STAFF login sees the real customer and staff names on the selected visit", async ({ page }) => {
    const f = await floor("staffview", 0);
    const account = await seedAdminAccount("STAFF", f.branch, "Kim Staffview");
    const me = await staffOfAccount(account.id);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [me.id, [f.service.id]]);
    await seedShift(me, f.tomorrow, "00:00", "23:45");
    const customer = await branchCustomer(f.branch, "Hanako Staffview");
    const booking = await counterBooking(f.branch, customer.id, me, f.service, at(f.tomorrow, "10:00"));

    await openConsole(page, await account.login(), `/admin/appointments?id=${booking.id}`, { branch: f.branch, locale: "en" });
    const panel = detailPanel(page, "en");
    await expect(panel.getByRole("heading", { name: customer.displayName })).toBeVisible();
    await expect(panel).toContainText(me.displayName);
    await expect(panel).not.toContainText(apptText("en", "fallback.customer"));
  });

  // KNOWN client-13-other-rows: for STAFF only the selected visit has real names; other rows keep the fallback.
  test("a STAFF login sees real names on the rows it has not selected", async ({ page }) => {
    const f = await floor("staffrows", 0);
    const account = await seedAdminAccount("STAFF", f.branch, "Kim Staffrows");
    const me = await staffOfAccount(account.id);
    await sql(`UPDATE staff SET service_ids = $2::uuid[] WHERE id = $1`, [me.id, [f.service.id]]);
    await seedShift(me, f.tomorrow, "00:00", "23:45");
    const first = await branchCustomer(f.branch, "Aiko Staffrows");
    const second = await branchCustomer(f.branch, "Yumi Staffrows");
    const selected = await counterBooking(f.branch, first.id, me, f.service, at(f.tomorrow, "09:00"));
    await counterBooking(f.branch, second.id, me, f.service, at(f.tomorrow, "13:00"));
    await openConsole(page, await account.login(), `/admin/appointments?id=${selected.id}`, { branch: f.branch, locale: "en" });
    const list = page.getByRole("list", { name: apptText("en", "list.ariaLabel") });
    await expect(list.getByText(first.displayName)).toBeVisible();
    knownFailure("KNOWN client-13-other-rows: rows not selected keep the fallback name for STAFF");
    await expect(list.getByText(second.displayName)).toBeVisible({ timeout: 5_000 });
  });
});

test.describe("appointments resilience", () => {
  test("a reload keeps the deep-linked visit, back returns to it, a double-clicked check-in checks in once, and an empty day says so", async ({ page }) => {
    const f = await floor("apres", 1);
    const booking = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach resilience")).id, f.techs[0], f.service, at(f.tomorrow, "10:00"));
    await openAppointment(page, f.branch, booking.id, "en");
    await page.reload();
    await expect(detailPanel(page, "en").getByText(statusLabel("en", "CONFIRMED"), { exact: true })).toBeVisible();

    const checkIns: number[] = [];
    page.on("response", (r) => {
      if (r.url().endsWith(`/${booking.id}/check-in`)) checkIns.push(r.status());
    });
    await button(page, "en", "lifecycle.checkIn").dblclick();
    await expect(detailPanel(page, "en").getByText(statusLabel("en", "CHECKED_IN"), { exact: true })).toBeVisible();
    expect(await status(booking.id)).toBe("CHECKED_IN");
    expect(checkIns.filter((code) => code < 300), "one successful check-in").toHaveLength(1);
    expect(await version(booking.id)).toBe(booking.version + 1);

    // The overview is left once it has signed in: back pressed during its boot refresh is tested below.
    const signedIn = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/auth/sessions/refresh"));
    await page.goto("/admin");
    expect((await signedIn).status()).toBe(200);
    await page.goBack();
    await expect(detailPanel(page, "en").getByText(statusLabel("en", "CHECKED_IN"), { exact: true })).toBeVisible();

    // The branch has nothing today: the list says so.
    await openConsole(page, await ownerBrowserLogin(), "/admin/appointments", { branch: f.branch, locale: "en" });
    await expect(page.getByRole("status").filter({ hasText: apptText("en", "list.empty") })).toBeVisible();
  });

  test("back pressed while the next page is still signing in keeps the login", async ({ page }) => {
    const f = await floor("apback", 1);
    const booking = await counterBooking(f.branch, (await branchCustomer(f.branch, "Khach back")).id, f.techs[0], f.service, at(f.tomorrow, "10:00"));
    await openAppointment(page, f.branch, booking.id, "en");
    await expect(detailPanel(page, "en").getByText(statusLabel("en", "CONFIRMED"), { exact: true })).toBeVisible();
    // The overview's boot refresh reaches the API and is answered for real; the answer is only held
    // until back has been pressed, as on a slow line (the run that found this lost it to a quick back).
    let answered!: () => void;
    const reachedApi = new Promise<void>((resolve) => (answered = resolve));
    let release!: () => void;
    const leftThePage = new Promise<void>((resolve) => (release = resolve));
    await page.context().route(
      "**/auth/sessions/refresh",
      async (route) => {
        const response = await route.fetch();
        answered();
        await leftThePage;
        await route.fulfill({ response }).catch(() => undefined);
      },
      { times: 1 },
    );
    await page.goto("/admin");
    await reachedApi;
    await page.goBack();
    release();
    await expect(detailPanel(page, "en").getByText(statusLabel("en", "CONFIRMED"), { exact: true })).toBeVisible({ timeout: 5_000 });
  });
});

