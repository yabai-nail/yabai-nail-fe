"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";

import { useBranches, useBranchServices, type Branch, type BranchService } from "@/service";

import { pickLocalized, toSiteService } from "@/components/site/data";
import type { SiteLocale } from "@/i18n/site/routing";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import {
  BranchSwitcher,
  DataText,
  EmptyState,
  ErrorState,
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

/** The service name for the page locale (plan section 4: the toSiteService chain). */
const serviceName = (service: BranchService, locale: SiteLocale) =>
  pickLocalized(locale, {
    ja: [service.nameJa, service.name, service.localizedName],
    vi: [service.localizedName, service.name, service.nameJa],
  }) ?? service.name;

const BookingServicesContent = () => {
  const t = useTranslations("site.booking.stepOne");
  const locale = useSiteLocale();
  const searchParams = useSearchParams();
  const tBranches = useTranslations("site.branches.states");
  const { branches, isLoading: loadingBranches, error: branchesError, mutate: refreshBranches } = useBranches();
  const requestedBranchId = searchParams.get("branchId");
  const selectedBranchId = useMemo(
    () => resolveBookingBranchId(branches, requestedBranchId),
    [branches, requestedBranchId],
  );
  const selectedBranch = branches.find((branch) => branch.id === selectedBranchId);
  const { data, isLoading, error, mutate: refreshServices } = useBranchServices(selectedBranchId);
  const services = data?.items ?? [];

  return (
    <main id="main" className="flex-1">
      <PageHead
        eyebrow={t("step")}
        title={t("title")}
        lead={t("lead")}
      >
        {selectedBranch ? (
          <p className="t-small mb-4 text-muted">
            {t.rich("currentBranch", {
              branch: selectedBranch.name,
              name: () => (
                <DataText text={selectedBranch.name} as="strong" className="font-medium text-foreground" />
              ),
            })}
          </p>
        ) : null}
        <BranchSwitcher
          branches={branches}
          currentId={selectedBranchId}
          hrefFor={(branchId) => ({ pathname: "/booking/services", query: { branchId } })}
          label={t("branchSwitcher")}
        />
      </PageHead>

      <SiteSection className="pt-0" busy={loadingBranches || isLoading}>
        <section aria-label={t("listLabel")}>
          {loadingBranches ? (
            <div className="site-state">
              <p role="status" className="t-body">{t("waitingBranches")}</p>
              <Skeleton shape="lines" lines={3} />
            </div>
          ) : !selectedBranchId ? (
            <ErrorState
              title={tBranches(branchesError ? "error" : "empty")}
              onRetry={() => void refreshBranches()}
            />
          ) : isLoading ? (
            <div className="space-y-6">
              <p role="status" className="sr-only">{t("loading")}</p>
              <Skeleton shape="block" className="h-32" />
              <Skeleton shape="block" className="h-32" />
              <Skeleton shape="block" className="h-32" />
            </div>
          ) : error ? (
            <ErrorState title={t("loadError")} onRetry={() => void refreshServices()} />
          ) : services.length === 0 ? (
            <EmptyState title={t("empty")} />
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
                        alt={t("photoAlt", { name: serviceName(service, locale) })}
                        ratio="1/1"
                        eager={index === 0}
                        sizes="(min-width:1024px) 180px, (min-width:640px) 120px, 96px"
                      />
                    </div>
                  ) : null}
                  <div className="col-start-2 min-w-0 lg:col-span-7 lg:col-start-3">
                    <DataText text={serviceName(service, locale)} as="h2" className="t-name" />
                    {service.description ? (
                      <DataText text={service.description} as="p" className="t-body mt-3" />
                    ) : null}
                    <p className="t-small mt-3 whitespace-nowrap text-muted">
                      {t("duration", { minutes: service.durationMinutes })}
                    </p>
                  </div>
                  <div className="col-start-2 flex min-w-0 flex-col items-end gap-2 text-right lg:col-span-3 lg:col-start-10">
                    <PriceTag price={service.price} sale={toSiteService(service, locale)?.sale} />
                    <TextLink
                      href={{
                        pathname: "/booking",
                        query: { branchId: selectedBranchId, serviceId: service.id },
                      }}
                      arrow
                      ariaLabel={t("chooseAria", { name: serviceName(service, locale) })}
                      className="t-body inline-flex min-h-12 items-center"
                    >
                      {t("choose")}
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

const BookingServicesFallback = () => {
  const t = useTranslations("site.booking.stepOne");
  return (
    <main id="main" className="flex-1">
      <PageHead eyebrow={t("step")} title={t("title")} />
      <SiteSection className="pt-0" busy>
        <p role="status" className="sr-only">{t("loading")}</p>
        <Skeleton shape="block" className="h-32" />
      </SiteSection>
    </main>
  );
};

const BookingServicesRoute = () => (
  <Suspense fallback={<BookingServicesFallback />}>
    <BookingServicesContent />
  </Suspense>
);

export default BookingServicesRoute;
