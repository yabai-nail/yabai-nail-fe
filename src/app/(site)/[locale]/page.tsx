import type { Metadata } from "next";

import { HomePage } from "@/components/pages/client/HomePage";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";

/** vi keeps the root title; ja names the place (plan section 2.5). */
export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.home.meta");
  return siteMetadata({ locale, path: "/", title: t("title"), description: t("description") });
}

const HomeRoute = () => <HomePage />;

export default HomeRoute;
