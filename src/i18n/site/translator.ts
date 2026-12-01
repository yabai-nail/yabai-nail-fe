import {
  createTranslator,
  type MarkupTranslationValues,
  type RichTranslationValues,
  type TranslationValues,
} from "next-intl";
import type { ReactNode } from "react";
import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { getSiteMessages } from "./messages";
import type { SiteLocale } from "./routing";

/**
 * t(key, values), t.rich, t.markup, t.raw and t.has over string keys: the
 * shape useTranslations returns, without the global message typing.
 */
export type SiteTranslator = {
  (key: string, values?: TranslationValues): string;
  rich(key: string, values?: RichTranslationValues): ReactNode;
  markup(key: string, values?: MarkupTranslationValues): string;
  raw(key: string): unknown;
  has(key: string): boolean;
};

/**
 * A translator over the site catalogue, for code outside the client provider:
 * generateMetadata, server-only notices, pure view models and tests. Client
 * components call useTranslations("site.<area>") instead.
 *
 * The site does not augment next-intl's global message types (plan section
 * 2.2): that would re-type the admin's useTranslations calls against these
 * catalogues. Keys are therefore checked by i18n:check, not by TypeScript.
 */
export function createSiteTranslator(locale: SiteLocale, namespace: string): SiteTranslator {
  return createTranslator({
    locale,
    timeZone: DEFAULT_TIME_ZONE,
    messages: getSiteMessages(locale) as Record<string, unknown>,
    namespace: namespace as never,
  }) as unknown as SiteTranslator;
}

/**
 * Server-side translator: `const t = await getSiteTranslator(locale, "site.meta")`.
 * The namespace is a string literal starting with "site." (i18n:check reads it).
 */
export async function getSiteTranslator(locale: SiteLocale, namespace: string): Promise<SiteTranslator> {
  return createSiteTranslator(locale, namespace);
}
