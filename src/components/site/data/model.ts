import { toNailDesignCard } from "@/service/catalog/nail-design";
import type { NailDesign } from "@/service/catalog/types";

/**
 * Pure adapters from the public API to the shapes the customer site draws.
 *
 * The shared frontend types in `src/service` do not match what the backend
 * really returns (design.md section 0.2), so every mapper here reads `unknown`
 * defensively: a field it cannot read is dropped, never shown as `undefined`,
 * `NaN` or a raw code.
 */

/** design.md A-1: the city every page names. One edit changes it everywhere. */
export const SITE_CITY = "Fukuoka";

export type SiteSale = { readonly price: number; readonly endsAt: string | null };
export type SiteBranch = {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly timezone: string;
  readonly phone: string | null;
  readonly accessNote: string | null;
  readonly imageUrl: string | null;
};
export type SiteHours = { readonly open: string; readonly close: string; readonly lastBooking: string | null };
export type SiteSalon = {
  readonly hours: SiteHours | null;
  /** Vietnamese labels, unknown codes dropped. */
  readonly amenities: ReadonlyArray<string>;
  readonly payments: ReadonlyArray<string>;
};
export type SiteService = {
  readonly id: string;
  readonly branchId: string;
  readonly name: string;
  readonly price: number;
  readonly durationMinutes: number;
  readonly warrantyDays: number;
  readonly highlights: ReadonlyArray<string>;
  readonly imageUrl: string | null;
  readonly sale: SiteSale | null;
};
export type ServiceGroup = { readonly id: string; readonly name: string; readonly services: ReadonlyArray<SiteService> };
export type SiteDesign = {
  readonly id: string;
  /** "Mẫu 29" for a purely numeric name. */
  readonly displayName: string;
  readonly imageUrl: string | null;
  readonly images: ReadonlyArray<string>;
  readonly price: number | null;
  readonly sale: SiteSale | null;
  readonly relatedService: SiteService | null;
};
export type SiteReview = {
  readonly key: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly rating: number;
  readonly comment: string;
  readonly reply: string | null;
  readonly createdAt: string;
};
export type SitePromotion = { readonly id: string; readonly title: string; readonly validTo: string | null };
export type SiteNotice = { readonly id: string; readonly title: string };
export type SiteBanner = { readonly id: string; readonly imageUrl: string; readonly alt: string };

/** Label of the group that collects services no category claims. */
export const OTHER_GROUP_NAME = "Dịch vụ khác";
const OTHER_GROUP_ID = "other";
const DEFAULT_BANNER_ALT = "Mẫu nail tại YABAI";

// ---- readers -----------------------------------------------------------------

type Raw = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const firstText = (...values: ReadonlyArray<unknown>): string | null => {
  for (const value of values) {
    const found = text(value);
    if (found) return found;
  }
  return null;
};

const wholeAmount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;

const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((item): item is string => item !== null) : [];

/**
 * A list response as an array. The request layer presents a bare array as
 * `{ items }`, but an adapter must not depend on that: it accepts both.
 */
export function listItems(value: unknown): ReadonlyArray<unknown> {
  if (Array.isArray(value)) return value;
  if (isRecord(value) && Array.isArray(value.items)) return value.items;
  return [];
}

const toSale = (value: unknown): SiteSale | null => {
  if (!isRecord(value)) return null;
  const price = wholeAmount(value.price);
  if (price === null) return null;
  return { price, endsAt: text(value.endsAt) };
};

// ---- mappers -----------------------------------------------------------------

export function toSiteBranch(raw: unknown): SiteBranch | null {
  if (!isRecord(raw) || raw.active === false) return null;
  const id = text(raw.id);
  const name = text(raw.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    address: text(raw.address) ?? "",
    timezone: text(raw.timezone) ?? "",
    phone: text(raw.phone),
    accessNote: text(raw.accessNote),
    imageUrl: text(raw.imageUrl),
  };
}

/**
 * By name in code-point order: the backend's `ORDER BY name` and the order
 * booking step 1 shows, so every page defaults to the same branch (博多店
 * today). Not `localeCompare("ja")`, which puts 天神店 first (review R-2).
 */
