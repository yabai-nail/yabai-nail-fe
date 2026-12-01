import type { Metadata } from "next";
import { SITE_LOCALES, type SiteLocale } from "./routing";

const SITE_NAME = "YABAI Nail Studio";
const OG_LOCALE: Record<SiteLocale, string> = { ja: "ja_JP", vi: "vi_VN" };

/** "/ja/services" for ("ja", "/services"); "/ja" for the home path "/". */
export function localizedPath(locale: SiteLocale, path: string): string {
  const clean = path === "/" || path === "" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `/${locale}${clean}`;
}

/**
 * A site page's metadata (plan section 2.5). `path` is the page path without
 * the locale and without a query ("/services", "/" for home). `title` is
 * absolute and comes from the page's catalogue, as does `description`.
 *
 * `canonicalLocale` is for a page whose body is another locale's text (the
 * legal pages under owner option A: /ja/privacy shows the Vietnamese policy).
 * Its canonical then points at that locale's page, and neither locale's page
 * declares an hreflang pair (pass canonicalLocale on both).
 *
 * URLs are relative; the site root layout sets metadataBase.
 */
export function siteMetadata({
  locale,
  path,
  title,
  description,
  canonicalLocale,
}: {
  locale: SiteLocale;
  path: string;
  title: string;
  description?: string;
  canonicalLocale?: SiteLocale;
}): Metadata {
  const url = localizedPath(locale, path);
  const canonical = localizedPath(canonicalLocale ?? locale, path);
  // A page whose body is one locale's text in both locales has no language pair, on either side.
  const languages = canonicalLocale
    ? undefined
    : {
        ...Object.fromEntries(SITE_LOCALES.map((each) => [each, localizedPath(each, path)])),
        // The unprefixed URL negotiates the language (a 307), which is what x-default is for.
        "x-default": path === "" ? "/" : path,
      };

  return {
    title: { absolute: title },
    description,
    alternates: languages ? { canonical, languages } : { canonical },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: OG_LOCALE[locale],
      alternateLocale: SITE_LOCALES.filter((each) => each !== locale).map((each) => OG_LOCALE[each]),
      title,
      description,
      url,
    },
    twitter: { card: "summary", title, description },
  };
}
