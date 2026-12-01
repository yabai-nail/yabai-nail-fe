import type { Metadata } from "next";
import { SiteWrap } from "@/components/site";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale, SITE_DEFAULT_LOCALE } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";
import { PrivacyDocumentVi } from "./privacy-document-vi";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale: param } = await params;
  const locale = isSiteLocale(param) ? param : SITE_DEFAULT_LOCALE;
  const t = await getSiteTranslator(locale, "site.legal.privacy");
  // The body is the Vietnamese text in both locales: canonical /vi/privacy, no hreflang pair.
  return siteMetadata({
    locale,
    path: "/privacy",
    title: t("metadataTitle"),
    description: t("description"),
    canonicalLocale: "vi",
  });
}

/**
 * The binding text is Vietnamese in both locales (owner decision, option A).
 * vi renders exactly the old DOM; ja adds the Japanese notice above the
 * document, which is marked lang="vi".
 */
export default async function PrivacyRoute({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  if (locale === "vi") {
    return (
      <main id="main" className="flex-1">
        <PrivacyDocumentVi />
      </main>
    );
  }
  const t = await getSiteTranslator(isSiteLocale(locale) ? locale : SITE_DEFAULT_LOCALE, "site.legal.privacy");
  return (
    <main id="main" className="flex-1">
      <SiteWrap className="pt-6">
        <p role="note" className="site-panel measure t-body">
          {t("notice")}
        </p>
      </SiteWrap>
      <div lang="vi">
        <PrivacyDocumentVi />
      </div>
    </main>
  );
}
