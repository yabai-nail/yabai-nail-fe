"use client";

import {
  ButtonLink, DataText, DurationText, EmptyState, ErrorState, PageHead, Photo, PriceTag,
  SectionHead, SITE_RICH_TAGS, SiteSection, Skeleton, TextLink,
} from "@/components/site";
import { useTranslations } from "next-intl";
import {
  dataLang, designAlt, designLabel, designLinkLabel, pickDistinct,
  useDesign, useDesignGallery, useSiteBranches,
} from "@/components/site/data";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

export const meta = { world: "connected", domain: "design-detail" } as const;

export function DesignDetailView({ designId }: Readonly<{ designId: string }>) {
  const t = useTranslations("site.designs");
  const common = useTranslations("site.common");
  const locale = useSiteLocale();
  const detail = useDesign(designId);
  const branches = useSiteBranches();
  const gallery = useDesignGallery();
  const design = detail.design;
  const images = [...new Set(design?.images.length ? design.images : design?.imageUrl ? [design.imageUrl] : [])];
  const others = pickDistinct(gallery.designs.filter((item) => item.id !== designId),
    (item) => item.imageUrl, new Set(images), 4);

  if (detail.isLoading) {
    return (
      <main id="main">
        <SiteSection busy>
          <div className="site-grid gap-y-6">
            <div className="col-span-12 space-y-6 lg:col-span-6 lg:col-start-7">
              <h1 className="t-h1">{t("page.title")}</h1>
              <Skeleton shape="lines" lines={4} />
            </div>
            <Skeleton shape="photo" ratio="3/4" className="col-span-12 lg:col-span-6 lg:col-start-1 lg:row-start-1" />
          </div>
        </SiteSection>
      </main>
    );
  }

  if (detail.notFound || detail.error || !design) {
    return (
      <main id="main">
        <PageHead title={t("page.title")} />
        <SiteSection>
          {detail.notFound || !detail.error ? (
            <EmptyState title={t("detail.notFound")}
              action={{ href: "/designs", label: t("detail.allDesigns") }} />
          ) : <ErrorState title={t("states.error")} onRetry={detail.retry} />}
        </SiteSection>
      </main>
    );
  }

  const service = design.relatedService;
  const availableBranches = branches.error ? [] : branches.branches;
  return (
    <main id="main">
      <SiteSection labelledBy="design-title">
        <div className="site-grid gap-y-6">
          <div className={`col-span-12 flex min-w-0 flex-col items-start gap-6 ${images.length ? "lg:col-span-6 lg:col-start-7" : ""}`}>
            <TextLink href="/designs" className="inline-flex min-h-12 items-center">{t("detail.back")}</TextLink>
            {/* Japanese data on a vi page stays out of Playfair (the sans face). On a ja
                page the label is in the page language: plain text, so the h1 keeps the
                Japanese heading face like every other ja h1 (review ja-c note 3). */}
            <h1 id="design-title" className={dataLang(designLabel(design, common), locale) === "ja"
              ? "t-h1 font-sans font-medium not-italic tracking-normal" : "t-h1"}>
              {dataLang(designLabel(design, common), locale)
                ? <DataText text={designLabel(design, common)} />
                : designLabel(design, common)}
            </h1>
            {design.price !== null ? <PriceTag price={design.price} sale={design.sale} prefix="indicative" size="lg" /> : null}
            <p className="t-body measure">{t("detail.guide")}</p>
            {service ? (
              <div className="site-panel flex w-full flex-col items-start gap-4">
                <h2 className="t-label">{t.rich("detail.matchingService", SITE_RICH_TAGS)}</h2>
                <DataText as="p" text={service.name} className="t-name" />
                <p className="t-small text-muted"><DurationText minutes={service.durationMinutes} /></p>
                <PriceTag price={service.price} sale={service.sale} />
                {availableBranches.length > 0 ? availableBranches.map((branch) => (
                  <TextLink key={branch.id}
                    href={{ pathname: "/booking", query: { branchId: branch.id, serviceId: service.id } }}
                    ariaLabel={t("detail.bookAtBranchLabel", { branch: branch.name })} arrow className="inline-flex min-h-12 items-center">
                    {t.rich("detail.bookAtBranch", { ...SITE_RICH_TAGS, branch: branch.name })}
                  </TextLink>
                )) : <ButtonLink href="/booking/services" block>{t("detail.book")}</ButtonLink>}
              </div>
            ) : <ButtonLink href="/booking/services" block>{t("detail.book")}</ButtonLink>}
          </div>
          {images.length > 0 ? (
            <div className="col-span-12 space-y-3 sm:space-y-6 lg:col-span-6 lg:col-start-1 lg:row-start-1">
              {images.map((src, index) => (
                <Photo key={src} src={src} alt={designAlt(design, common)} ratio="3/4"
                  sizes="(min-width:1024px) 588px, 100vw" eager={index === 0} />
              ))}
            </div>
          ) : null}
        </div>
      </SiteSection>
      {gallery.isLoading || (!gallery.error && others.length > 0) ? (
        <SiteSection labelledBy="more-designs" busy={gallery.isLoading}>
          <SectionHead id="more-designs" title={t.rich("detail.more", SITE_RICH_TAGS)} action={{ href: "/designs", label: t("detail.allDesigns") }} />
          <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
            {gallery.isLoading ? Array.from({ length: 4 }, (_, index) => <Skeleton key={index} shape="photo" ratio="3/4" />)
              : others.map((item) => (
                <Photo key={item.id} src={item.imageUrl!} alt={designAlt(item, common)} ratio="3/4"
                  sizes="(min-width:1024px) 282px, 50vw"
                  href={`/designs/${encodeURIComponent(item.id)}`} linkLabel={designLinkLabel(item, common)} />
              ))}
          </div>
        </SiteSection>
      ) : null}
    </main>
  );
}
