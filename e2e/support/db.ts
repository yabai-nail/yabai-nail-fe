import { Pool } from "pg";

import { DATABASE_URL } from "./env";

let pool: Pool | null = null;

/**
 * The local Postgres the local API runs on. SQL only seeds prerequisites the
 * API has no door for (a technician's shift rows, a past visit, an expired
 * hold) and reads the rows a UI action left, as the platform audit suites do.
 */
export async function sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  pool ??= new Pool({ connectionString: DATABASE_URL, max: 2 });
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T> {
  const rows = await sql<T>(text, params);
  if (rows.length !== 1) throw new Error(`Expected one row, got ${rows.length}: ${text}`);
  return rows[0];
}

export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = null;
}
