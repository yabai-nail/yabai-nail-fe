import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import type { SiteLocale } from "@/i18n/site/routing";

const SITE_MESSAGES: Record<SiteLocale, Record<string, unknown>> = { ja: {}, vi: {} };

/**
 * Render a site component the way the site root layout does: inside the
 * NextIntlClientProvider for one locale, so locale-aware links and
 * translations resolve. Every site render test uses it (plan section 3.3).
 */
export function renderSite(ui: ReactNode, { locale = "vi" }: { locale?: SiteLocale } = {}): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone={DEFAULT_TIME_ZONE} messages={SITE_MESSAGES[locale]}>
      {ui}
    </NextIntlClientProvider>,
  );
}
