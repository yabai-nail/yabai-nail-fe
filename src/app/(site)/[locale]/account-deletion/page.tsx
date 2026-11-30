import type { Metadata } from "next";
import { SiteWrap } from "@/components/site";
import { siteMetadata } from "@/i18n/site/metadata";
import { isSiteLocale, SITE_DEFAULT_LOCALE } from "@/i18n/site/routing";
import { getSiteTranslator } from "@/i18n/site/translator";
import { AccountDeletionDocumentVi } from "./account-deletion-document-vi";

export async function generateMetadata({ params }: PageProps<"/[locale]/account-deletion">): Promise<Metadata> {
  const { locale: param } = await params;
  const locale = isSiteLocale(param) ? param : SITE_DEFAULT_LOCALE;
  const t = await getSiteTranslator(locale, "site.legal.accountDeletion");
  // The body is the Vietnamese text in both locales: canonical /vi/account-deletion, no hreflang pair.
  return siteMetadata({
    locale,
    path: "/account-deletion",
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
export default async function AccountDeletionRoute({ params }: PageProps<"/[locale]/account-deletion">) {
  const { locale } = await params;
  if (locale === "vi") {
    return (
      <main id="main" className="flex-1">
        <AccountDeletionDocumentVi />
      </main>
    );
  }
  const t = await getSiteTranslator(isSiteLocale(locale) ? locale : SITE_DEFAULT_LOCALE, "site.legal.accountDeletion");
  return (
    <main id="main" className="flex-1">
      <SiteWrap className="pt-6">
        <p role="note" className="site-panel measure t-body">
          {t("notice")}
        </p>
      </SiteWrap>
      <div lang="vi">
        <AccountDeletionDocumentVi />
      </div>
    </main>
  );
}