export function sortBranches(list: ReadonlyArray<SiteBranch>): SiteBranch[] {
  return [...list].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const AMENITY_LABELS: Readonly<Record<string, string>> = {
  WIFI: "Wi-Fi",
  REFRESHMENTS: "Đồ uống",
  PHONE_CHARGING: "Sạc điện thoại",
  LUGGAGE_STORAGE: "Gửi hành lý",
};

const PAYMENT_LABELS: Readonly<Record<string, string>> = {
  CASH: "Tiền mặt",
  PAYPAY: "PayPay",
  VISA: "Visa",
  MASTERCARD: "Mastercard",
  JCB: "JCB",
  AMEX: "American Express",
};

export function amenityLabel(code: string): string | null {
  return AMENITY_LABELS[code.trim().toUpperCase()] ?? null;
}

export function paymentLabel(code: string): string | null {
  return PAYMENT_LABELS[code.trim().toUpperCase()] ?? null;
}

const labels = (value: unknown, label: (code: string) => string | null): string[] => {
  const seen = new Set<string>();
  for (const code of texts(value)) {
    const found = label(code);
    if (found) seen.add(found);
  }
  return [...seen];
};

/** Reads `home.salon.{openingHours, amenities, paymentMethods}` from `/customer-home`. */
export function toSiteSalon(home: unknown): SiteSalon | null {
  if (!isRecord(home) || !isRecord(home.salon)) return null;
  const salon = home.salon;
  const hoursRaw = isRecord(salon.openingHours) ? salon.openingHours : null;
  const open = hoursRaw ? text(hoursRaw.openTime) : null;
  const close = hoursRaw ? text(hoursRaw.closeTime) : null;
  return {
    hours: open && close ? { open, close, lastBooking: hoursRaw ? text(hoursRaw.lastBookingTime) : null } : null,
    amenities: labels(salon.amenities, amenityLabel),
    payments: labels(salon.paymentMethods, paymentLabel),
  };
}

/**
 * The public service payload does not carry `branchId`; the menu hook fills it
 * from the branch it asked for, so this leaves it empty when absent.
 */
export function toSiteService(raw: unknown): SiteService | null {
  if (!isRecord(raw) || raw.active === false) return null;
  const id = text(raw.id);
  const name = firstText(raw.localizedName, raw.name, raw.nameJa);
  const price = wholeAmount(raw.price);
  if (!id || !name || price === null) return null;
  const duration = wholeAmount(raw.durationMinutes);
  const warranty = wholeAmount(raw.warrantyDays);
  return {
    id,
    branchId: text(raw.branchId) ?? "",
    name,
    price,
    durationMinutes: duration ?? 0,
    warrantyDays: warranty ?? 0,
    highlights: texts(raw.highlights),
    imageUrl: text(raw.imageUrl),
    sale: toSale(raw.sale),
  };
}

const sortOrderOf = (category: Raw): number =>
  typeof category.sortOrder === "number" && Number.isFinite(category.sortOrder)
    ? category.sortOrder
    : Number.POSITIVE_INFINITY;

/**
 * Groups services by category. Category ids do not join to
 * `service.categoryId` in production, so membership comes only from each
 * category's embedded `services[]` (`?includeServices=true`) or its
 * `serviceIds`. Groups follow `sortOrder`; services keep the API order
 * (design.md A-4). Empty groups are dropped and unclaimed services go last,
 * under "Dịch vụ khác".
 */
export function groupServices(
  categories: ReadonlyArray<unknown>,
  services: ReadonlyArray<SiteService>,
): ServiceGroup[] {
  const byId = new Map(services.map((service) => [service.id, service]));
  const claimed = new Set<string>();
  const groups: ServiceGroup[] = [];

  const ordered = categories
    .filter(isRecord)
    .map((category, index) => ({ category, index }))
    .sort((a, b) => sortOrderOf(a.category) - sortOrderOf(b.category) || a.index - b.index);

  for (const { category, index } of ordered) {
    const members: SiteService[] = [];
    const take = (service: SiteService | null | undefined) => {
      if (!service || claimed.has(service.id)) return;
      claimed.add(service.id);
      members.push(service);
    };
    for (const raw of Array.isArray(category.services) ? category.services : []) {
      const embedded = toSiteService(raw);
      // Prefer the branch list's copy: it is the one the booking links use.
      take(embedded ? (byId.get(embedded.id) ?? embedded) : null);
    }
    for (const id of texts(category.serviceIds)) take(byId.get(id));
    const name = firstText(category.localizedName, category.nameVi, category.name, category.nameJa);
    if (members.length && name) {
      groups.push({ id: text(category.id) ?? `category-${index}`, name, services: members });
    }
  }

  const rest = services.filter((service) => !claimed.has(service.id));
  if (rest.length) groups.push({ id: OTHER_GROUP_ID, name: OTHER_GROUP_NAME, services: rest });
  return groups;
}

/** "29" for "Mẫu 29" (a numbered design), else the name as it is. */
const designWord = (displayName: string): string => /^Mẫu\s+(.+)$/.exec(displayName)?.[1] ?? displayName;

/** The link label for a design, everywhere: "Xem mẫu 29", never "Xem mẫu Mẫu 29" (review R-8). */
export function designLinkLabel(displayName: string): string {
  return `Xem mẫu ${designWord(displayName)}`;
}

/** The alt text for a design photo, everywhere: "Mẫu nail 29", never "Mẫu nail Mẫu 29" (review R-8). */
export function designAlt(displayName: string): string {
  return `Mẫu nail ${designWord(displayName)}`;
}

/** Same name, image and price rules as the existing design card (`toNailDesignCard`). */
export function toSiteDesign(raw: unknown): SiteDesign | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  if (!id) return null;
  const card = toNailDesignCard({ ...raw, id } as NailDesign);
  const images = texts(raw.images);
  return {
    id,
    displayName: /^\d+$/.test(card.name) ? `Mẫu ${card.name}` : card.name,
    imageUrl: card.imageUrl,
    images: images.length ? images : card.imageUrl ? [card.imageUrl] : [],
    price: card.indicativePrice,
    sale: toSale(raw.sale),
    relatedService: toSiteService(raw.relatedService),
  };
}

