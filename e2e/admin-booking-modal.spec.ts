import { branchCustomer, openConsole } from "./support/admin";
import { ok } from "./support/api";
import { adminText, expect, test } from "./support/fixtures";
import { addDays, localDate, one, ownerBrowserLogin, ownerLogin, seedAdminAccount, seedBranch, seedService, seedShift, seedTechnician, sql, type Technician } from "./support/world";
import { closeDb } from "./support/db";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

test.afterAll(closeDb);

test("counter booking: calendar, 32 services, 12 staff, two-way availability and responsive summary", async ({ page }) => {
  const zone = "Asia/Tokyo";
  const branch = await seedBranch("Booking modal R2", zone);
  const today = localDate(zone);
  const tomorrow = addDays(today, 1);
  const categoryNames = ["Chăm sóc móng", "Sơn gel", "Nail nghệ thuật", "Chăm sóc chân"];
  const categories: string[] = [];
  for (const [index, name] of categoryNames.entries()) {
    const row = await one<{ id: string }>(`INSERT INTO domain_records (kind, external_key, payload)
      VALUES ('SERVICE_CATEGORY', $1, $2::jsonb) RETURNING id`, [randomUUID(), JSON.stringify({ code: `R2_${index}_${randomUUID()}`, name, nameVi: name, nameJa: name, branchIds: [branch.id], branchScope: [branch.id], sortOrder: index })]);
    categories.push(row.id);
  }
  const labels = ["Chăm sóc móng cơ bản", "Sơn gel một màu", "Vẽ hoa thủ công", "Chăm sóc gót chân"];
  const services = [];
  for (let index = 0; index < 32; index++) {
    const service = await seedService(`R2 ${index}`, 5500 + Math.floor(index / 4) * 500, 50);
    const name = `${labels[index % 4]}${index < 4 ? "" : ` ${Math.floor(index / 4) + 1}`}`;
    await sql('UPDATE services SET name = $2, "nameJa" = $2, category_id = $3 WHERE id = $1', [service.id, name, categories[index % 4]]);
    services.push({ ...service, name });
  }
  const names = ["Yuki", "Aiko", "Hana", "Mai", "Đặng Ánh", "Sakura", "Emi", "Linh", "Yumi", "Haruka", "Mio", "Nana"];
  const staff: Technician[] = [];
  for (const [index, name] of names.entries()) {
    const member = await seedTechnician(branch, name, services.map((service) => service.id));
    await sql('UPDATE staff SET display_name = $2 WHERE id = $1', [member.id, name]);
    staff.push({ ...member, displayName: name });
    if (index < 11) await seedShift(member, tomorrow, index === 10 ? "13:00" : "09:00", "20:00");
  }
  const customer = await branchCustomer(branch, "Nguyễn Thu Hương");
  const text = (key: string) => adminText("vi", `admin.appointments.${key}`);
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openConsole(page, await ownerBrowserLogin(), "/admin/appointments", { branch, locale: "vi" });
  await page.getByRole("button", { name: text("toolbar.create"), exact: true }).click();
  const modal = page.getByRole("dialog", { name: text("form.addTitle") });
  const serviceList = modal.getByRole("listbox", { name: text("form.service") });
  await expect(serviceList.getByRole("option")).toHaveCount(32);
  expect(await serviceList.evaluate((element) => element.clientHeight <= 320 && element.scrollHeight > element.clientHeight)).toBe(true);
  const serviceSearch = modal.getByRole("searchbox", { name: text("booking.searchServices") });
  await serviceSearch.fill("son gel");
  await expect(serviceList.getByRole("option")).toHaveCount(8);
  await modal.getByRole("button", { name: categoryNames[3], exact: true }).click();
  await expect(modal.getByText(text("booking.noServiceResults"))).toBeVisible();
  await modal.getByRole("button", { name: text("booking.allCategories"), exact: true }).click();
  await serviceSearch.fill(services[0].name);
  await serviceSearch.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(serviceList.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await serviceSearch.fill("");
  await expect(modal.getByRole("radio", { name: text("booking.anyStaff"), exact: true })).toBeChecked();
  await modal.getByRole("button", { name: text("booking.tomorrow"), exact: true }).click();
  const calendar = modal.getByRole("application", { name: new RegExp(text("form.date")) });
  await expect(calendar).toBeVisible();
  await expect(modal.getByRole("radio", { name: "09:00", exact: true })).toBeEnabled();
  await expect(modal.getByRole("radio", { name: "Nana", exact: true })).toBeDisabled();
  await expect(modal.getByRole("radio", { name: "Mio", exact: true })).toBeEnabled();
  // Staff can be chosen before a time; the request and grid follow that choice.
  const staffRequest = page.waitForResponse((response) => response.url().includes("/availability?") && new URL(response.url()).searchParams.get("staffId") === staff[0].id);
  await modal.getByRole("radio", { name: "Yuki", exact: true }).check();
  expect((await staffRequest).status()).toBe(200);
  await modal.getByRole("radio", { name: text("booking.anyStaff"), exact: true }).check();
  await modal.getByRole("radio", { name: "09:00", exact: true }).check();
  await expect(modal.getByRole("radio", { name: "Mio", exact: true })).toBeDisabled();
  const staffSearch = modal.getByRole("searchbox", { name: text("booking.searchStaff") });
  await staffSearch.fill("dang anh");
  await expect(modal.getByRole("radio", { name: "Đặng Ánh", exact: true })).toBeVisible();
  await expect(modal.getByRole("radio", { name: "Yuki", exact: true })).toHaveCount(0);
  await staffSearch.fill("");
  const summary = modal.getByRole("complementary", { name: text("booking.summary") });
  await expect(summary).toContainText("09:00 – 09:50");
  await expect(summary).toContainText("¥5.500");
  await expect(summary).toContainText(customer.displayName);
  await mkdir("e2e/artifacts/screenshots", { recursive: true });
  await modal.locator(".modal__body").evaluate((element) => { element.scrollTop = 0; });
  await page.screenshot({ animations: "disabled", path: "e2e/artifacts/screenshots/admin-booking-modal-services.png" });
  await staffSearch.scrollIntoViewIfNeeded();
  await page.screenshot({ animations: "disabled", path: "e2e/artifacts/screenshots/admin-booking-modal-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await calendar.scrollIntoViewIfNeeded();
  expect(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ animations: "disabled", path: "e2e/artifacts/screenshots/admin-booking-modal-mobile.png" });
  await staffSearch.scrollIntoViewIfNeeded();
  await expect(modal.getByRole("radio", { name: "Aiko", exact: true }).locator("..").getByText("Aiko", { exact: true })).toBeVisible();
  await page.screenshot({ animations: "disabled", path: "e2e/artifacts/screenshots/admin-booking-modal-mobile-staff.png" });
  await summary.scrollIntoViewIfNeeded();
  await expect(summary.getByRole("button", { name: text("form.create"), exact: true })).toBeVisible();
  await page.screenshot({ animations: "disabled", path: "e2e/artifacts/screenshots/admin-booking-modal-mobile-summary.png" });
  const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith(`/branches/${branch.id}/appointments`));
  await summary.getByRole("button", { name: text("form.create"), exact: true }).click();
  expect((await saved).status()).toBe(201);
  await expect(modal).toHaveCount(0);
  const row = await one("SELECT staff_id, service_ids, source, status FROM appointments WHERE customer_id = $1", [customer.id]);
  expect(row).toMatchObject({ service_ids: [services[0].id], source: "COUNTER", status: "CONFIRMED" });
  expect(staff.slice(0, 10).map((member) => member.id)).toContain(row.staff_id);
});

// Batch 5: what FE #86 / platform #95 promised and the test above does not assert:
// the summary total comes from the staff quote (A2, W9), the booking card reaches Messages (A1),
// and a double-clicked "Tạo lịch hẹn" books once (one appointment, one card).
test("as MANAGER: the total is the quoted sale price (not 'Tạm tính'), a double-click books once, and the booking card shows in Messages", async ({ page }) => {
  const zone = "Asia/Tokyo";
  const branch = await seedBranch("Booking modal quote", zone);
  const service = await seedService("Quote gel", 5000, 60);
  const tech = await seedTechnician(branch, "Quote tech", [service.id]);
  const tomorrow = addDays(localDate(zone), 1);
  await seedShift(tech, tomorrow, "09:00", "20:00");
  const { token } = await ownerLogin();
  await ok("POST", "/admin/sales", {
    token,
    body: {
      name: `E2E quote sale ${service.id.slice(0, 6)}`,
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      rule: { type: "PERCENT", value: 20 },
      designs: { mode: "NONE", ids: [] },
      services: { mode: "ITEMS", ids: [service.id] },
    },
  });
  const customer = await branchCustomer(branch, `Khach bao gia ${randomUUID().slice(0, 4)}`);
  const manager = await seedAdminAccount("MANAGER", branch, "Quote manager");
  const text = (key: string, values: Record<string, string | number> = {}) => adminText("vi", `admin.appointments.${key}`, values);
  await openConsole(page, await manager.login(), "/admin/appointments", { branch, locale: "vi" });
  const quoted = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/pricing/quotes"));
  await page.getByRole("button", { name: text("toolbar.create"), exact: true }).click();
  const modal = page.getByRole("dialog", { name: text("form.addTitle") });
  await modal.getByRole("textbox", { name: text("form.customerSearch") }).fill(customer.phone);
  await modal.getByRole("radio", { name: new RegExp(customer.displayName) }).click();
  await expect(modal.getByRole("listbox", { name: text("form.service") }).getByRole("option", { name: new RegExp(service.name) })).toHaveAttribute("aria-selected", "true");
  const quote = await quoted;
  expect(quote.status(), "A2: a MANAGER token may price a cart").toBe(200);
  expect((await quote.json()).data).toMatchObject({ total: 4000 });
  expect((await quote.json()).data.quoteToken).toBeUndefined();
  await modal.getByRole("button", { name: text("booking.tomorrow"), exact: true }).click();
  await modal.getByRole("radio", { name: "10:00", exact: true }).check();
  const summary = modal.getByRole("complementary", { name: text("booking.summary") });
  await expect(summary).toContainText("¥4.000");
  await expect(summary.getByText(text("booking.estimated"), { exact: true })).toHaveCount(0);

  const posts: number[] = [];
  page.on("response", (r) => { if (r.request().method() === "POST" && r.url().endsWith(`/branches/${branch.id}/appointments`)) posts.push(r.status()); });
  await summary.getByRole("button", { name: text("form.create"), exact: true }).dblclick();
  await expect(modal).toHaveCount(0);
  await page.waitForTimeout(1_000);
  expect(posts.filter((status) => status === 201), "one booking created").toHaveLength(1);
  const rows = await sql("SELECT id, total, status, source FROM appointments WHERE customer_id = $1", [customer.id]);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ total: 4000, status: "CONFIRMED", source: "COUNTER" });

  // A1: the customer's thread now holds the booking card (one), readable from the console.
  await page.goto("/admin/messages");
  await page.getByRole("button", { name: new RegExp(customer.displayName) }).first().click();
  await expect(page.getByRole("heading", { name: customer.displayName })).toBeVisible();
  // One card, carrying the booking code, the quoted total and the service.
  const code = `YN-${rows[0].id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  await expect(page.locator("#main-content").getByText(code, { exact: true })).toHaveCount(1);
  await expect(page.locator("#main-content").getByText(service.name, { exact: true })).toBeVisible();
  await expect(page.locator("#main-content").getByText(/4\.000/).first()).toBeVisible();
  await page.screenshot({ path: "e2e/artifacts/screenshots/counter-booking-card-in-messages.png" });
});
