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

import type { PriceRow, PricesModel } from "./home-model";

const PHOTO_SIZES = "(min-width:1024px) 282px, (min-width:640px) 33vw, 50vw";
const TITLE = "Bảng giá dịch vụ";

/**
 * The section must stay one screen (h 1, ht 1). From 640 px, rows 5 and 6 show
 * only on screens at least 880 px tall and row 4 only from 780 px; shorter
 * screens list fewer (the head link leads to the full price list). Phones
 * (hm 2) always list all 6.
 */
const ROWS_CLASS =
  "[@media(min-width:640px)_and_(max-height:879.98px)]:[&>li:nth-child(n+5)]:hidden [@media(min-width:640px)_and_(max-height:779.98px)]:[&>li:nth-child(n+4)]:hidden";

/** Rows and photos: 6/6 from 1024; rows span-8 beside the photos stacked in span-4 at 640–1023. */
const ROWS_COL = "col-span-12 sm:col-span-8 lg:col-span-6";
const PHOTOS_COL =
  "col-span-12 mt-6 grid grid-cols-2 items-start gap-3 sm:col-span-4 sm:mt-0 sm:grid-cols-1 sm:gap-6 lg:col-span-6 lg:grid-cols-2";

const rowMeta = ({ service }: PriceRow) => (
  <span className="whitespace-nowrap">
    {formatDuration(service.durationMinutes)}
    {service.warrantyDays > 0 ? ` · bảo hành ${service.warrantyDays} ngày` : null}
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
  <div className="site-grid">
    <div className={ROWS_COL}>
      <Skeleton shape="line" className="mb-4 w-1/3" />
      <div className="flex flex-col [@media(min-width:640px)_and_(max-height:879.98px)]:[&>span:nth-child(n+5)]:hidden [@media(min-width:640px)_and_(max-height:779.98px)]:[&>span:nth-child(n+4)]:hidden">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} shape="block" className="h-16 site-rule-bottom" />
        ))}
      </div>
    </div>
    <div className={PHOTOS_COL}>
      <Skeleton shape="photo" ratio="1/1" />
      <Skeleton shape="photo" ratio="1/1" />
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
      Giá tại <DataText text={branch.name} />. Tùy chọn thêm được tính khi đặt lịch.
    </>
  ) : undefined;
  const action = branch
    ? {
        href: `/services?branchId=${encodeURIComponent(branch.id)}`,
        label: "Xem toàn bộ bảng giá",
      }
    : { href: "/services", label: "Xem toàn bộ bảng giá" };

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
      <SectionHead id="prices-title" title={TITLE} lead={lead} action={action} />

      {prices.status === "loading" ? (
        <Loading />
      ) : null}

      {prices.status === "error" ? (
        <ErrorState title="Không tải được bảng giá." onRetry={onRetry} />
      ) : null}

      {prices.status === "empty" ? (
        <EmptyState
          title="Chi nhánh này chưa công bố bảng giá trực tuyến."
          action={{ href: "/branches", label: "Xem chi nhánh khác" }}
        />
      ) : null}

      {prices.status === "ready" ? (
        <div className="site-grid">
          <div className={prices.photos.length > 0 ? ROWS_COL : "col-span-12"}>
            <DataText text={prices.groupName} as="p" className="t-label mb-4" />
            <RuledRows rows={prices.rows.map(toRuledRow)} className={ROWS_CLASS} />
          </div>
          {prices.photos.length > 0 ? (
            <div className={PHOTOS_COL}>
              {prices.photos.map((photo) => (
                <Photo
                  key={photo.key}
                  src={photo.src}
                  alt={photo.alt}
                  ratio="1/1"
                  sizes={PHOTO_SIZES}
                  href={photo.href}
                  linkLabel={photo.linkLabel}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </SiteSection>
  );
};
