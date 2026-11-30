import { defineRouting } from "next-intl/routing";

/**
 * Locale routing for the customer site only (site-i18n plan section 2.2).
 * Admin keeps its own cookie mechanism in src/i18n/{config,locale,messages}.ts
 * and never passes through this config: the proxy matcher skips /admin.
 */
export const SITE_LOCALES = ["ja", "vi"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];
export const SITE_DEFAULT_LOCALE: SiteLocale = "ja";

/**
 * The site's own locale cookie. next-intl defaults to the cookie the admin
 * console reads for its language, so the default would flip a staff member's
 * console every time they open a /ja page. Never use that default here.
 */
export const SITE_COOKIE_NAME = "SITE_LOCALE";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export const siteRouting = defineRouting({
  locales: SITE_LOCALES,
  defaultLocale: SITE_DEFAULT_LOCALE,
  localePrefix: "always",
  localeCookie: { name: SITE_COOKIE_NAME, maxAge: ONE_YEAR_IN_SECONDS, sameSite: "lax" },
  localeDetection: true,
  // hreflang comes from the page metadata (plan section 2.5): one source.
  alternateLinks: false,
});

export const isSiteLocale = (value: unknown): value is SiteLocale =>
  typeof value === "string" && (SITE_LOCALES as ReadonlyArray<string>).includes(value);
