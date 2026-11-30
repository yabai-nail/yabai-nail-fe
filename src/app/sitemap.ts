import type { MetadataRoute } from "next";
import { localizedPath } from "@/i18n/site/metadata";
import { SITE_LOCALES } from "@/i18n/site/routing";
import { siteOrigin } from "@/i18n/site/site-url";

/** The static site pages, without the locale. Design details are client-fetched and left out. */
export const SITEMAP_PATHS = ["/", "/services", "/designs", "/branches", "/booking/services"] as const;

/**
 * The legal pages show the binding Vietnamese text in both locales (owner
 * decision, option A): /ja/privacy is canonicalised to /vi/privacy, so only
 * the vi page is listed, without a language pair.
 */
export const SITEMAP_LEGAL_PATHS = ["/privacy", "/account-deletion"] as const;

/** sitemap.xml (site-i18n plan section 2.5): both locales with hreflang alternates. Never /admin. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  const absolute = (path: string) => new URL(path, origin).href;
  const pages = SITEMAP_PATHS.flatMap((path) =>
    SITE_LOCALES.map((locale) => ({
      url: absolute(localizedPath(locale, path)),
      alternates: {
        languages: Object.fromEntries(SITE_LOCALES.map((each) => [each, absolute(localizedPath(each, path))])),
      },
    })),
  );
  const legal = SITEMAP_LEGAL_PATHS.map((path) => ({ url: absolute(localizedPath("vi", path)) }));
  return [...pages, ...legal];
}
