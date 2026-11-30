/**
 * Test fixtures for the home page, shaped like the production data
 * (design.md section 0.1). Used by home-model.test.ts and component.test.tsx.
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

import type { HomeInputs, HomeSource } from "./home-model";

export const MEDIA = "https://api.example.test/api/v1/media";
export const TAIL =
  "Chọn mẫu, chọn kỹ thuật viên và giờ hẹn, đặt lịch trực tuyến không cần tài khoản.";

export const ready = <T>(data: T): HomeSource<T> => ({ data, isLoading: false, error: undefined });
export const loading = <T>(data: T): HomeSource<T> => ({ data, isLoading: true, error: undefined });
export const failed = <T>(data: T): HomeSource<T> => ({ data, isLoading: false, error: new Error("boom") });

export const branch = (id: string, name: string, imageUrl: string | null = null): SiteBranch => ({
  id,
  name,
  address: `${name} の住所`,
  timezone: "Asia/Tokyo",
  phone: "050-6872-5942",
  accessNote: "駅から徒歩3分",
  imageUrl,
});

export const HAKATA = branch("bee49259", "博多店");
export const TENJIN = branch("a4079696", "天神店");

export const salon: SiteSalon = {
  hours: { open: "09:00", close: "23:00", lastBooking: "22:00" },
  amenities: ["Wi-Fi"],
  payments: ["Tiền mặt"],
};

export const design = (n: number, price: number | null = 7980 + n * 100): SiteDesign => ({
  id: `design-${n}`,
  displayName: `Mẫu ${n}`,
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
  alt: "Mẫu nail tại YABAI",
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

/** Production today: 2 branches, 1 banner, 30 designs, 15 services, 0 reviews/promotions/announcements. */
export const today = (overrides: Partial<HomeInputs> = {}): HomeInputs => ({
  branches: ready([TENJIN, HAKATA]),
  salons: { [HAKATA.id]: salon, [TENJIN.id]: salon },
  feed: ready({ banners: [banner(1)], notices: [] }),
  designs: ready(designs(30)),
  menu: ready([
    group("empty", []),
    group("main", Array.from({ length: 10 }, (_, index) => service(index + 1))),
    // The add-on price list, stored as a ¥200 service (design.md A-8).
    group("extra", [service(20, { price: 200, durationMinutes: 1, warrantyDays: 0, imageUrl: null })]),
  ]),
  reviews: ready([]),
  promotions: ready([]),
  ...overrides,
});
