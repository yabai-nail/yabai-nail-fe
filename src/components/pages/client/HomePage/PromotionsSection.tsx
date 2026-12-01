import { useTranslations } from "next-intl";

import { DataText, SectionHead, SiteSection } from "@/components/site";
import { formatDate } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import type { PromotionsModel } from "./home-model";
import { KickedTitle } from "./Kicker";

/** Real promotions only; nothing at all while there are none (today). */
export const PromotionsSection = ({ promotions }: { promotions: PromotionsModel }) => {
  const t = useTranslations("site.home.promotions");
  const locale = useSiteLocale();
  if (!promotions.show) return null;
  return (
    <SiteSection id="promotions" labelledBy="promotions-title" h={1}>
      <SectionHead
        id="promotions-title"
        title={<KickedTitle kicker={t("kicker")} title={t("title")} />}
        action={{ href: "/booking/services", label: t("action") }}
      />
      <ul className="site-grid gap-y-6">
        {promotions.promotions.map((promotion) => (
          <li key={promotion.id} className="site-rule-top col-span-12 pt-6 sm:col-span-6 lg:col-span-4">
            <DataText text={promotion.title} as="h3" className="t-name" />
            {promotion.validTo ? (
              <p className="t-small mt-2 text-muted">{t("until", { date: formatDate(promotion.validTo, locale) })}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </SiteSection>
  );
};
