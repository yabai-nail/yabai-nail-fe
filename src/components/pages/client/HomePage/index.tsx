"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import {
  sortBranches,
  useDesignGallery,
  useHomeFeed,
  usePromotions,
  useReviews,
  useSalon,
  useServiceMenu,
  useSiteBranches,
} from "@/components/site/data";

import { _HomePage } from "./component";
import { REVIEW_CARDS, buildHomeModel } from "./home-model";

/** The home page, wired to the public data adapters. */
export const HomePage = () => {
  const locale = useSiteLocale();
  const common = useTranslations("site.common");
  const t = useTranslations("site.home");
  const branches = useSiteBranches();
  const sorted = useMemo(() => sortBranches(branches.branches), [branches.branches]);
  // The visit section shows at most 2 branches (VISIT_BRANCHES): one salon
  // query per slot keeps the hook order fixed.
  const first = useSalon(sorted[0]?.id ?? null);
  const second = useSalon(sorted[1]?.id ?? null);
  const feed = useHomeFeed();
  const designs = useDesignGallery();
  // The first branch by name is the home default (design.md A-3).
  const menu = useServiceMenu(sorted[0]?.id ?? null);
  const reviews = useReviews(REVIEW_CARDS);
  const promotions = usePromotions();

  const model = buildHomeModel({
    branches: { data: branches.branches, isLoading: branches.isLoading, error: branches.error },
    salons: {
      ...(sorted[0] ? { [sorted[0].id]: first.error ? null : first.salon } : {}),
      ...(sorted[1] ? { [sorted[1].id]: second.error ? null : second.salon } : {}),
    },
    feed: {
      data: { banners: feed.banners, notices: feed.notices },
      isLoading: feed.isLoading,
      error: feed.error,
    },
    designs: { data: designs.designs, isLoading: designs.isLoading, error: designs.error },
    menu: { data: menu.groups, isLoading: menu.isLoading, error: menu.error },
    reviews: { data: reviews.reviews, isLoading: reviews.isLoading, error: reviews.error },
    promotions: {
      data: promotions.promotions,
      isLoading: promotions.isLoading,
      error: promotions.error,
    },
    locale,
    common,
    t,
  });

  return (
    <_HomePage
      model={model}
      onRetryBranches={branches.retry}
      onRetryPrices={() => {
        branches.retry();
        menu.retry();
      }}
    />
  );
};

export { _HomePage };
export type { HomePageProps } from "./component";

export const meta = { world: "connected", domain: "home" } as const;
