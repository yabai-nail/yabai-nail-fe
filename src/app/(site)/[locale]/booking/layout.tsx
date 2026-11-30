import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isSiteLocale, SITE_DEFAULT_LOCALE } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

export async function generateMetadata({ params }: LayoutProps<"/[locale]/booking">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getSiteTranslator(isSiteLocale(locale) ? locale : SITE_DEFAULT_LOCALE, "site.booking.metadata");
  return { title: { absolute: t("title") } };
}

export default function BookingLayout({ children }: { children: ReactNode }) {
  return children;
}
