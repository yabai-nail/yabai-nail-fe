import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

import type { AdminLogin, CustomerLogin } from "./api";
import { assertLocalTargets, WEB_URL } from "./env";

/** Static assets that may live on a CDN: aborted, but not a failure. */
const STATIC_ASSET_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)$/;
const STATIC_TYPES = new Set(["font", "stylesheet", "image"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Safety guard, on for every test: refuses to start unless every target is
 * local, then aborts any request the browser makes to a non-local host and
 * fails the test for each one that is not a static font/CDN asset. A request
 * to the production API (apiyabai.tedo.vn) always fails the test.
 */
export async function guardContext(context: BrowserContext, violations: string[]): Promise<void> {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (LOCAL_HOSTS.has(url.hostname)) return route.continue();
    const isStatic = STATIC_ASSET_HOSTS.test(url.hostname) && STATIC_TYPES.has(request.resourceType());
    if (!isStatic || url.hostname.endsWith("tedo.vn")) violations.push(`${request.method()} ${url.href}`);
    return route.abort("blockedbyclient");
  });
}

export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ context }, use) => {
      assertLocalTargets();
      const violations: string[] = [];
      await guardContext(context, violations);
      await use();
      expect(violations, "the browser called a non-local host").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Marks a test as a known failure (a FINDING or a KNOWN follow-up). It must
 * fail at its last assertion, never in its setup: run with E2E_EXPOSE=1 to
 * drop the marker and read the real failure.
 */
export function knownFailure(reason: string): void {
  test.fail(!process.env.E2E_EXPOSE, reason);
}

// ---------- sessions (real tokens from the local API, stored where the app keeps them) ----------

/**
 * Opens the console already signed in: the session the API issued is put
 * where the app keeps it (localStorage, refresh token only), once per tab, so
 * the app's own boot refresh runs for real. The console language is the
 * NEXT_LOCALE cookie, as the Settings switcher writes it.
 */
export async function openAsAdmin(
  page: Page,
  login: AdminLogin,
  options: { branchId?: string; locale?: "vi" | "ja" | "en" } = {},
): Promise<void> {
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: options.locale ?? "vi", url: WEB_URL }]);
  await page.addInitScript(
    ({ sessionId, refreshToken, branchId }) => {
      if (window.localStorage.getItem("e2e.admin.seeded") === sessionId) return;
      window.localStorage.setItem("yabai.admin.session", JSON.stringify({ sessionId, refreshToken }));
      if (branchId) window.localStorage.setItem("yabai.admin.branchId", branchId);
      window.localStorage.setItem("e2e.admin.seeded", sessionId);
    },
    { sessionId: login.sessionId, refreshToken: login.refreshToken, branchId: options.branchId ?? null },
  );
}

/** The customer twin of `openAsAdmin`. */
export async function openAsCustomer(page: Page, login: CustomerLogin): Promise<void> {
  await page.addInitScript(
    ({ sessionId, refreshToken }) => {
      if (window.localStorage.getItem("e2e.customer.seeded") === sessionId) return;
      window.localStorage.setItem("yabai.customer.session", JSON.stringify({ sessionId, refreshToken }));
      window.localStorage.setItem("e2e.customer.seeded", sessionId);
    },
    { sessionId: login.sessionId, refreshToken: login.refreshToken },
  );
}

// ---------- catalogue text (what the user must see, read from the shipped catalogues) ----------

const ROOT = join(__dirname, "..", "..");
const cache = new Map<string, any>();
function load(path: string): any {
  if (!cache.has(path)) cache.set(path, JSON.parse(readFileSync(join(ROOT, path), "utf8")));
  return cache.get(path);
}

function lookup(tree: any, key: string, where: string): string {
  const value = key.split(".").reduce((node, part) => (node == null ? node : node[part]), tree);
  if (typeof value !== "string") throw new Error(`No catalogue string ${key} in ${where}`);
  return value;
}

// The catalogues are ICU messages (plurals included); format them with next-intl's own formatter.
const intl = createRequire(require.resolve("next-intl"))("intl-messageformat");
const MessageFormat = intl.IntlMessageFormat ?? intl.default;

function fill(text: string, values: Record<string, string | number>, locale: string): string {
  if (!/[{]/.test(text)) return text;
  return String(new MessageFormat(text, locale, undefined, { ignoreTag: true }).format(values));
}

/** A console string, e.g. adminText("ja", "admin.appointmentStatus.expired"). */
export function adminText(locale: "vi" | "ja" | "en", key: string, values: Record<string, string | number> = {}): string {
  return fill(lookup(load(`messages/${locale}.json`), key, `messages/${locale}.json`), values, locale);
}

/** A customer-site string, e.g. siteText("ja", "booking", "errors.priceChanged"). */
export function siteText(
  locale: "vi" | "ja",
  file: string,
  key: string,
  values: Record<string, string | number> = {},
): string {
  return fill(lookup(load(`messages/site/${locale}/${file}.json`), key, `messages/site/${locale}/${file}.json`), values, locale);
}

/** Strips the catalogue's rich-text tags (<ph>…</ph>) to the text a user reads. */
export function plain(text: string): string {
  return text.replace(/<\/?[a-z]+>/g, "");
}
