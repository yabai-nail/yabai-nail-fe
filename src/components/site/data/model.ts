import type { Translator } from "@/i18n/config";
import type { SiteLocale } from "@/i18n/site/routing";

/**
 * Pure adapters from the public API to the shapes the customer site draws.
 *
 * The shared frontend types in `src/service` do not match what the backend
 * really returns (design.md section 0.2), so every mapper here reads `unknown`
 * defensively: a field it cannot read is dropped, never shown as `undefined`,
 * `NaN` or a raw code.
 *
 * The adapters hold no copy (site-i18n plan section 4). They take the page
 * locale, pick the API's name fields through a fixed chain per locale, and
 * return a code or null where a label is needed; the caller resolves it
 * through the site.common catalogue.
 */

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

/** The amenity codes the site labels (site.common.amenity.<CODE>); others are dropped. */
export const AMENITY_CODES = ["WIFI", "REFRESHMENTS", "PHONE_CHARGING", "LUGGAGE_STORAGE"] as const;
export type AmenityCode = (typeof AMENITY_CODES)[number];
/** The payment codes the site labels (site.common.payment.<CODE>); others are dropped. */
export const PAYMENT_CODES = ["CASH", "PAYPAY", "VISA", "MASTERCARD", "JCB", "AMEX"] as const;
export type PaymentCode = (typeof PAYMENT_CODES)[number];

