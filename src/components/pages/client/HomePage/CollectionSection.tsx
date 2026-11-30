import { Photo, SectionHead, SiteSection, Skeleton } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";

import { FactsBand } from "./FactsBand";
import { homeCopy } from "./home-copy";
import type { CollectionModel, FactsModel, HomePhoto } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.collection;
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
  if (collection.status === "hidden") {
    // The phone facts still need a home when there is no collection.
    return facts.status === "hidden" ? null : (
      <SiteSection id="facts" labelledBy="facts-title" className="sm:hidden">
        <h2 id="facts-title" className="sr-only">
          {homeCopy.facts.title}
        </h2>
        <FactsBand facts={facts} />
      </SiteSection>
    );
  }

  const ready = collection.status === "ready";
  const lead = ready ? (
    <>
      {COPY.lead.count(collection.count)}
      {collection.minPrice !== null && collection.maxPrice !== null ? (
        <span className="whitespace-nowrap">
          {collection.minPrice === collection.maxPrice
            ? COPY.lead.from(formatMoney(collection.minPrice))
            : COPY.lead.range(formatMoney(collection.minPrice), formatMoney(collection.maxPrice))}
        </span>
      ) : null}
      {COPY.lead.end}
    </>
  ) : (
    <Skeleton shape="line" />
  );
  const photos: ReadonlyArray<HomePhoto | null> = ready ? collection.photos : [null, null, null, null, null];

  return (
    <SiteSection id="designs" labelledBy="designs-title" h={1} busy={!ready} className="@container">
      <SectionHead
        id="designs-title"
        title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
        lead={lead}
        action={{ href: "/designs", label: COPY.action }}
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
