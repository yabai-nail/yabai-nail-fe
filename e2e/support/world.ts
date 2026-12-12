import { randomUUID } from "node:crypto";

import { adminLogin, freshPhone, ok, type AdminLogin } from "./api";
import { one, sql } from "./db";

/** A short tag that marks every row one run created, so its rows can be told apart. */
export const RUN = randomUUID().slice(0, 6);

// ---------- salon-local time ----------

/** `YYYY-MM-DD` of `instant` on the wall clock of `timeZone`. */
export function localDate(timeZone: string, instant: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** `HH:mm` of `instant` on the wall clock of `timeZone`. */
export function localTime(timeZone: string, instant: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(instant),
  );
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The instant a salon wall-clock time stands for. */
export function localInstant(timeZone: string, date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  return new Date(guess - zoneOffsetMinutes(timeZone, new Date(guess)) * 60_000);
}

/** The zone's UTC offset in minutes at `at` (Asia/Ho_Chi_Minh → 420). */
export function zoneOffsetMinutes(timeZone: string, at: Date): number {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!match) return 0;
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

// ---------- seed (SQL for prerequisites, as the platform audit suites do) ----------

export interface Branch {
  readonly id: string;
  readonly name: string;
  readonly timezone: string;
}

export async function seedBranch(label: string, timezone = "Asia/Ho_Chi_Minh"): Promise<Branch> {
  const name = `E2E ${label} ${RUN}-${randomUUID().slice(0, 4)}`;
  const row = await one<{ id: string }>(
    `INSERT INTO branches (name, address, timezone, active, phone) VALUES ($1, $2, $3, true, '0312345678') RETURNING id`,
    [name, `${label} street`, timezone],
  );
  return { id: row.id, name, timezone };
}

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly nameJa: string;
  readonly price: number;
  readonly durationMinutes: number;
}

/** A base service of its own, so a test can move its price without touching anyone else's. */
export async function seedService(label: string, price: number, durationMinutes = 60): Promise<Service> {
  const category = await one<{ id: string }>(
    `SELECT id FROM domain_records WHERE kind = 'SERVICE_CATEGORY' AND external_key = '00000000-0000-4000-8000-000000000001'`,
  );
  const name = `E2E ${label} ${RUN}`;
  const nameJa = `E2E ${label}JA ${RUN}`;
  const row = await one<{ id: string }>(
    `INSERT INTO services (name, "nameJa", duration_minutes, price, description, active, category_id, service_type)
     VALUES ($1, $2, $3, $4, 'e2e', true, $5, 'BASE') RETURNING id`,
    [name, nameJa, durationMinutes, price, category.id],
  );
  return { id: row.id, name, nameJa, price, durationMinutes };
}

export async function seededService(name = "Son gel Nhat Ban"): Promise<Service> {
  const row = await one<any>(`SELECT id, name, "nameJa", price, duration_minutes FROM services WHERE name = $1`, [name]);
  return { id: row.id, name: row.name, nameJa: row.nameJa, price: row.price, durationMinutes: row.duration_minutes };
}

export interface Technician {
  readonly id: string;
  readonly displayName: string;
  readonly branchId: string;
}

export async function seedTechnician(
  branch: Branch,
  label: string,
  serviceIds: ReadonlyArray<string>,
  accountId: string | null = null,
): Promise<Technician> {
  const displayName = `${label} ${RUN}`;
  const row = await one<{ id: string }>(
    `INSERT INTO staff (account_id, branch_id, display_name, service_ids, active) VALUES ($1, $2, $3, $4::uuid[], true) RETURNING id`,
    [accountId, branch.id, displayName, serviceIds],
  );
  return { id: row.id, displayName, branchId: branch.id };
}

/** An APPROVED work shift; the API has a door for this, but a direct row keeps seeding fast. */
export async function seedShift(tech: Technician, date: string, start = "09:00", end = "20:00"): Promise<string> {
  const row = await one<{ id: string }>(
    `INSERT INTO staff_shifts (staff_id, branch_id, local_date, start_local_time, end_local_time, type, approval_status, reason)
     VALUES ($1, $2, $3, $4, $5, 'WORK', 'APPROVED', 'e2e') RETURNING id`,
    [tech.id, tech.branchId, date, start, end],
  );
  return row.id;
}

// ---------- accounts ----------

export const OWNER_PHONE = "0900000003";

let owner: AdminLogin | null = null;
/**
 * The seeded owner (0900000003), signed in once per worker for API calls. Never
 * hand this session to a browser: the app refreshes it at boot, which retires
 * the access token held here (SESSION_EXPIRED). Use ownerBrowserLogin().
 */
export async function ownerLogin(): Promise<AdminLogin> {
  owner ??= await adminLogin(OWNER_PHONE);
  return owner;
}

/** A separate owner session for a browser page. */
export async function ownerBrowserLogin(): Promise<AdminLogin> {
  return adminLogin(OWNER_PHONE);
}

/** A temporary password the account rules accept (8+ chars, upper, lower, digit). */
export const TEMP_PASSWORD = "E2eTemp1234";

/**
 * A console account created through the API as the owner, as the Accounts
 * screen does. A STAFF account gets its technician profile provisioned by the
 * API (or links `staffId`, contract C13).
 */
export async function seedAdminAccount(
  role: "MANAGER" | "STAFF" | "OWNER",
  branch: Branch | null,
  label: string,
  extra: Record<string, unknown> = {},
): Promise<{ id: string; phone: string; displayName: string; login: () => Promise<AdminLogin> }> {
  const { token } = await ownerLogin();
  const phone = freshPhone("070");
  const displayName = `${label} ${RUN}`;
  const account = await ok("POST", "/admin/accounts", {
    token,
    body: { phone, displayName, role, branchIds: branch ? [branch.id] : [], temporaryPassword: TEMP_PASSWORD, ...extra },
  });
  return { id: account.id, phone, displayName, login: () => adminLogin(phone) };
}

/** The technician profile linked to a console account. */
export async function staffOfAccount(accountId: string): Promise<Technician> {
  const row = await one<any>(`SELECT id, display_name, branch_id FROM staff WHERE account_id = $1`, [accountId]);
  return { id: row.id, displayName: row.display_name, branchId: row.branch_id };
}

export async function appointmentRow(id: string): Promise<any> {
  return one(`SELECT * FROM appointments WHERE id = $1`, [id]);
}

export { sql, one };
