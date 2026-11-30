import type { Metadata } from "next";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

import { BranchesView } from "./branches-view";

export async function generateMetadata({ params }: PageProps<"/[locale]/branches">): Promise<Metadata> {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.branches.meta");
  return siteMetadata({ locale, path: "/branches", title: t("title"), description: t("description") });
}

export default function BranchesRoute() {
  return <BranchesView />;
}
