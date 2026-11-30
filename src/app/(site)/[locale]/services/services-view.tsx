"use client";

import { useSearchParams } from "next/navigation";
import {
  BranchSwitcher, DataText, EmptyState, ErrorState, LoadingText, PageHead,
  SectionHead, SITE_RICH_TAGS, SiteSection, SiteWrap, Skeleton,
} from "@/components/site";
import { useTranslations } from "next-intl";
import { useHomeFeed, usePromotions, useServiceMenu, useSiteBranches } from "@/components/site/data";
import { formatShortDate } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { ServiceMenuRow } from "./ServiceMenuRow";

export const meta = { world: "connected", domain: "services" } as const;

function MenuSkeleton() {
  return (
    <div aria-busy="true" className="space-y-12">
      <span role="status" className="sr-only"><LoadingText /></span>
      {[0, 1].map((group) => (
        <div key={group}>
          <Skeleton shape="line" className="mb-8 max-w-64" />
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="site-rule-bottom grid grid-cols-[96px_minmax(0,1fr)] gap-6 py-6 sm:grid-cols-12">
              <Skeleton shape="photo" ratio="1/1" className="sm:col-span-2" />
              <Skeleton shape="lines" lines={3} className="sm:col-span-10" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ServicesLoading() {
  const t = useTranslations("site.services");
  return (
    <main id="main">
      <PageHead title={t.rich("page.title", SITE_RICH_TAGS)} lead={<Skeleton shape="line" />}>
        <Skeleton shape="block" className="h-12 max-w-64" />
      </PageHead>
      <SiteWrap><MenuSkeleton /></SiteWrap>
    </main>
  );
}

export function ServicesView() {
  const searchParams = useSearchParams();
  const t = useTranslations("site.services");
  const common = useTranslations("site.common");
  const locale = useSiteLocale();
  const branches = useSiteBranches();
  const requestedId = searchParams.get("branchId");
  const branch = branches.branches.find((item) => item.id === requestedId) ?? branches.branches[0];
  const menu = useServiceMenu(branch?.id ?? null);
  const feed = useHomeFeed();
  const promotions = usePromotions();
  const notice = !feed.isLoading && !feed.error ? feed.notices[0] : undefined;
  const promotion = !promotions.isLoading && !promotions.error ? promotions.promotions[0] : undefined;
  const promotionDate = promotion?.validTo ? formatShortDate(promotion.validTo, locale) : "";

  return (
    <main id="main">
      <PageHead title={t.rich("page.title", SITE_RICH_TAGS)}
        lead={branches.isLoading ? <Skeleton shape="line" /> : branch ? (
          t.rich("page.lead", { ...SITE_RICH_TAGS, branch: branch.name })
        ) : undefined}
        notice={notice ? <DataText text={notice.title} /> : promotion ? (
          promotionDate
            ? t.rich("page.promotionUntil", { ...SITE_RICH_TAGS, title: promotion.title, date: promotionDate })
            : t.rich("page.promotion", { ...SITE_RICH_TAGS, title: promotion.title })
        ) : undefined}
      >
        {branches.isLoading ? <Skeleton shape="block" className="h-12 max-w-64" /> : (
          <BranchSwitcher branches={branches.branches} currentId={branch?.id ?? null}
            hrefFor={(branchId) => ({ pathname: "/services", query: { branchId } })} label={t("page.branchLabel")} />
        )}
      </PageHead>
      <SiteWrap>
        {branches.isLoading ? <MenuSkeleton /> : branches.error ? (
          <ErrorState title={t("states.branchesError")} onRetry={branches.retry} />
        ) : !branch ? (
          <EmptyState title={t("page.noBranches")} />
        ) : menu.isLoading ? <MenuSkeleton /> : menu.error ? (
          <ErrorState title={t("states.menuError")} onRetry={menu.retry} />
        ) : menu.groups.length === 0 ? (
          <EmptyState title={t("states.emptyMenu")}
            action={{ href: "/branches", label: t("states.otherBranch") }} />
        ) : (
          <div className="space-y-12">
            {menu.groups.map((group, groupIndex) => (
              <section key={group.id} aria-labelledby={`service-group-${group.id}`}>
                <h2 id={`service-group-${group.id}`} className="t-h2 mb-8 font-sans font-medium not-italic tracking-normal">
                  <DataText text={group.name ?? common("otherGroup")} />
                </h2>
                <ul>
                  {group.services.map((service, index) => (
                    // The first photo on the page is the LCP image: load it eagerly (review R2-1).
                    <ServiceMenuRow key={service.id} service={service} eager={groupIndex === 0 && index === 0} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </SiteWrap>
      {branch && !branches.error ? (
        <SiteSection labelledBy="service-tips">
          <SectionHead id="service-tips" title={t.rich("page.tipsTitle", SITE_RICH_TAGS)} />
          <div className="site-grid">
            {[
              [t("tips.arrive"), t("tips.photo"), t("tips.water")],
              [t("tips.oil"), t("tips.gloves")],
            ].map((column, index) => (
              <ul key={index} className="col-span-12 lg:col-span-6">
                {column.map((tip) => <li key={tip} className="t-body site-rule-bottom py-6">{tip}</li>)}
              </ul>
            ))}
          </div>
        </SiteSection>
      ) : null}
    </main>
  );
}
