import type { Metadata } from "next";
import { Suspense } from "react";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

import { ServicesLoading, ServicesView } from "./services-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/services">): Promise<Metadata> {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.services.meta");
  return siteMetadata({ locale, path: "/services", title: t("title"), description: t("description") });
}

export default function ServicesRoute() {
  return <Suspense fallback={<ServicesLoading />}><ServicesView /></Suspense>;
}
