"use client";

import { useSearchParams } from "next/navigation";
import { ButtonLink, DataText, EmptyState, ErrorState, PageHead, SiteWrap, Skeleton } from "@/components/site";
import { pickDistinct, useDesignGallery } from "@/components/site/data";
import { NailDesignCard } from "./NailDesignCard";

export const meta = { world: "connected", domain: "designs" } as const;

function GallerySkeleton() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">Đang tải…</span>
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
  return (
    <main id="main">
      <PageHead title="Mẫu nail" lead={<Skeleton shape="line" />} />
      <SiteWrap><GallerySkeleton /></SiteWrap>
    </main>
  );
}

export function DesignsView() {
  const params = useSearchParams();
  const style = params.get("style") || undefined;
  const nailLength = params.get("nailLength") || undefined;
  const gallery = useDesignGallery({ style, nailLength });
  const designs = pickDistinct(gallery.designs, (design) => design.imageUrl, new Set(), gallery.designs.length);
  const filters = [
    { key: "style", label: "Phong cách", values: gallery.facets.styles, current: style },
    { key: "nailLength", label: "Độ dài móng", values: gallery.facets.nailLengths, current: nailLength },
  ] as const;

  return (
    <main id="main">
      <PageHead title="Mẫu nail" lead={gallery.isLoading ? <Skeleton shape="line" /> : !gallery.error && designs.length > 0 ? (
        <>{designs.length} mẫu kèm giá tham khảo. Chọn mẫu bạn thích rồi đặt lịch.</>
      ) : undefined}>
        {filters.filter((filter) => filter.values.length > 0).map((filter) => {
          const query = { ...(style ? { style } : {}), ...(nailLength ? { nailLength } : {}) };
          delete query[filter.key];
          return (
            <div key={filter.key} role="group" aria-label={filter.label} className="mt-4 flex flex-wrap gap-3">
              <ButtonLink href={{ pathname: "/designs", query }} variant="secondary"
                ariaCurrent={!filter.current ? "true" : undefined}>Tất cả</ButtonLink>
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
          <ErrorState title="Không tải được mẫu nail." onRetry={gallery.retry} />
        ) : designs.length === 0 ? (
          <EmptyState title="Chưa có mẫu nào được công bố."
            action={{ href: "/services", label: "Xem bảng giá dịch vụ" }} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
            {designs.map((design) => <NailDesignCard key={design.id} design={design} />)}
          </ul>
        )}
      </SiteWrap>
    </main>
  );
}
