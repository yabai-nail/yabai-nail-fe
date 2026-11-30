import Link from "next/link";

import { DataText, Photo, PriceTag, SectionHead, SiteSection, Skeleton } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";

import { homeCopy } from "./home-copy";
import type { CollectionCard, CollectionModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.collection;
const PHOTO_SIZES = "(min-width:1280px) 282px, (min-width:640px) 24vw, 50vw";
const CARD_COL = "col-span-6 sm:col-span-3";

/** A linked design card: the photo zooms and the card lifts (the shared hover layer). */
const Card = ({ card }: { card: CollectionCard }) => (
  <Link
    href={card.photo.href}
    aria-label={card.photo.linkLabel}
    className={`site-card ${CARD_COL} flex flex-col`}
  >
    <Photo src={card.photo.src} alt={card.photo.alt} ratio="3/4" sizes={PHOTO_SIZES} />
    <span className="flex flex-col gap-1 p-3 sm:p-4">
      <DataText text={card.name} className="t-name" />
      {card.price !== null ? (
        <PriceTag price={card.price} sale={card.sale} prefix="indicative" />
      ) : null}
    </span>
  </Link>
);

/** The signature collection: real design photos, each linked to its detail page. */
export const CollectionSection = ({ collection }: { collection: CollectionModel }) => {
  if (collection.status === "hidden") return null;
  const ready = collection.status === "ready";
  const lead = ready ? (
    <>
      {COPY.lead.count(collection.count)}
      {collection.minPrice !== null ? (
        <>
          {COPY.lead.from}
          <span className="whitespace-nowrap">{formatMoney(collection.minPrice)}</span>
        </>
      ) : null}
      {COPY.lead.end}
    </>
  ) : (
    <Skeleton shape="line" />
  );

  return (
    <SiteSection id="designs" labelledBy="designs-title" h={1} ht={1} hm={2} busy={!ready}>
      <SectionHead
        id="designs-title"
        title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
        lead={lead}
        action={{ href: "/designs", label: COPY.action }}
      />
      <div className="site-grid gap-y-3 sm:gap-y-6">
        {ready
          ? collection.cards.map((card) => <Card key={card.photo.key} card={card} />)
          : Array.from({ length: 4 }, (_, index) => (
              <div key={index} className={CARD_COL}>
                <Skeleton shape="photo" ratio="3/4" />
                <Skeleton shape="lines" lines={2} className="t-body mt-3" />
              </div>
            ))}
      </div>
    </SiteSection>
  );
};
