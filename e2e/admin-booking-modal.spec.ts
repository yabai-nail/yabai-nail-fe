import { branchCustomer, openConsole } from "./support/admin";
import { adminText, expect, test } from "./support/fixtures";
import { addDays, localDate, one, ownerBrowserLogin, seedBranch, seedService, seedShift, seedTechnician, sql, type Technician } from "./support/world";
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
  await mkdir("docs/screenshots", { recursive: true });
  await modal.locator(".modal__body").evaluate((element) => { element.scrollTop = 0; });
  await page.screenshot({ animations: "disabled", path: "docs/screenshots/admin-booking-modal-services.png" });
  await staffSearch.scrollIntoViewIfNeeded();
  await page.screenshot({ animations: "disabled", path: "docs/screenshots/admin-booking-modal-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await calendar.scrollIntoViewIfNeeded();
  expect(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ animations: "disabled", path: "docs/screenshots/admin-booking-modal-mobile.png" });
  await staffSearch.scrollIntoViewIfNeeded();
  await expect(modal.getByRole("radio", { name: "Aiko", exact: true }).locator("..").getByText("Aiko", { exact: true })).toBeVisible();
  await page.screenshot({ animations: "disabled", path: "docs/screenshots/admin-booking-modal-mobile-staff.png" });
  await summary.scrollIntoViewIfNeeded();
  await expect(summary.getByRole("button", { name: text("form.create"), exact: true })).toBeVisible();
  await page.screenshot({ animations: "disabled", path: "docs/screenshots/admin-booking-modal-mobile-summary.png" });
  const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith(`/branches/${branch.id}/appointments`));
  await summary.getByRole("button", { name: text("form.create"), exact: true }).click();
  expect((await saved).status()).toBe(201);
  await expect(modal).toHaveCount(0);
  const row = await one("SELECT staff_id, service_ids, source, status FROM appointments WHERE customer_id = $1", [customer.id]);
  expect(row).toMatchObject({ service_ids: [services[0].id], source: "COUNTER", status: "CONFIRMED" });
  expect(staff.slice(0, 10).map((member) => member.id)).toContain(row.staff_id);
});
