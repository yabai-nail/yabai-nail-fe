import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Photo, SectionHead, SiteSection, Skeleton } from "@/components/site";
import { formatPrice } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import { FactsBand } from "./FactsBand";
import type { CollectionModel, FactsModel, HomePhoto } from "./home-model";
import { KickedTitle } from "./Kicker";

/** The price part of the lead stays on one line. */
const nowrap = (chunks: ReactNode) => <span className="whitespace-nowrap">{chunks}</span>;

const PHOTO_SIZES = "(min-width:1280px) 20vw, (min-width:1024px) 25vw, (min-width:640px) 34vw, 50vw";

/**
 * The lookbook band (critique item 10): linked 3:4 photographs edge to edge
 * under the in-wrap head, 2 px apart, both sides bleeding equally. 2 × 2 on a
 * phone, 3 at 640–1023, 4 at 1024–1279, 5 from 1280; the frames past that
 * count are left out at that width. No caption: each photo names its design
 * in its link label.
 */
const BAND = [
  "grid gap-[2px] mx-[calc(50%-50cqw)] w-[100cqw]",
  "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
].join(" ");

const frameVisibility = (index: number): string =>
  index === 3 ? "sm:max-lg:hidden" : index === 4 ? "max-xl:hidden" : "";

const Frame = ({ photo, index }: { photo: HomePhoto | null; index: number }) => (
  <div className={frameVisibility(index)}>
    {photo ? (
      <Photo
        src={photo.src}
        alt={photo.alt}
        ratio="3/4"
        sizes={PHOTO_SIZES}
        href={photo.href}
        linkLabel={photo.linkLabel}
      />
    ) : (
      <Skeleton shape="photo" ratio="3/4" />
    )}
  </div>
);

export const CollectionSection = ({
  collection,
  facts,
}: {
  collection: CollectionModel;
  facts: FactsModel;
}) => {
  const t = useTranslations("site.home");
  const locale = useSiteLocale();
  if (collection.status === "hidden") {
    // The phone facts still need a home when there is no collection.
    return facts.status === "hidden" ? null : (
      <SiteSection id="facts" labelledBy="facts-title" className="sm:hidden">
        <h2 id="facts-title" className="sr-only">
          {t("facts.title")}
        </h2>
        <FactsBand facts={facts} />
      </SiteSection>
    );
  }

  const ready = collection.status === "ready";
  let lead: ReactNode = <Skeleton shape="line" />;
  if (ready) {
    const { count, minPrice, maxPrice } = collection;
    if (minPrice === null || maxPrice === null) {
      lead = t("collection.lead.plain", { count });
    } else if (minPrice === maxPrice) {
      lead = t.rich("collection.lead.from", { count, min: formatPrice(minPrice, locale), nowrap });
    } else {
      lead = t.rich("collection.lead.range", {
        count,
        min: formatPrice(minPrice, locale),
        max: formatPrice(maxPrice, locale),
        nowrap,
      });
    }
  }
  const photos: ReadonlyArray<HomePhoto | null> = ready ? collection.photos : [null, null, null, null, null];

  return (
    <SiteSection id="designs" labelledBy="designs-title" h={1} busy={!ready} className="@container">
      <SectionHead
        id="designs-title"
        title={<KickedTitle kicker={t("collection.kicker")} title={t("collection.title")} />}
        lead={lead}
        action={{ href: "/designs", label: t("collection.action") }}
      />
      <div className={BAND}>
        {photos.map((photo, index) => (
          <Frame key={photo?.key ?? `slot-${index}`} photo={photo} index={index} />
        ))}
      </div>
      {/* On a phone the decision facts follow the hero here, under the band. */}
      <FactsBand facts={facts} className="mt-8 sm:hidden" />
    </SiteSection>
  );
};
