"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

import { useBranches, useBranchServices, type Branch } from "@/service";

import {
  BranchSwitcher,
  DataText,
  EmptyState,
  PageHead,
  Photo,
  PriceTag,
  SiteSection,
  Skeleton,
  TextLink,
} from "@/components/site";

export const resolveBookingBranchId = (
  branches: ReadonlyArray<Pick<Branch, "id">>,
  requestedBranchId: string | null,
) => {
  if (requestedBranchId && branches.some((branch) => branch.id === requestedBranchId)) {
    return requestedBranchId;
  }

  return branches[0]?.id ?? null;
};

const BookingServicesContent = () => {
  const searchParams = useSearchParams();
  const { branches } = useBranches();
  const requestedBranchId = searchParams.get("branchId");
  const selectedBranchId = useMemo(
    () => resolveBookingBranchId(branches, requestedBranchId),
    [branches, requestedBranchId],
  );
  const selectedBranch = branches.find((branch) => branch.id === selectedBranchId);
  const { data, isLoading, error } = useBranchServices(selectedBranchId);
  const services = data?.items ?? [];

  return (
    <main id="main" className="flex-1">
      <PageHead
        eyebrow="Bước 1 trên 2"
        title="Chọn dịch vụ để đặt lịch"
        lead="Chọn dịch vụ bạn muốn để tiếp tục chọn kỹ thuật viên và thời gian."
      >
        {selectedBranch ? (
          <p className="t-small mb-4 text-muted">
            Chi nhánh: <DataText text={selectedBranch.name} as="strong" className="font-medium text-foreground" />
          </p>
        ) : null}
        <BranchSwitcher
          branches={branches}
          currentId={selectedBranchId}
          hrefFor={(branchId) => ({ pathname: "/booking/services", query: { branchId } })}
          label="Chi nhánh"
        />
      </PageHead>

      <SiteSection className="pt-0" busy={!selectedBranchId || isLoading}>
        <section aria-label="Chọn dịch vụ">
          {!selectedBranchId ? (
            <div className="site-state">
              <p role="status" className="t-body">Đang chờ dữ liệu chi nhánh…</p>
              <Skeleton shape="lines" lines={3} />
            </div>
          ) : isLoading ? (
            <div className="space-y-6">
              <p role="status" className="sr-only">Đang tải dịch vụ…</p>
              <Skeleton shape="block" className="h-32" />
              <Skeleton shape="block" className="h-32" />
              <Skeleton shape="block" className="h-32" />
            </div>
          ) : error ? (
            <div role="status" className="site-state">
              <p className="t-name">Không tải được dịch vụ. Vui lòng thử lại.</p>
            </div>
          ) : services.length === 0 ? (
            <EmptyState title="Chi nhánh chưa công bố dịch vụ nào." />
          ) : (
            <ul>
              {services.map((service, index) => (
                <li
                  key={service.id}
                  className="site-rule-bottom grid grid-cols-[96px_minmax(0,1fr)] gap-3 py-6 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-6 lg:grid-cols-12"
                >
                  {typeof service.imageUrl === "string" && service.imageUrl ? (
                    <div className="col-start-1 row-span-2 lg:col-span-2 lg:row-span-1">
                      <Photo
                        src={service.imageUrl}
                        alt={`Ảnh dịch vụ ${service.name}`}
                        ratio="1/1"
                        eager={index === 0}
                        sizes="(min-width:1024px) 180px, (min-width:640px) 120px, 96px"
                      />
                    </div>
                  ) : null}
                  <div className="col-start-2 min-w-0 lg:col-span-7 lg:col-start-3">
                    <DataText text={service.name} as="h2" className="t-name" />
                    {service.description ? (
                      <DataText text={service.description} as="p" className="t-body mt-3" />
                    ) : null}
                    <p className="t-small mt-3 whitespace-nowrap text-muted">{service.durationMinutes} phút</p>
                  </div>
                  <div className="col-start-2 flex min-w-0 flex-col items-end gap-2 text-right lg:col-span-3 lg:col-start-10">
                    <PriceTag price={service.price} />
                    <TextLink
                      href={{
                        pathname: "/booking",
                        query: { branchId: selectedBranchId, serviceId: service.id },
                      }}
                      arrow
                      ariaLabel={`Chọn dịch vụ ${service.name}`}
                      className="t-body inline-flex min-h-12 items-center"
                    >
                      Chọn dịch vụ này
                    </TextLink>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </SiteSection>
    </main>
  );
};

const BookingServicesRoute = () => (
  <Suspense fallback={
    <main id="main" className="flex-1">
      <PageHead eyebrow="Bước 1 trên 2" title="Chọn dịch vụ để đặt lịch" />
      <SiteSection className="pt-0" busy>
        <p role="status" className="sr-only">Đang tải dịch vụ…</p>
        <Skeleton shape="block" className="h-32" />
      </SiteSection>
    </main>
  }>
    <BookingServicesContent />
  </Suspense>
);

export default BookingServicesRoute;
