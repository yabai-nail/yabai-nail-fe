import {
  DataText,
  EmptyState,
  ErrorState,
  Photo,
  PriceTag,
  RuledRows,
  SectionHead,
  SiteSection,
  Skeleton,
  type RuledRow,
} from "@/components/site";
import { formatDuration } from "@/components/site/data";

import { homeCopy } from "./home-copy";
import type { PriceRow, PricesModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.prices;

// From 1024 the square photo fills a 3:4 frame by its height, so it is drawn about as wide as the frame is tall.
const PHOTO_SIZES = "(min-width:1280px) 376px, (min-width:1024px) 24vw, (min-width:640px) 40vw, 100vw";

/**
 * The section must stay one screen (h 1, ht 1). From 640 px, rows 5 and 6 show
 * only on screens at least 880 px tall and row 4 only from 780 px; shorter
 * screens list fewer (the head link leads to the full price list). Phones
 * (hm 2) always list all 6; tablets (640–1023) list 5 beside the stacked photos.
 */
const ROWS_CLASS =
  "[@media(min-width:640px)_and_(max-width:1023.98px)]:[&>li:nth-child(n+6)]:hidden [@media(min-width:640px)_and_(max-height:879.98px)]:[&>li:nth-child(n+5)]:hidden [@media(min-width:640px)_and_(max-height:779.98px)]:[&>li:nth-child(n+4)]:hidden";

/**
 * Rows and photos: 6/6 from 1024 (the pair side by side); at 640–1023 the rows
 * take span-7 beside the two photos stacked in span-5, on the 7-column split
 * line. Under 640 the rows come first, then one photo at 4:5 across the wrap:
 * the section is two phone screens (hm 2) and two 157 px squares left most of
 * the second one empty.
 */
const ROWS_COL = "col-span-12 sm:col-span-7 sm:row-span-2 lg:col-span-6 lg:row-span-1";
/**
 * Each photo is its own grid item: span-5 squares stacked at 640–1023; from 1024
 * span-3 side by side at 3:4 (the hero frames' shape), so the pair carries a
 * fair share of the section beside six rows.
 */
const PHOTO_COL = [
  "relative col-span-12 mt-6 aspect-[4/5] sm:col-span-5 sm:mt-0 sm:aspect-square lg:col-span-3 lg:aspect-[3/4]",
  "relative col-span-12 aspect-square max-sm:hidden sm:col-span-5 lg:col-span-3 lg:aspect-[3/4]",
] as const;

const rowMeta = ({ service }: PriceRow) => (
  <span className="whitespace-nowrap">
    {formatDuration(service.durationMinutes)}
    {service.warrantyDays > 0 ? COPY.warranty(service.warrantyDays) : null}
  </span>
);

const toRuledRow = (row: PriceRow): RuledRow => ({
  key: row.service.id,
  title: row.service.name,
  href: row.href,
  ariaLabel: row.ariaLabel,
  meta: rowMeta(row),
  aside: <PriceTag price={row.service.price} sale={row.service.sale} />,
});

const Loading = () => (
  <div className="site-grid items-start sm:gap-y-6">
    <div className={ROWS_COL}>
      <Skeleton shape="line" className="mb-4 w-1/3" />
      <div className="flex flex-col [@media(min-width:640px)_and_(max-height:879.98px)]:[&>span:nth-child(n+5)]:hidden [@media(min-width:640px)_and_(max-height:779.98px)]:[&>span:nth-child(n+4)]:hidden">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} shape="block" className="h-16 site-rule-bottom" />
        ))}
      </div>
    </div>
    <div className={PHOTO_COL[0]}>
      <Skeleton shape="block" className="h-full" />
    </div>
    <div className={PHOTO_COL[1]}>
      <Skeleton shape="block" className="h-full" />
    </div>
  </div>
);

export const PricesSection = ({
  prices,
  onRetry,
}: {
  prices: PricesModel;
  onRetry: () => void;
}) => {
  // With no branch at all, the visit section already says so: nothing to price.
  if (prices.status === "empty" && prices.branch === null) return null;

  const branch = prices.status === "ready" || prices.status === "empty" ? prices.branch : null;
  const lead = branch ? (
    <>
      {COPY.leadBefore}
      <DataText text={branch.name} />
      {COPY.leadAfter}
    </>
  ) : undefined;
  const action = branch
    ? {
        href: `/services?branchId=${encodeURIComponent(branch.id)}`,
        label: COPY.action,
      }
    : { href: "/services", label: COPY.action };

  return (
    <SiteSection
      id="prices"
      labelledBy="prices-title"
      tone="alt"
      h={1}
      ht={1}
      hm={2}
      busy={prices.status === "loading"}
    >
      <SectionHead id="prices-title" title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
        lead={lead} action={action} />

      {prices.status === "loading" ? (
        <Loading />
      ) : null}

      {prices.status === "error" ? (
        <ErrorState title={COPY.error} onRetry={onRetry} />
      ) : null}

      {prices.status === "empty" ? (
        <EmptyState
          title={COPY.empty}
          action={{ href: "/branches", label: COPY.emptyAction }}
        />
      ) : null}

      {prices.status === "ready" ? (
        <div className="site-grid items-start sm:gap-y-6">
          <div className={prices.photos.length > 0 ? ROWS_COL : "col-span-12"}>
            <DataText text={prices.groupName} as="p" className="t-label mb-4" />
            <RuledRows rows={prices.rows.map(toRuledRow)} className={ROWS_CLASS} />
          </div>
          {prices.photos.length > 0 ? (
            <>
              {prices.photos.map((photo, index) => (
                <div key={photo.key} className={PHOTO_COL[index] ?? PHOTO_COL[1]}>
                  <Photo
                    src={photo.src}
                    alt={photo.alt}
                    ratio="1/1"
                    frame="parent"
                    sizes={PHOTO_SIZES}
                    href={photo.href}
                    linkLabel={photo.linkLabel}
                    className="absolute inset-0"
                  />
                </div>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
    </SiteSection>
  );
};