export type SiteSalon = {
  readonly hours: SiteHours | null;
  /** Known codes in API order, unknown codes dropped. Label: t(`amenity.${code}`) over site.common. */
  readonly amenities: ReadonlyArray<AmenityCode>;
  /** Known codes in API order, unknown codes dropped. Label: t(`payment.${code}`) over site.common. */
  readonly payments: ReadonlyArray<PaymentCode>;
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
/** `name` is null for the group of services no category claims: print site.common.otherGroup. */
export type ServiceGroup = { readonly id: string; readonly name: string | null; readonly services: ReadonlyArray<SiteService> };
export type SiteDesign = {
  readonly id: string;
  /** The picked API name; null when it is purely numeric or missing. Draw it with designLabel(). */
  readonly title: string | null;
  /** "29" for a purely numeric API name, else null. */
  readonly number: string | null;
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
/** `alt` is null when the API title is not a meaningful alt: print site.common.bannerAlt. */
export type SiteBanner = { readonly id: string; readonly imageUrl: string; readonly alt: string | null };

const OTHER_GROUP_ID = "other";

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

/** The first non-empty trimmed string of the locale's chain, else null. */
export function pickLocalized(
  locale: SiteLocale,
  chains: { readonly ja: ReadonlyArray<unknown>; readonly vi: ReadonlyArray<unknown> },
): string | null {
  return firstText(...chains[locale]);
}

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

/** Branch names, addresses and access notes are single-language API data, shown as given. */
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
 * The names are Japanese data, so the order is the same in both locales.
 */
export function sortBranches(list: ReadonlyArray<SiteBranch>): SiteBranch[] {
  return [...list].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const codesIn = <Code extends string>(value: unknown, known: ReadonlyArray<Code>): Code[] => {
  const seen = new Set<Code>();
  for (const raw of texts(value)) {
    const code = raw.toUpperCase() as Code;
    if (known.includes(code)) seen.add(code);
  }
  return [...seen];
};

/** The known amenity code for an API value ("wifi" -> "WIFI"), else null. */
export function amenityCode(value: string): AmenityCode | null {
  return codesIn([value], AMENITY_CODES)[0] ?? null;
}

/** The known payment code for an API value ("PayPay" -> "PAYPAY"), else null. */
export function paymentCode(value: string): PaymentCode | null {
  return codesIn([value], PAYMENT_CODES)[0] ?? null;
}

/** Reads `home.salon.{openingHours, amenities, paymentMethods}` from `/customer-home`. */
export function toSiteSalon(home: unknown): SiteSalon | null {
  if (!isRecord(home) || !isRecord(home.salon)) return null;
  const salon = home.salon;
  const hoursRaw = isRecord(salon.openingHours) ? salon.openingHours : null;
  const open = hoursRaw ? text(hoursRaw.openTime) : null;
  const close = hoursRaw ? text(hoursRaw.closeTime) : null;
  return {
    hours: open && close ? { open, close, lastBooking: hoursRaw ? text(hoursRaw.lastBookingTime) : null } : null,
    amenities: codesIn(salon.amenities, AMENITY_CODES),
    payments: codesIn(salon.paymentMethods, PAYMENT_CODES),
  };
}

/**
 * The public service payload does not carry `branchId`; the menu hook fills it
 * from the branch it asked for, so this leaves it empty when absent.
 * Name: ja nameJa -> name -> localizedName; vi localizedName -> name -> nameJa.
 */
export function toSiteService(raw: unknown, locale: SiteLocale): SiteService | null {
  if (!isRecord(raw) || raw.active === false) return null;
  const id = text(raw.id);
  const name = pickLocalized(locale, {
    ja: [raw.nameJa, raw.name, raw.localizedName],
    vi: [raw.localizedName, raw.name, raw.nameJa],
  });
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
 * (design.md A-4). Empty groups and groups with no readable name are
 * dropped; unclaimed services go last, in a group whose `name` is null
 * (the caller prints site.common.otherGroup, never a code).
 * Group name: ja nameJa -> name -> localizedName; vi localizedName -> nameVi -> name -> nameJa.
 */
export function groupServices(
  categories: ReadonlyArray<unknown>,
  services: ReadonlyArray<SiteService>,
  locale: SiteLocale,
): ServiceGroup[] {
  const byId = new Map(services.map((service) => [service.id, service]));
  const claimed = new Set<string>();
  const groups: ServiceGroup[] = [];

  const ordered = categories
    .filter(isRecord)
    .map((category, index) => ({ category, index }))
    .sort((a, b) => sortOrderOf(a.category) - sortOrderOf(b.category) || a.index - b.index);

  for (const { category, index } of ordered) {
    const name = pickLocalized(locale, {
      ja: [category.nameJa, category.name, category.localizedName],
      vi: [category.localizedName, category.nameVi, category.name, category.nameJa],
    });
    // A category with no readable name claims nothing: its services go to the leftover group.
    if (!name) continue;
    const members: SiteService[] = [];
    const take = (service: SiteService | null | undefined) => {
      if (!service || claimed.has(service.id)) return;
      claimed.add(service.id);
      members.push(service);
    };
    for (const raw of Array.isArray(category.services) ? category.services : []) {
      const embedded = toSiteService(raw, locale);
      // Prefer the branch list's copy: it is the one the booking links use.
      take(embedded ? (byId.get(embedded.id) ?? embedded) : null);
    }
    for (const id of texts(category.serviceIds)) take(byId.get(id));
    if (members.length) {
      groups.push({ id: text(category.id) ?? `category-${index}`, name, services: members });
    }
  }

  const rest = services.filter((service) => !claimed.has(service.id));
  if (rest.length) groups.push({ id: OTHER_GROUP_ID, name: null, services: rest });
  return groups;
}

// ---- design labels -------------------------------------------------------------

/**
 * A translator over `site.common` (useTranslations("site.common"), or
 * createSiteTranslator(locale, "site.common") in pure code and tests).
 */
export type CommonTranslator = Translator;

/** "Mẫu hoa" reads as "hoa" after a word that already says "Mẫu" (review R-8). */
const withoutDesignWord = (name: string): string => /^Mẫu\s+(.+)$/.exec(name)?.[1] ?? name;

/** The design's name: its title, "Mẫu 29" / "デザイン No.29", or "Mẫu nail YABAI" / "YABAIのネイルデザイン". */
export function designLabel(design: Pick<SiteDesign, "title" | "number">, t: CommonTranslator): string {
  if (design.number) return t("design.numbered", { number: design.number });
  return design.title ?? t("design.unnamed");
}

/** The link label for a design, everywhere: "Xem mẫu 29" / "ネイルデザイン No.29を見る" (review R-8). */
export function designLinkLabel(design: Pick<SiteDesign, "title" | "number">, t: CommonTranslator): string {
  if (design.number) return t("design.linkNumbered", { number: design.number });
  return t("design.link", { name: withoutDesignWord(design.title ?? t("design.unnamed")) });
}

/** The alt text for a design photo, everywhere: "Mẫu nail 29" / "ネイルデザイン No.29" (review R-8). */
export function designAlt(design: Pick<SiteDesign, "title" | "number">, t: CommonTranslator): string {
  if (design.number) return t("design.altNumbered", { number: design.number });
  return t("design.alt", { name: withoutDesignWord(design.title ?? t("design.unnamed")) });
}

const designImage = (raw: Raw): string | null => firstText(raw.thumbnailUrl, Array.isArray(raw.images) ? raw.images[0] : null, raw.imageUrl);

const designPrice = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * Image and price follow the existing design card (`toNailDesignCard`); the
 * name does not take that card's Vietnamese fallback.
 * Name: ja nameJa -> nameVi -> title -> name; vi localizedName -> nameVi -> title -> name -> nameJa.
 */
export function toSiteDesign(raw: unknown, locale: SiteLocale): SiteDesign | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  if (!id) return null;
  const name = pickLocalized(locale, {
    ja: [raw.nameJa, raw.nameVi, raw.title, raw.name],
    vi: [raw.localizedName, raw.nameVi, raw.title, raw.name, raw.nameJa],
  });
  const imageUrl = designImage(raw);
  const images = texts(raw.images);
  return {
    id,
    title: name && !/^\d+$/.test(name) ? name : null,
    number: name && /^\d+$/.test(name) ? name : null,
    imageUrl,
    images: images.length ? images : imageUrl ? [imageUrl] : [],
    price: designPrice(raw.indicativePrice),
    sale: toSale(raw.sale),
    relatedService: toSiteService(raw.relatedService, locale),
  };
}

/** Public reviews carry no id: the key is `createdAt` plus the list index. Written by people: shown as given. */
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

/**
 * `GET /promotions` sends `title` / `localizedName` (the Vietnamese name) and
 * no `nameJa`; `customer-home.activePromotions` also sends `nameJa` and
 * `nameVi`. Title: ja nameJa -> nameVi -> title -> localizedName;
 * vi nameVi -> title -> localizedName -> nameJa. A Vietnamese title on a ja
 * page is tagged lang="vi" by DataText.
 */
export function toSitePromotion(raw: unknown, locale: SiteLocale): SitePromotion | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const title = pickLocalized(locale, {
    ja: [raw.nameJa, raw.nameVi, raw.title, raw.localizedName],
    vi: [raw.nameVi, raw.title, raw.localizedName, raw.nameJa],
  });
  if (!id || !title) return null;
  return { id, title, validTo: firstText(raw.validTo, raw.endsAt) };
}

const bannerAlt = (title: string | null): string | null =>
  title && title.length >= 4 && title.toLowerCase() !== "nail" ? title : null;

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

// ---- text helpers ------------------------------------------------------------

const JAPANESE = /[　-〿぀-ゟ゠-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/;
const VIETNAMESE =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/;

/** "ja" when the text holds kana, CJK ideographs or full-width forms; "vi" when it holds Vietnamese diacritics. */
export function textLang(value: string): "ja" | "vi" | undefined {
  if (JAPANESE.test(value)) return "ja";
  if (VIETNAMESE.test(value)) return "vi";
  return undefined;
}

/**
 * The lang attribute for API text on a page in `locale`: set only when the
 * text is in the other language (Japanese data on a vi page, Vietnamese data
 * on a ja page), so vi pages render exactly as before.
 */
export function dataLang(value: string, locale: SiteLocale): "ja" | "vi" | undefined {
  const lang = textLang(value);
  return lang && lang !== locale ? lang : undefined;
}

export function mapsHref(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

/** "tel:" plus the digits, keeping a leading "+". */
export function telHref(phone: string): string {
  const trimmed = phone.trim();
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${trimmed.replace(/\D/g, "")}`;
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
