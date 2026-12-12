import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Where the local stack lives. Everything here must point at this machine: the
 * suite seeds rows, signs in with the development password and reads the fixed
 * development OTP, none of which may ever reach a shared or production API.
 */
export const WEB_URL = process.env.E2E_WEB_URL ?? "http://localhost:3101";
export const API_URL = process.env.E2E_API_URL ?? "http://localhost:4101/api/v1";
export const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://yabai:yabai@localhost:5439/yabai_nail";
/** ADMIN_DEMO_PASSWORD of the local API (the api-integration CI value). */
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "123456";
/** The fixed code a non-production API returns as `developmentOtp`. */
export const DEV_OTP = "123456";

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;

/** The API URL the web build was baked with (.env.local NEXT_PUBLIC_API_URL). */
export function webBuildApiUrl(): string | null {
  try {
    const text = readFileSync(join(__dirname, "..", "..", ".env.local"), "utf8");
    const match = /^NEXT_PUBLIC_API_URL=(.*)$/m.exec(text);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

/**
 * Fails fast unless every target is local. Called from the config and from the
 * shared fixture, so a run can never start against a remote API or database.
 */
export function assertLocalTargets(): void {
  const problems: string[] = [];
  if (!API_URL.startsWith("http://localhost")) problems.push(`E2E API URL is not local: ${API_URL}`);
  if (!LOCAL.test(WEB_URL)) problems.push(`E2E web URL is not local: ${WEB_URL}`);
  const baked = webBuildApiUrl();
  if (!baked || !baked.startsWith("http://localhost")) {
    problems.push(`.env.local NEXT_PUBLIC_API_URL must start with http://localhost (found ${baked ?? "nothing"})`);
  }
  const db = new URL(DATABASE_URL);
  if (!["localhost", "127.0.0.1"].includes(db.hostname)) problems.push(`E2E database is not local: ${db.hostname}`);
  if (problems.length) throw new Error(`Refusing to run the e2e suite:\n- ${problems.join("\n- ")}`);
}
