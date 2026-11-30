import type { Metadata } from "next";
import { Suspense } from "react";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

import { DesignsLoading, DesignsView } from "./designs-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/designs">): Promise<Metadata> {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.designs.meta");
  return siteMetadata({ locale, path: "/designs", title: t("title"), description: t("description") });
}

export default function DesignsRoute() {
  return <Suspense fallback={<DesignsLoading />}><DesignsView /></Suspense>;
}