/** Public reviews carry no id: the key is `createdAt` plus the list index. */
export function toSiteReview(raw: unknown, index: number): SiteReview | null {
  if (!isRecord(raw)) return null;
  const name = firstText(raw.displayName, raw.customerName);
  const createdAt = text(raw.createdAt);
  const rating = typeof raw.rating === "number" && Number.isFinite(raw.rating) ? raw.rating : null;
  if (!name || !createdAt || rating === null || rating < 0 || rating > 5) return null;
  return {
    key: `${createdAt}-${index}`,
    name,
    avatarUrl: text(raw.avatarUrl),
    rating,
    comment: firstText(raw.comment, raw.content) ?? "",
    reply: text(raw.managerReply),
    createdAt,
  };
}

export function toSitePromotion(raw: unknown): SitePromotion | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const title = firstText(raw.title, raw.localizedName);
  if (!id || !title) return null;
  return { id, title, validTo: firstText(raw.validTo, raw.endsAt) };
}

const bannerAlt = (title: string | null): string =>
  title && title.length >= 4 && title.toLowerCase() !== "nail" ? title : DEFAULT_BANNER_ALT;

/** `heroBanners[]` and `announcements[]` from `/customer-home`. A banner's `link` is ignored (A-9). */
export function toHomeFeed(home: unknown): { banners: SiteBanner[]; notices: SiteNotice[] } {
  if (!isRecord(home)) return { banners: [], notices: [] };
  const banners: SiteBanner[] = [];
  listItems(home.heroBanners).forEach((raw, index) => {
    if (!isRecord(raw)) return;
    const imageUrl = text(raw.imageUrl);
    if (!imageUrl) return;
    banners.push({ id: text(raw.id) ?? `banner-${index}`, imageUrl, alt: bannerAlt(text(raw.title)) });
  });
  const notices: SiteNotice[] = [];
  listItems(home.announcements).forEach((raw, index) => {
    if (!isRecord(raw)) return;
    const title = firstText(raw.title, raw.localizedTitle);
    if (title) notices.push({ id: text(raw.id) ?? `notice-${index}`, title });
  });
  return { banners, notices };
}

// ---- formatting --------------------------------------------------------------

const JAPANESE = /[　-〿぀-ゟ゠-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/;

/** "ja" when the text holds kana, CJK ideographs or full-width forms. */
export function textLang(value: string): "ja" | undefined {
  return JAPANESE.test(value) ? "ja" : undefined;
}

export function mapsHref(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

/** "tel:" plus the digits, keeping a leading "+". */
export function telHref(phone: string): string {
  const trimmed = phone.trim();
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${trimmed.replace(/\D/g, "")}`;
}

/** "180 phút". An unreadable or zero duration gives "" so nothing prints "0 phút". */
export function formatDuration(minutes: number): string {
  return Number.isFinite(minutes) && minutes > 0 ? `${Math.round(minutes)} phút` : "";
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tokyo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** dd/MM/yyyy in Asia/Tokyo. An unreadable date gives "". */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormatter.format(date);
}

/** "A", "A và B", "A, B và C". */
export function joinNames(names: ReadonlyArray<string>): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`;
}

/**
 * Up to `count` items whose photo URL is neither missing nor in `used`.
 * Adds every picked URL to `used`, so successive calls across one page never
 * show a photograph twice.
 */
export function pickDistinct<T>(
  items: ReadonlyArray<T>,
  urlOf: (item: T) => string | null,
  used: Set<string>,
  count: number,
): T[] {
  const picked: T[] = [];
  for (const item of items) {
    if (picked.length >= count) break;
    const url = urlOf(item);
    if (!url || used.has(url)) continue;
    used.add(url);
    picked.push(item);
  }
  return picked;
}
