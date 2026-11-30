"use client";

import { useCallback, useMemo } from "react";
import {
  ApiClientError,
  useBranchServiceCategories,
  useBranchServices,
  useBranches,
  useCustomerHome,
  useNailDesign,
  useNailDesigns,
  usePublicPromotions,
  usePublicReviews,
} from "@/service";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import {
  groupServices,
  listItems,
  sortBranches,
  toHomeFeed,
  toSiteBranch,
  toSiteDesign,
  toSitePromotion,
  toSiteReview,
  toSiteSalon,
  toSiteService,
  type ServiceGroup,
  type SiteBanner,
  type SiteBranch,
  type SiteDesign,
  type SiteNotice,
  type SitePromotion,
  type SiteReview,
  type SiteSalon,
  type SiteService,
} from "./model";

/**
 * Thin wrappers over the `@/service` SWR hooks that hand the views the
 * `model.ts` shapes. `isLoading` is true only while there is no data yet, so a
 * revalidation never flashes skeletons; `retry` is the hook's SWR `mutate`.
 * Hooks whose adapters pick names per locale read the page locale themselves,
 * so their callers' signatures did not change (site-i18n plan section 4).
 */
type Async = { readonly isLoading: boolean; readonly error: unknown; readonly retry: () => void };

const notNull = <T,>(value: T | null): value is T => value !== null;

export function useSiteBranches(): Async & { branches: ReadonlyArray<SiteBranch> } {
  const { data, error, isLoading, mutate } = useBranches();
  const branches = useMemo(
    () => sortBranches(listItems(data).map(toSiteBranch).filter(notNull)),
    [data],
  );
  const retry = useCallback(() => void mutate(), [mutate]);
  return { branches, isLoading: isLoading && !data, error: data ? null : (error ?? null), retry };
}

/** `salon` is `undefined` while loading and `null` when unavailable (error, unreadable, or no branch). */
export function useSalon(branchId: string | null): Async & { salon: SiteSalon | null | undefined } {
  // Without a branch the query matches useHomeFeed's, so SWR shares the request.
  const { data, error, isLoading, mutate } = useCustomerHome(branchId ? { branchId } : undefined);
  const salon = useMemo(() => {
    if (!branchId) return null;
    if (data) return toSiteSalon(data);
    return error ? null : undefined;
  }, [branchId, data, error]);
  const retry = useCallback(() => void mutate(), [mutate]);
  return { salon, isLoading: Boolean(branchId) && isLoading && !data, error: data ? null : (error ?? null), retry };
}

export function useHomeFeed(): Async & {
  banners: ReadonlyArray<SiteBanner>;
  notices: ReadonlyArray<SiteNotice>;
} {
  const { data, error, isLoading, mutate } = useCustomerHome();
  const feed = useMemo(() => toHomeFeed(data), [data]);
  const retry = useCallback(() => void mutate(), [mutate]);
  return { ...feed, isLoading: isLoading && !data, error: data ? null : (error ?? null), retry };
}

const INCLUDE_SERVICES = { includeServices: "true" } as const;

/**
 * The grouped price list of one branch. It waits for both the categories
 * (with embedded `services[]`) and the flat service list, so a group never
 * jumps when the second response lands. If the categories fail, the services
 * become one group; if the services fail, the categories' embedded services
 * are used. `error` is set only when nothing could be shown.
 */
