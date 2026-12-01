import type { Metadata } from "next";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

import { DesignDetailView } from "./design-detail-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/designs/[designId]">): Promise<Metadata> {
  const { locale, designId } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.designs.detailMeta");
  return siteMetadata({
    locale,
    path: `/designs/${encodeURIComponent(designId)}`,
    title: t("title"),
    description: t("description"),
  });
}

export default async function DesignDetailRoute(props: PageProps<"/[locale]/designs/[designId]">) {
  const { designId } = await props.params;
  return <DesignDetailView designId={designId} />;
}
