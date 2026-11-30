"use client";

import { useLocale } from "next-intl";
import { isSiteLocale, SITE_DEFAULT_LOCALE, type SiteLocale } from "./routing";

/** The page locale from the provider the site root layout mounts, typed as a site locale. */
export function useSiteLocale(): SiteLocale {
  const locale = useLocale();
  return isSiteLocale(locale) ? locale : SITE_DEFAULT_LOCALE;
}