export function useServiceMenu(branchId: string | null): Async & { groups: ReadonlyArray<ServiceGroup> } {
  const locale = useSiteLocale();
  const categories = useBranchServiceCategories(branchId, INCLUDE_SERVICES);
  const services = useBranchServices(branchId);

  const groups = useMemo(() => {
    if (!branchId) return [];
    const list = listItems(services.data)
      .map((raw) => toSiteService(raw, locale))
      .filter(notNull);
    // The public service payload has no branchId; it is the branch we asked for.
    const withBranch = (service: SiteService): SiteService =>
      service.branchId ? service : { ...service, branchId };
    return groupServices(listItems(categories.data), list, locale).map((group) => ({
      ...group,
      services: group.services.map(withBranch),
    }));
  }, [branchId, categories.data, services.data, locale]);

  const pending = (hook: { data?: unknown; error?: unknown; isLoading: boolean }) =>
    hook.isLoading && !hook.data && !hook.error;
  const isLoading = Boolean(branchId) && (pending(categories) || pending(services));
  const error = !isLoading && groups.length === 0 ? (services.error ?? categories.error ?? null) : null;

  const { mutate: mutateCategories } = categories;
  const { mutate: mutateServices } = services;
  const retry = useCallback(() => {
    void mutateCategories();
    void mutateServices();
  }, [mutateCategories, mutateServices]);

  return { groups, isLoading, error, retry };
}

type Facets = { styles: ReadonlyArray<string>; nailLengths: ReadonlyArray<string> };

const facetValues = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0)
    : [];

export function useDesignGallery(filter?: { style?: string; nailLength?: string }): Async & {
  designs: ReadonlyArray<SiteDesign>;
  facets: Facets;
} {
  const locale = useSiteLocale();
  const style = filter?.style;
  const nailLength = filter?.nailLength;
  const query = useMemo(() => {
    const next: Record<string, string | number> = { limit: 100 };
    if (style) next.style = style;
    if (nailLength) next.nailLength = nailLength;
    return next;
  }, [style, nailLength]);

  const { data, error, isLoading, mutate } = useNailDesigns(query);
  const designs = useMemo(
    () =>
      listItems(data)
        .map((raw) => toSiteDesign(raw, locale))
        .filter((design): design is SiteDesign => design !== null && design.imageUrl !== null),
    [data, locale],
  );
  const facets = useMemo<Facets>(() => {
    const raw = (data as { facets?: { styles?: unknown; nailLengths?: unknown } } | undefined)?.facets;
    return { styles: facetValues(raw?.styles), nailLengths: facetValues(raw?.nailLengths) };
  }, [data]);
  const retry = useCallback(() => void mutate(), [mutate]);
  return { designs, facets, isLoading: isLoading && !data, error: data ? null : (error ?? null), retry };
}

/** A 404 sets `notFound` and leaves `error` null, so the view shows its "no longer shown" state. */
export function useDesign(designId: string | null): Async & { design: SiteDesign | null; notFound: boolean } {
  const locale = useSiteLocale();
  const { data, error, isLoading, mutate } = useNailDesign(designId);
  const design = useMemo(() => (data ? toSiteDesign(data, locale) : null), [data, locale]);
  const notFound = !data && error instanceof ApiClientError && error.status === 404;
  const retry = useCallback(() => void mutate(), [mutate]);
  return {
    design,
    notFound,
    isLoading: Boolean(designId) && isLoading && !data,
    error: data || notFound ? null : (error ?? null),
    retry,
  };
}

export function useReviews(limit = 3): Async & { reviews: ReadonlyArray<SiteReview> } {
  const { data, error, isLoading, mutate } = usePublicReviews({ limit });
  const reviews = useMemo(
    () => listItems(data).map((raw, index) => toSiteReview(raw, index)).filter(notNull),
    [data],
  );
  const retry = useCallback(() => void mutate(), [mutate]);
  return { reviews, isLoading: isLoading && !data, error: data ? null : (error ?? null), retry };
}

export function usePromotions(): Async & { promotions: ReadonlyArray<SitePromotion> } {
  const locale = useSiteLocale();
  const { data, error, isLoading, mutate } = usePublicPromotions();
  const promotions = useMemo(
    () => listItems(data).map((raw) => toSitePromotion(raw, locale)).filter(notNull),
    [data, locale],
  );
  const retry = useCallback(() => void mutate(), [mutate]);
  return { promotions, isLoading: isLoading && !data, error: data ? null : (error ?? null), retry };
}
