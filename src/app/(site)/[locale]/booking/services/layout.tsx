import type { Metadata } from "next";
import type { ReactNode } from "react";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale, SITE_DEFAULT_LOCALE } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

/**
 * Booking step 1 is a client page, so its metadata lives here: the booking
 * title, the site's default description (as before), and the canonical and
 * hreflang pair for /booking/services, which the sitemap lists.
 */
export async function generateMetadata({ params }: LayoutProps<"/[locale]/booking/services">): Promise<Metadata> {
  const { locale: param } = await params;
  const locale = isSiteLocale(param) ? param : SITE_DEFAULT_LOCALE;
  const t = await getSiteTranslator(locale, "site.booking.metadata");
  const common = await getSiteTranslator(locale, "site.common.meta");
  return siteMetadata({ locale, path: "/booking/services", title: t("title"), description: common("description") });
}

export default function BookingServicesLayout({ children }: { children: ReactNode }) {
  return children;
}
