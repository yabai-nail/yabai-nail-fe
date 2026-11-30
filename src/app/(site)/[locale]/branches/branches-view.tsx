"use client";

import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, PageHead, SiteWrap, Skeleton } from "@/components/site";
import { useSalon, useSiteBranches, type SiteBranch } from "@/components/site/data";
import { BranchBookingCard } from "./BranchBookingCard";

export const meta = { world: "connected", domain: "branches" } as const;

function BranchBlock({ branch }: Readonly<{ branch: SiteBranch }>) {
  const { salon, error } = useSalon(branch.id);
  return <BranchBookingCard branch={branch} salon={error ? null : salon} />;
}

export function BranchesView() {
  const { branches, isLoading, error, retry } = useSiteBranches();
  const common = useTranslations("site.common");
  return (
    <main id="main">
      <PageHead title="Chi nhánh" lead={isLoading ? <Skeleton shape="line" /> : !error && branches.length > 0 ? (
        <>{branches.length} chi nhánh tại {common("city")}. Địa chỉ, giờ mở cửa và cách đặt lịch ở từng nơi.</>
      ) : undefined} />
      <SiteWrap className="pb-12 sm:pb-16">
        {isLoading ? (
          <div aria-busy="true">
            <span role="status" className="sr-only">Đang tải…</span>
            {[0, 1].map((index) => (
              <div key={index} className="site-grid site-rule-bottom gap-y-6 py-12 first:pt-0">
                <Skeleton shape="lines" lines={6} className="col-span-12 lg:col-span-6" />
                <div className="site-panel col-span-12 lg:col-span-6"><Skeleton shape="lines" lines={6} /></div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState title="Không tải được danh sách chi nhánh." onRetry={retry} />
        ) : branches.length === 0 ? (
          <EmptyState title="Chưa có chi nhánh nào được công bố." />
        ) : <ul>{branches.map((branch) => <BranchBlock key={branch.id} branch={branch} />)}</ul>}
      </SiteWrap>
    </main>
  );
}
