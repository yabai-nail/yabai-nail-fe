/**
 * Test fixtures for the home page, shaped like the production data
 * (design.md section 0.1, the live GETs of 2026-11-30). Used by
 * home-model.test.ts and component.test.tsx only: not a module path app code
 * imports (review R-11).
 */
import type {
  ServiceGroup,
  SiteBanner,
  SiteBranch,
  SiteDesign,
  SiteReview,
  SiteSalon,
  SiteService,
} from "@/components/site/data";

import type { SiteLocale } from "@/i18n/site/routing";
import { createSiteTranslator } from "@/i18n/site/translator";

import type { HomeCopy, HomeInputs, HomeSource } from "./home-model";

/** The locale, site.common and site.home translators the home page passes to buildHomeModel. */
export const copyFor = (locale: SiteLocale): HomeCopy => ({
  locale,
  common: createSiteTranslator(locale, "site.common"),
  t: createSiteTranslator(locale, "site.home"),
});

const VI = copyFor("vi");
export const common = VI.common;
export const vi = VI;

export const MEDIA = "https://api.example.test/api/v1/media";
export const TAIL =
  // No "no account" claim in the hero: booking verifies the phone by SMS (owner ruling, 2026-11-30).
  "Chọn mẫu, chọn kỹ thuật viên và giờ hẹn, đặt lịch trực tuyến.";

export const ready = <T>(data: T): HomeSource<T> => ({ data, isLoading: false, error: undefined });
export const loading = <T>(data: T): HomeSource<T> => ({ data, isLoading: true, error: undefined });
export const failed = <T>(data: T): HomeSource<T> => ({ data, isLoading: false, error: new Error("boom") });

export const branch = (id: string, name: string, imageUrl: string | null = null): SiteBranch => ({
  id,
  name,
  address: `${name} の住所`,
  timezone: "Asia/Tokyo",
  phone: "050-6872-5942",
  // "博多店" → "博多駅から徒歩3分", as the API gives it.
  accessNote: `${name.replace(/店$/, "")}駅から徒歩3分`,
  imageUrl,
});

export const HAKATA = branch("bee49259", "博多店");
export const TENJIN = branch("a4079696", "天神店");

const PAYMENTS: SiteSalon["payments"] = ["CASH", "PAYPAY", "VISA", "MASTERCARD"];

export const salon: SiteSalon = {
  hours: { open: "09:00", close: "23:00", lastBooking: "22:00" },
  amenities: ["WIFI"],
  payments: PAYMENTS,
};

export const tenjinSalon: SiteSalon = {
  hours: { open: "10:00", close: "20:00", lastBooking: "19:00" },
  amenities: ["WIFI"],
  payments: PAYMENTS,
};

export const design = (n: number, price: number | null = 7980 + n * 100): SiteDesign => ({
  id: `design-${n}`,
  title: null,
  number: String(n),
  imageUrl: `${MEDIA}/design-${n}/public-content`,
  images: [`${MEDIA}/design-${n}/public-content`],
  price,
  sale: null,
  relatedService: null,
});

export const designs = (count: number): SiteDesign[] =>
  Array.from({ length: count }, (_, index) => design(index + 1));

export const banner = (n: number, imageUrl = `${MEDIA}/banner-${n}/public-content`): SiteBanner => ({
  id: `banner-${n}`,
  imageUrl,
  // The production banner title is not a meaningful alt: the adapter gives null, the page prints common.bannerAlt.
  alt: null,
});

export const service = (
  n: number,
  options: {
    price?: number;
    imageUrl?: string | null;
    warrantyDays?: number;
    durationMinutes?: number;
  } = {},
): SiteService => ({
  id: `service-${n}`,
  branchId: HAKATA.id,
  name: `💝【人気No.${n}】長さ出し10本★マグネット`,
  price: options.price ?? 6980 + n * 1000,
  durationMinutes: options.durationMinutes ?? 120,
  warrantyDays: options.warrantyDays ?? 7,
  highlights: ["パーツ4個無料"],
  imageUrl: options.imageUrl === undefined ? `${MEDIA}/service-${n}/public-content` : options.imageUrl,
  sale: null,
});

export const group = (id: string, services: SiteService[]): ServiceGroup => ({
  id,
  name: `カテゴリ ${id}`,
  services,
});

export const review = (n: number): SiteReview => ({
  key: `2026-11-0${n}-${n}`,
  name: `Khách ${n}`,
  avatarUrl: null,
  rating: 5,
  comment: "Rất đẹp.",
  reply: null,
  createdAt: `2026-11-0${n}T10:00:00.000Z`,
});

/**
 * The ten nail sets in the API order, with their real prices and durations
 * (the cheapest, ¥7,480, is tenth).
 */
export const SET_PRICES = [10480, 9980, 12980, 8980, 8680, 8180, 7980, 8680, 11980, 7480];
const SET_MINUTES = [180, 180, 210, 180, 180, 150, 160, 180, 180, 160];
export const sets = (): SiteService[] =>
  SET_PRICES.map((price, index) =>
    service(index + 1, { price, durationMinutes: SET_MINUTES[index], warrantyDays: 7 }),
  );

/** The four removal-only rows: no warranty, 30–40 minutes. */
export const removals = (): SiteService[] =>
  [2500, 3000, 3500, 4500].map((price, index) =>
    service(30 + index, { price, durationMinutes: index < 2 ? 40 : 30, warrantyDays: 0 }),
  );

/** Production today: 2 branches, 1 banner, 30 designs, 10 sets + 4 removals + the add-on sheet, 0 reviews/promotions/announcements. */
export const today = (overrides: Partial<HomeInputs> = {}): HomeInputs => ({
  branches: ready([TENJIN, HAKATA]),
  salons: { [HAKATA.id]: salon, [TENJIN.id]: tenjinSalon },
  feed: ready({ banners: [banner(1)], notices: [] }),
  designs: ready(designs(30)),
  menu: ready([
    group("empty", []),
    group("main", sets()),
    group("off", removals()),
    // The add-on price list, stored as a ¥200 service (design.md A-8).
    group("extra", [service(20, { price: 200, durationMinutes: 1, warrantyDays: 0, imageUrl: null })]),
  ]),
  reviews: ready([]),
  promotions: ready([]),
  ...VI,
  ...overrides,
});
