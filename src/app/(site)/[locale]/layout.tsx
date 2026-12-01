import type { Metadata } from "next";
import { Noto_Serif_JP } from "next/font/google";
import { notFound } from "next/navigation";
import { preconnect } from "react-dom";
import { ShellFooter } from "@/components/layouts/ShellFooter";
import { ActionBar, ShellNav } from "@/components/layouts/ShellNav";
import { getSiteMessages } from "@/i18n/site/messages";
import { isSiteLocale, SITE_LOCALES } from "@/i18n/site/routing";
import { siteOrigin } from "@/i18n/site/site-url";
import { getSiteTranslator } from "@/i18n/site/translator";
import { CustomerAuthProvider } from "@/service";
import { inter, playfairDisplay } from "../../fonts";
import { AppProviders } from "../../providers";
import "../../globals.css";
import "./site.css";

// The Japanese display voice (critique item 2): Noto Serif JP 500 and 600 for
// Japanese headings, kickers and the tategaki. No subsets and no preload: the
// Google CSS slices the font by unicode-range, so a page fetches only the
// glyph slices it uses. Scoped to the site through --site-font-jp-serif.
const jpSerif = Noto_Serif_JP({
  weight: ["500", "600"],
  display: "swap",
  preload: false,
  variable: "--site-font-jp-serif",
});

const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1").origin;
  } catch {
    return null;
  }
})();

/** The defaults every site page inherits; pages set their own through siteMetadata(). */
export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isSiteLocale(locale)) return {};
  const t = await getSiteTranslator(locale, "site.common.meta");
  return {
    metadataBase: siteOrigin(),
    title: t("title"),
    description: t("description"),
    applicationName: t("siteName"),
  };
}

/**
 * Every site page is prerendered once per locale, and the locale segment
 * takes no other value: /admin/nope is then an unmatched URL (the global
 * 404) instead of a site page with the locale "admin".
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return SITE_LOCALES.map((locale) => ({ locale }));
}

/**
 * The customer site's own root layout (site-i18n plan section 2.4, plan A):
 * <html lang> is the page's locale, so screen readers, the browser's
 * translate prompt and the kanji glyph choice all see the right language.
 * Admin keeps its own root layout in (admin)/layout.tsx.
 */
export default async function SiteRootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  // A safety net: the proxy already sends /xx/foo to /ja/xx/foo.
  if (!isSiteLocale(locale)) notFound();

  // Every photo and the first data request come from the API origin (design.md A-12).
  if (apiOrigin) preconnect(apiOrigin, { crossOrigin: "anonymous" });

  // Customer sessions are scoped to the public site only. Mounting the
  // provider here rather than in the root providers keeps the admin console
  // from booting a customer refresh it will never use.
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${inter.variable} ${playfairDisplay.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppProviders locale={locale} messages={getSiteMessages(locale)}>
          <CustomerAuthProvider>
            <div className={`site-shell ${jpSerif.variable} flex min-h-screen flex-col`}>
              <ShellNav />
              {children}
              <ShellFooter />
              <ActionBar />
            </div>
          </CustomerAuthProvider>
        </AppProviders>
      </body>
    </html>
  );
}
