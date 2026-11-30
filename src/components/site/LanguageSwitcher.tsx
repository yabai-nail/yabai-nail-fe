"use client";

import { GlobeAltIcon } from "@heroicons/react/24/outline";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Link, usePathname } from "@/i18n/site/navigation";
import { SITE_LOCALES, type SiteLocale } from "@/i18n/site/routing";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

/** Each language names itself, the same on every page (glossary 5.10). */
const ENDONYM: Record<SiteLocale, string> = {
  ja: "日本語", // i18n-check: allow endonym: a language names itself, identically in every catalogue
  vi: "Tiếng Việt", // i18n-check: allow endonym: a language names itself, identically in every catalogue
};

export type LanguageSwitcherVariant = "header" | "menu" | "footer";

type SwitcherProps = {
  variant: LanguageSwitcherVariant;
  /** The phone menu closes itself when a row is followed. */
  onNavigate?: () => void;
};

/**
 * The language switcher (site-i18n plan section 2.6): links, never buttons.
 *
 * - `header` (640 px and up, before the theme toggle) and `menu` (a 56 px
 *   phone-menu row): one link to the other language, named in that language
 *   with its own lang, after an sr-only common.switcher.label.
 * - `footer` (the legal row, every width): both languages, the current one
 *   with aria-current="true".
 *
 * Every link keeps the path (without the locale) and the query, so
 * /ja/services?branchId=x switches to /vi/services?branchId=x; following one
 * updates the SITE_LOCALE cookie. The query is read under <Suspense>; the
 * prerendered fallback is the same link without it.
 */
export function LanguageSwitcher(props: SwitcherProps) {
  return (
    <Suspense fallback={<SwitcherLinks {...props} search="" />}>
      <SwitcherWithQuery {...props} />
    </Suspense>
  );
}

function SwitcherWithQuery(props: SwitcherProps) {
  const searchParams = useSearchParams();
  return <SwitcherLinks {...props} search={searchParams?.toString() ?? ""} />;
}

function SwitcherLinks({ variant, onNavigate, search }: SwitcherProps & { search: string }) {
  const t = useTranslations("site.common.switcher");
  const current = useSiteLocale();
  const pathname = usePathname() || "/";
  const href = search ? `${pathname}?${search}` : pathname;
  const other = SITE_LOCALES.find((locale) => locale !== current) ?? current;
  const label = <span className="sr-only">{t("label")} </span>;

  if (variant === "footer") {
    return (
      <ul className="site-lang-list t-small">
        {SITE_LOCALES.map((locale) => (
          <li key={locale}>
            <Link
              href={href}
              locale={locale}
              hrefLang={locale}
              aria-current={locale === current ? "true" : undefined}
              className="site-navword site-lang"
            >
              {label}
              <span lang={locale} className="site-navword-text">
                {ENDONYM[locale]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  if (variant === "menu") {
    return (
      <Link href={href} locale={other} hrefLang={other} onNavigate={onNavigate} className="site-menu-row site-menu-action site-lang">
        <GlobeAltIcon aria-hidden="true" className="size-5" />
        {label}
        <span lang={other}>{ENDONYM[other]}</span>
      </Link>
    );
  }

  return (
    <Link href={href} locale={other} hrefLang={other} className="site-navword site-lang site-lang--header">
      {label}
      <span lang={other} className="site-navword-text">
        {ENDONYM[other]}
      </span>
    </Link>
  );
}
