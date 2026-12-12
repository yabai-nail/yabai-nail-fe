import { randomUUID } from "node:crypto";

import { ADMIN_PASSWORD, API_URL, DEV_OTP } from "./env";

/** One API answer, unwrapped from the `{ data }` / `{ error }` envelope. */
export interface ApiResult<T = any> {
  readonly status: number;
  readonly data: T;
  readonly error: { code: string; message?: string; details?: any; affectedAppointmentIds?: string[] } | null;
}

export interface CallOptions {
  readonly token?: string;
  readonly body?: unknown;
  readonly query?: Record<string, string | number | undefined>;
  readonly ifMatch?: string | number;
  readonly key?: string;
}

/** Calls the local API directly, for seeding and for reading the state a UI action left. */
export async function call<T = any>(method: string, path: string, options: CallOptions = {}): Promise<ApiResult<T>> {
  const url = new URL(`${API_URL}${path}`);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }
  const headers: Record<string, string> = { accept: "application/json" };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (method !== "GET") headers["idempotency-key"] = options.key ?? randomUUID();
  if (options.ifMatch !== undefined) headers["if-match"] = String(options.ifMatch);
  const response = await fetch(url, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  return { status: response.status, data: json.data as T, error: json.error ?? null };
}

/** Like `call`, but throws unless the status is the expected one. */
export async function ok<T = any>(method: string, path: string, options: CallOptions = {}, status?: number): Promise<T> {
  const result = await call<T>(method, path, options);
  const expected = status ?? (method === "POST" ? [200, 201, 202] : [200]);
  const allowed = Array.isArray(expected) ? expected : [expected];
  if (!allowed.includes(result.status)) {
    throw new Error(`${method} ${path} → ${result.status} ${JSON.stringify(result.error ?? result.data)}`);
  }
  return result.data;
}

export interface AdminLogin {
  readonly token: string;
  readonly sessionId: string;
  readonly refreshToken: string;
  readonly user: { id: string; role: string; displayName: string; phone: string | null; branchIds: string[] };
}

/** Signs in to the console with the local development password. */
export async function adminLogin(phone: string): Promise<AdminLogin> {
  const data = await ok("POST", "/admin/auth/sessions", { body: { phone, password: ADMIN_PASSWORD } });
  return { token: data.accessToken, sessionId: data.sessionId, refreshToken: data.refreshToken, user: data.user };
}

export interface CustomerLogin {
  readonly token: string;
  readonly sessionId: string;
  readonly refreshToken: string;
  readonly userId: string;
  readonly phone: string;
}

/**
 * Signs a customer in through the real phone-challenge door. The local API
 * reveals the fixed development OTP; no SMS provider is configured.
 */
export async function customerLogin(phone: string): Promise<CustomerLogin> {
  const challenge = await ok("POST", "/auth/phone/challenges", { body: { phone } });
  if (challenge.developmentOtp !== DEV_OTP) throw new Error("The API did not reveal the development OTP: is it running in production mode?");
  const session = await ok("POST", `/auth/phone/challenges/${challenge.challengeId}/verify`, { body: { otp: DEV_OTP } });
  const user = session.user ?? session.account ?? {};
  return {
    token: session.accessToken,
    sessionId: session.sessionId,
    refreshToken: session.refreshToken,
    userId: user.id,
    phone,
  };
}

let phoneCounter = 0;
/**
 * A phone number no earlier run used: 080 + 8 digits from the clock and a
 * counter. The OTP door allows 5 challenges per phone per hour, so every login
 * gets a fresh number.
 */
export function freshPhone(prefix = "080"): string {
  phoneCounter = (phoneCounter + 1) % 100;
  const tail = `${Date.now() % 1_000_000}`.padStart(6, "0") + `${phoneCounter}`.padStart(2, "0");
  return `${prefix}${tail}`;
}
