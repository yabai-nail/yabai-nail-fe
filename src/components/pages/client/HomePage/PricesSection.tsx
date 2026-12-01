import { useTranslations } from "next-intl";

import {
  DataText,
  EmptyState,
  ErrorState,
  Photo,
  PriceTag,
  RuledRows,
  SITE_RICH_TAGS,
  SectionHead,
  SiteSection,
  Skeleton,
  type RuledRow,
} from "@/components/site";
import { formatDuration } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import type { PriceRow, PricesModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const PHOTO_SIZES = "(min-width:1280px) 282px, (min-width:1024px) 24vw, (min-width:640px) 40vw, 100vw";
/** The detail crop shows the photo at 1.6×, so its source is at least 1.6 × the frame (critique item 15). */
const DETAIL_SIZES = "(min-width:1024px) 600px, 64vw";

/**
 * The section must stay one screen (h 1, ht 1) inside the 96 px paddings. From
 * 1024 px the rows shown follow the screen height: 6 from 1040 px, 5 from
 * 960 px, 4 from 860 px, 3 below (the head link leads to the full price list,
 * and the cheapest sets come first). Phones (content height) always list all 6; tablets (640–1023)
 * list 5 beside the photo.
 */
const ROWS_CLASS =
  "[@media(min-width:640px)_and_(max-width:1023.98px)]:[&>li:nth-child(n+6)]:hidden [@media(min-width:1024px)_and_(max-height:1039.98px)]:[&>li:nth-child(n+6)]:hidden [@media(min-width:1024px)_and_(max-height:959.98px)]:[&>li:nth-child(n+5)]:hidden [@media(min-width:1024px)_and_(max-height:859.98px)]:[&>li:nth-child(n+4)]:hidden";

/**
 * Rows and photos: 6/6 from 1024 (the pair side by side); at 640–1023 the rows
 * take span-7 beside the two frames stacked in span-5, on the 7-column split
 * line. Under 640 the rows come first, then the photo at 4:5 across the wrap.
 * The pair is one service photo and a detail crop of it (critique item 15):
 * the macro of the nail art, at a second scale.
 */
const ROWS_COL = "col-span-12 sm:col-span-7 sm:row-span-2 lg:col-span-6 lg:row-span-1";
/**
 * Each photo is its own grid item: a span-5 square at 640–1023; from 1024 two
 * span-3 squares side by side (the service photos are square, so uncropped).
 */
const PHOTO_COL = [
  "relative col-span-12 mt-6 aspect-[4/5] sm:col-span-5 sm:mt-0 sm:aspect-square lg:col-span-3",
  "relative col-span-12 aspect-square max-sm:hidden sm:col-span-5 lg:col-span-3",
] as const;
/** The detail crop: the same photo at 1.6×, a little above centre, still and unlinked. */
// Left out at 640–1023, where the two frames would stack taller than the rows.
const DETAIL_FRAME = "overflow-hidden sm:max-lg:hidden [&_img]:scale-[1.6] [&_img]:object-[50%_30%]";

const RowMeta = ({ service }: PriceRow) => {
  const t = useTranslations("site.home.prices");
  const duration = formatDuration(service.durationMinutes, useSiteLocale());
  return (
    <span className="whitespace-nowrap">
      {service.warrantyDays > 0 ? t("metaWarranty", { duration, days: service.warrantyDays }) : duration}
    </span>
  );
};

const toRuledRow = (row: PriceRow): RuledRow => ({
  key: row.service.id,
  title: row.service.name,
  href: row.href,
  ariaLabel: row.ariaLabel,
  meta: <RowMeta {...row} />,
  aside: <PriceTag price={row.service.price} sale={row.service.sale} />,
});

const Loading = () => (
  <div className="site-grid items-start sm:gap-y-6">
    <div className={ROWS_COL}>
      <Skeleton shape="line" className="mb-4 w-1/3" />
      <div className="flex flex-col [@media(min-width:1024px)_and_(max-height:1039.98px)]:[&>span:nth-child(n+6)]:hidden [@media(min-width:1024px)_and_(max-height:959.98px)]:[&>span:nth-child(n+5)]:hidden [@media(min-width:1024px)_and_(max-height:859.98px)]:[&>span:nth-child(n+4)]:hidden">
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
  const t = useTranslations("site.home.prices");
  // With no branch at all, the visit section already says so: nothing to price.
  if (prices.status === "empty" && prices.branch === null) return null;

  const branch = prices.status === "ready" || prices.status === "empty" ? prices.branch : null;
  const lead = branch ? t.rich("lead", { ...SITE_RICH_TAGS, branch: branch.name }) : undefined;
  const action = branch
    ? {
        href: `/services?branchId=${encodeURIComponent(branch.id)}`,
        label: t("action"),
      }
    : { href: "/services", label: t("action") };

  return (
    <SiteSection
      id="prices"
      labelledBy="prices-title"
      tone="alt"
      h={1}
      ht={1}
      busy={prices.status === "loading"}
    >
      <SectionHead id="prices-title" title={<KickedTitle kicker={t("kicker")} title={t("title")} />}
        lead={lead} action={action} />

      {prices.status === "loading" ? (
        <Loading />
      ) : null}

      {prices.status === "error" ? (
        <ErrorState title={t("error")} onRetry={onRetry} />
      ) : null}

      {prices.status === "empty" ? (
        <EmptyState
          title={t("empty")}
          action={{ href: "/branches", label: t("emptyAction") }}
        />
      ) : null}

      {prices.status === "ready" ? (
        <div className="site-grid items-start sm:gap-y-6">
          <div className={prices.photo ? ROWS_COL : "col-span-12"}>
            <DataText text={prices.groupName} as="p" className="t-label mb-4" />
            <RuledRows rows={prices.rows.map(toRuledRow)} className={ROWS_CLASS} />
          </div>
          {prices.photo ? (
            <>
              <div className={PHOTO_COL[0]}>
                <Photo
                  src={prices.photo.src}
                  alt={prices.photo.alt}
                  ratio="1/1"
                  frame="parent"
                  sizes={PHOTO_SIZES}
                  href={prices.photo.href}
                  linkLabel={prices.photo.linkLabel}
                  className="absolute inset-0"
                />
              </div>
              {/* The same picture again, closer: decorative, so it has no alt and no link. */}
              <div aria-hidden="true" className={`${PHOTO_COL[1]} ${DETAIL_FRAME}`}>
                <Photo
                  src={prices.photo.src}
                  alt=""
                  ratio="1/1"
                  frame="parent"
                  sizes={DETAIL_SIZES}
                  className="absolute inset-0"
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </SiteSection>
  );
};
