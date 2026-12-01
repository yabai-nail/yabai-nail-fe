"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ButtonLink, DataText, EmptyState, ErrorState, LoadingText, PageHead, SiteWrap, Skeleton } from "@/components/site";
import { pickDistinct, useDesignGallery } from "@/components/site/data";
import { NailDesignCard } from "./NailDesignCard";

export const meta = { world: "connected", domain: "designs" } as const;

function GallerySkeleton() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only"><LoadingText /></span>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index}>
            <Skeleton shape="photo" ratio="3/4" />
            <div className="p-4"><Skeleton shape="lines" lines={2} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DesignsLoading() {
  const t = useTranslations("site.designs");
  return (
    <main id="main">
      <PageHead title={t("page.title")} lead={<Skeleton shape="line" />} />
      <SiteWrap><GallerySkeleton /></SiteWrap>
    </main>
  );
}

export function DesignsView() {
  const t = useTranslations("site.designs");
  const params = useSearchParams();
  const style = params.get("style") || undefined;
  const nailLength = params.get("nailLength") || undefined;
  const gallery = useDesignGallery({ style, nailLength });
  const designs = pickDistinct(gallery.designs, (design) => design.imageUrl, new Set(), gallery.designs.length);
  const filters = [
    { key: "style", label: t("page.filterStyle"), values: gallery.facets.styles, current: style },
    { key: "nailLength", label: t("page.filterLength"), values: gallery.facets.nailLengths, current: nailLength },
  ] as const;

  return (
    <main id="main">
      <PageHead title={t("page.title")} lead={gallery.isLoading ? <Skeleton shape="line" /> : !gallery.error && designs.length > 0 ? (
        t("page.lead", { count: designs.length })
      ) : undefined}>
        {filters.filter((filter) => filter.values.length > 0).map((filter) => {
          const query = { ...(style ? { style } : {}), ...(nailLength ? { nailLength } : {}) };
          delete query[filter.key];
          return (
            <div key={filter.key} role="group" aria-label={filter.label} className="mt-4 flex flex-wrap gap-3">
              <ButtonLink href={{ pathname: "/designs", query }} variant="secondary"
                ariaCurrent={!filter.current ? "true" : undefined}>{t("page.all")}</ButtonLink>
              {filter.values.map((value) => (
                <ButtonLink key={value} href={{ pathname: "/designs", query: { ...query, [filter.key]: value } }}
                  variant="secondary" ariaCurrent={filter.current === value ? "true" : undefined}>
                  <DataText text={value} />
                </ButtonLink>
              ))}
            </div>
          );
        })}
      </PageHead>
      <SiteWrap className="pb-12 sm:pb-16">
        {gallery.isLoading ? <GallerySkeleton /> : gallery.error ? (
          <ErrorState title={t("states.error")} onRetry={gallery.retry} />
        ) : designs.length === 0 ? (
          <EmptyState title={t("states.empty")}
            action={{ href: "/services", label: t("states.services") }} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
            {designs.map((design) => <NailDesignCard key={design.id} design={design} />)}
          </ul>
        )}
      </SiteWrap>
    </main>
  );
}
