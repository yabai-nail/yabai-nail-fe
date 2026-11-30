"use client";

import { useSearchParams } from "next/navigation";
import {
  BranchSwitcher, DataText, EmptyState, ErrorState, PageHead,
  SectionHead, SiteSection, SiteWrap, Skeleton,
} from "@/components/site";
import { useTranslations } from "next-intl";
import { useHomeFeed, usePromotions, useServiceMenu, useSiteBranches } from "@/components/site/data";
import { formatShortDate } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { ServiceMenuRow } from "./ServiceMenuRow";

export const meta = { world: "connected", domain: "services" } as const;

const tips = [
  "Đến sớm vài phút để chọn màu và mẫu cùng kỹ thuật viên.",
  "Lưu sẵn ảnh mẫu bạn thích trong điện thoại.",
  "Trong ngày đầu, tránh ngâm tay lâu trong nước nóng.",
  "Thoa dầu dưỡng viền móng mỗi tối để da tay mềm.",
  "Đeo găng tay khi rửa bát hoặc dùng chất tẩy rửa.",
] as const;

function MenuSkeleton() {
  return (
    <div aria-busy="true" className="space-y-12">
      <span role="status" className="sr-only">Đang tải…</span>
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
  return (
    <main id="main">
      <PageHead title="Bảng giá dịch vụ" lead={<Skeleton shape="line" />}>
        <Skeleton shape="block" className="h-12 max-w-64" />
      </PageHead>
      <SiteWrap><MenuSkeleton /></SiteWrap>
    </main>
  );
}

export function ServicesView() {
  const searchParams = useSearchParams();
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
      <PageHead title="Bảng giá dịch vụ"
        lead={branches.isLoading ? <Skeleton shape="line" /> : branch ? (
          <>Giá và thời gian của từng dịch vụ tại <DataText text={branch.name} />. Chọn một dịch vụ để đặt lịch.</>
        ) : undefined}
        notice={notice ? <DataText text={notice.title} /> : promotion ? (
          <>Ưu đãi: <DataText text={promotion.title} />{promotionDate ? `, đến ${promotionDate}` : ""}</>
        ) : undefined}
      >
        {branches.isLoading ? <Skeleton shape="block" className="h-12 max-w-64" /> : (
          <BranchSwitcher branches={branches.branches} currentId={branch?.id ?? null}
            hrefFor={(branchId) => ({ pathname: "/services", query: { branchId } })} label="Chi nhánh" />
        )}
      </PageHead>
      <SiteWrap>
        {branches.isLoading ? <MenuSkeleton /> : branches.error ? (
          <ErrorState title="Không tải được thông tin chi nhánh." onRetry={branches.retry} />
        ) : !branch ? (
          <EmptyState title="Chưa có chi nhánh nào nhận đặt lịch trực tuyến." />
        ) : menu.isLoading ? <MenuSkeleton /> : menu.error ? (
          <ErrorState title="Không tải được bảng giá." onRetry={menu.retry} />
        ) : menu.groups.length === 0 ? (
          <EmptyState title="Chi nhánh này chưa công bố bảng giá trực tuyến."
            action={{ href: "/branches", label: "Xem chi nhánh khác" }} />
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
          <SectionHead id="service-tips" title="Trước và sau buổi làm nail" />
          <div className="site-grid">
            {[tips.slice(0, 3), tips.slice(3)].map((column, index) => (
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
