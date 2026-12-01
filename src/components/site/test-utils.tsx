import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { getSiteMessages } from "@/i18n/site/messages";
import type { SiteLocale } from "@/i18n/site/routing";

/**
 * Render a site component the way the site root layout does: inside the
 * NextIntlClientProvider for one locale with the real site catalogue, so
 * locale-aware links and translations resolve. Every site render test uses
 * it (plan section 3.3).
 */
export function renderSite(ui: ReactNode, { locale = "vi" }: { locale?: SiteLocale } = {}): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone={DEFAULT_TIME_ZONE} messages={getSiteMessages(locale)}>
      {ui}
    </NextIntlClientProvider>,
  );
}
