import {
  designAlt,
  designLinkLabel,
  pickDistinct,
  sortBranches,
} from "@/components/site/data";
import { formatDuration, formatShortDate } from "@/components/site/format";
import type { Translator } from "@/i18n/config";
import type { SiteLocale } from "@/i18n/site/routing";
import type { SiteTranslator } from "@/i18n/site/translator";
import type {
  ServiceGroup,
  SiteBanner,
  SiteBranch,
  SiteDesign,
  SiteNotice,
  SitePromotion,
  SiteReview,
  SiteSale,
  SiteSalon,
  SiteService,
} from "@/components/site/data";

/**
 * The home page view model: the premium landing (round 2, critique §5).
 *
 * `buildHomeModel` is pure: it takes the adapter results and decides everything
 * the sections draw, including which photograph goes where and every fact the
 * page states. Photos are picked in one pass in page order (hero → collection →
 * prices → why), so no URL appears twice; only the price section's detail crop
 * shows its own photo a second time, by design. Every figure comes from the
 * data; a fact whose data is missing is left out, never guessed.
 */

/** One adapter result, reduced to what the model needs. */
export type HomeSource<T> = {
  readonly data: T;
  readonly isLoading: boolean;
  readonly error: unknown;
};

export type HomeInputs = {
  readonly branches: HomeSource<ReadonlyArray<SiteBranch>>;
  /** `useSalon` per branch id: undefined = loading, null = unavailable. */
  readonly salons: Readonly<Record<string, SiteSalon | null | undefined>>;
  readonly feed: HomeSource<{
    readonly banners: ReadonlyArray<SiteBanner>;
    readonly notices: ReadonlyArray<SiteNotice>;
  }>;
  readonly designs: HomeSource<ReadonlyArray<SiteDesign>>;
  /** `useServiceMenu(defaultBranch(branches))`. */
  readonly menu: HomeSource<ReadonlyArray<ServiceGroup>>;
  readonly reviews: HomeSource<ReadonlyArray<SiteReview>>;
  readonly promotions: HomeSource<ReadonlyArray<SitePromotion>>;
  /** The page locale (formatters, adapter picks). */
  readonly locale: SiteLocale;
  /** A translator over site.common: city, design labels, code labels, fallbacks. */
  readonly common: Translator;
  /** A translator over site.home: every word of the page. */
  readonly t: SiteTranslator;
};

/** What the copy needs: the page locale and its two translators. */
export type HomeCopy = Pick<HomeInputs, "locale" | "common" | "t">;

/**
 * A piece of mixed text. `data` pieces are API strings and must be drawn
 * through `DataText` (they may be in the other language); the others are our copy.
 */
export type TextPiece = { readonly text: string; readonly data?: true };

const DATA_MARK = "\u0001";
const LIST_MARK = "\u0002";

/**
 * One message as text pieces (plan section 3.2: one message per sentence).
 * `<name>…</name>` chunks become data pieces; an empty list tag
 * (`<names></names>`, `<stations></stations>`, `<methods></methods>`) is
 * replaced by `list`. Adjacent copy pieces are merged.
 */
export const messagePieces = (
  t: Pick<SiteTranslator, "markup">,
  key: string,
  values: Readonly<Record<string, string | number>> = {},
  list: ReadonlyArray<TextPiece> = [],
): TextPiece[] => {
  const wrap = (chunks: string) => `${DATA_MARK}${chunks}${DATA_MARK}`;
  const slot = () => LIST_MARK;
  const text = t.markup(key, { ...values, name: wrap, names: slot, stations: slot, methods: slot });
  const pieces: TextPiece[] = [];
  const push = (piece: TextPiece) => {
    if (!piece.text) return;
    const last = pieces[pieces.length - 1];
    if (last && !last.data && !piece.data) pieces[pieces.length - 1] = { text: last.text + piece.text };
    else pieces.push(piece);
  };
  text.split(DATA_MARK).forEach((part, index) => {
    if (index % 2 === 1) {
      push({ text: part, data: true });
      return;
    }
    part.split(LIST_MARK).forEach((plain, slotIndex) => {
      if (slotIndex > 0) list.forEach(push);
      push({ text: plain });
    });
  });
  return pieces;
};

/** API names joined the locale's way ("A và B" / "A、B"), each name a data piece. */
export const namePieces = (names: ReadonlyArray<string>, locale: SiteLocale): TextPiece[] =>
  new Intl.ListFormat(locale, { type: "conjunction" })
    .formatToParts(names)
    .map((part) => (part.type === "element" ? { text: part.value, data: true as const } : { text: part.value }));

/** Stations as pieces: "博多駅 · 天神駅" / "博多駅・天神駅" (each a data piece). */
export const stationPieces = (stations: ReadonlyArray<string>, separator: string): TextPiece[] =>
  stations.flatMap((station, index) => [
    ...(index > 0 ? [{ text: separator }] : []),
    { text: station, data: true as const },
  ]);

export type HomePhoto = {
  readonly key: string;
  readonly src: string;
  readonly alt: string;
  readonly href: string;
  readonly linkLabel: string;
};

/** A photo slot: undefined while the photos settle, null when none is left. */
export type PhotoSlot = HomePhoto | null | undefined;

/** The walk from the station, when every branch states it in its access note. */
export type Access = {
  readonly minutes: number;
  /** The stations as the data names them ("博多駅", "天神駅"). */
  readonly stations: ReadonlyArray<string>;
};

export type HeroModel = {
  /** loading: the photo frame reserved · photo: the hero photograph · statement: no photo at all. */
  readonly variant: "loading" | "photo" | "statement";
  readonly photo: HomePhoto | null;
  /** null while the branches load (a skeleton). */
  readonly subline: ReadonlyArray<TextPiece> | null;
  /** The still notice line above the h1, or null (nothing rendered). */
  readonly notice: ReadonlyArray<TextPiece> | null;
  /** The booking link, carrying the branch the price section shows (critique item 21). */
  readonly bookingHref: string;
};

/** One decision fact of the facts band (critique item 5). */
export type FactCell = {
  readonly key: "walk" | "hours" | "warranty" | "payments";
  readonly value: string;
  readonly label: ReadonlyArray<TextPiece>;
};

export type FactsModel =
  | { readonly status: "loading" | "hidden" }
  | { readonly status: "ready"; readonly cells: ReadonlyArray<FactCell> };

export type CollectionModel =
  | { readonly status: "loading" | "hidden" }
  | {
      readonly status: "ready";
      readonly photos: ReadonlyArray<HomePhoto>;
      readonly count: number;
      readonly minPrice: number | null;
      readonly maxPrice: number | null;
    };

export type WhyModel = {
  readonly photo: PhotoSlot;
  /** The longest warranty among the featured sets, or null (that pillar is left out). */
  readonly warrantyDays: number | null;
};

export type GuideModel = {
  readonly bookingHref: string;
  /** The shortest and longest duration of the featured sets, or null. */
  readonly duration: { readonly min: number; readonly max: number } | null;
};

export type VisitBranch = {
  readonly branch: SiteBranch;
  readonly salon: SiteSalon | null | undefined;
};

export type VisitModel =
  | { readonly status: "loading" | "error" | "empty" }
  | {
      readonly status: "ready";
      readonly branches: ReadonlyArray<VisitBranch>;
      readonly total: number;
      readonly linkLabel: string;
      /** The first branch's own photo, when the data has one (never a nail photo). */
      readonly photo: HomePhoto | null;
      /** The access type moment, drawn while there is no branch photo. */
      readonly access: Access | null;
    };

export type PriceRow = {
  readonly service: SiteService;
  readonly href: string;
  readonly ariaLabel: string;
};

export type PricesModel =
  | { readonly status: "loading" | "error" }
  | { readonly status: "empty"; readonly branch: SiteBranch | null }
  | {
      readonly status: "ready";
      readonly branch: SiteBranch;
      readonly groupName: string;
      /** The featured sets, cheapest first, so the lowest price is always listed. */
      readonly rows: ReadonlyArray<PriceRow>;
      /** One service photo; the section also shows a detail crop of it. */
      readonly photo: HomePhoto | null;
    };

export type ReviewsModel =
  | { readonly show: false }
  | { readonly show: true; readonly reviews: ReadonlyArray<SiteReview> };

export type PromotionsModel =
  | { readonly show: false }
  | { readonly show: true; readonly promotions: ReadonlyArray<SitePromotion> };

export type HomeModel = {
  readonly hero: HeroModel;
  readonly facts: FactsModel;
  readonly collection: CollectionModel;
  readonly prices: PricesModel;
  readonly why: WhyModel;
  readonly visit: VisitModel;
  readonly reviews: ReviewsModel;
  readonly promotions: PromotionsModel;
  readonly guide: GuideModel;
};

export const COLLECTION_PHOTOS = 5;
export const VISIT_BRANCHES = 2;
export const PRICE_ROWS = 6;
export const REVIEW_CARDS = 3;
export const PROMOTION_CARDS = 3;

/** The first branch: the home default, the same as booking's (review R-2). */
export const defaultBranch = (
  branches: ReadonlyArray<SiteBranch>,
): SiteBranch | null => sortBranches(branches)[0] ?? null;

export const bookingHref = (branchId: string, serviceId: string): string =>
  `/booking?branchId=${encodeURIComponent(branchId)}&serviceId=${encodeURIComponent(serviceId)}`;

/** Step 1 of booking, for the branch the page shows (critique item 21). */
export const bookingStartHref = (branchId: string | null): string =>
  branchId ? `/booking/services?branchId=${encodeURIComponent(branchId)}` : "/booking/services";

const designPhotoUrl = (design: SiteDesign): string | null =>
  design.imageUrl ?? design.images[0] ?? null;

/** The shared design labels (review R-8: one rule for home, the grid and the detail page). */
export { designAlt, designLinkLabel };

const designPhoto = (common: Translator) => (design: SiteDesign): HomePhoto | null => {
  const src = designPhotoUrl(design);
  if (!src) return null;
  return {
    key: `design-${design.id}`,
    src,
    alt: designAlt(design, common),
    href: `/designs/${encodeURIComponent(design.id)}`,
    linkLabel: designLinkLabel(design, common),
  };
};

const bannerPhoto = ({ common, t }: HomeCopy) => (banner: SiteBanner): HomePhoto => ({
  key: `banner-${banner.id}`,
  src: banner.imageUrl,
  alt: banner.alt ?? common("bannerAlt"),
  href: "/designs",
  linkLabel: t("links.allDesigns"),
});

const isReady = <T>(source: HomeSource<T>): boolean =>
  !source.isLoading && !source.error;

/**
 * The hero picks first, from banners and designs. Until both have settled,
 * every later design slot waits too, so a photo never jumps between sections.
 */
const photosSettling = (input: HomeInputs): boolean =>
  input.feed.isLoading || input.designs.isLoading;

const readyDesigns = (input: HomeInputs): ReadonlyArray<SiteDesign> =>
  input.designs.error ? [] : input.designs.data.filter((design) => designPhotoUrl(design) !== null);

const effectivePrice = (price: number, sale: SiteSale | null): number =>
  sale && sale.price < price ? sale.price : price;

/**
 * The featured sets: the first non-empty group of the menu, the nail sets the
 * price section lists. Every menu figure on the page comes from this one group
 * (review R-3), so the ¥200 add-on sheet and the removal-only rows never count.
 */
export const featuredGroup = (menu: HomeInputs["menu"]): ServiceGroup | null =>
  isReady(menu) ? (menu.data.find((group) => group.services.length > 0) ?? null) : null;

/** Cheapest first (sale price when lower), the API order breaking ties. */
export const sortedSets = (services: ReadonlyArray<SiteService>): SiteService[] =>
  services
    .map((service, index) => ({ service, index }))
    .sort(
      (a, b) =>
        effectivePrice(a.service.price, a.service.sale) - effectivePrice(b.service.price, b.service.sale) ||
        a.index - b.index,
    )
    .map(({ service }) => service);

/**
 * The walk from the station, from each branch's access note
 * ("博多駅から徒歩3分"). Null unless every branch states it with the same minutes.
 */
export const parseAccess = (branches: ReadonlyArray<SiteBranch>): Access | null => {
  if (branches.length === 0) return null;
  const parsed = branches.map((branch) =>
    branch.accessNote ? /^(.+?)から徒歩\s*([0-9０-９]+)\s*分/.exec(branch.accessNote.trim()) : null, // i18n-check: allow parses the API's Japanese access note, prints nothing
  );
  if (parsed.some((match) => match === null)) return null;
  const minutes = parsed.map((match) =>
    Number((match as RegExpExecArray)[2].replace(/[０-９]/g, (digit) => String(digit.charCodeAt(0) - 0xff10))),
  );
  if (minutes.some((value) => value !== minutes[0] || !Number.isFinite(value))) return null;
  return { minutes: minutes[0], stations: parsed.map((match) => (match as RegExpExecArray)[1]) };
};

/** The latest closing time among the branches whose hours are known. */
export const latestClose = (
  branches: ReadonlyArray<SiteBranch>,
  salons: HomeInputs["salons"],
): { readonly time: string; readonly branch: SiteBranch } | null => {
  let best: { time: string; branch: SiteBranch } | null = null;
  for (const branch of branches) {
    const hours = salons[branch.id]?.hours;
    if (hours && (!best || hours.close > best.time)) best = { time: hours.close, branch };
  }
  return best;
};

/** The hero sub-line for 0 (or unknown), 1, 2 and 3+ branches. */
export const heroSubline = (
  branches: ReadonlyArray<SiteBranch>,
  { locale, common, t }: HomeCopy,
): ReadonlyArray<TextPiece> => {
  const sorted = sortBranches(branches);
  if (sorted.length === 1) return messagePieces(t, "hero.subline.one", { branch: sorted[0].name });
  if (sorted.length === 2) {
    // The names stay separate pieces so each one gets its own lang attribute.
    const names = namePieces(sorted.map((branch) => branch.name), locale);
    return messagePieces(t, "hero.subline.two", { count: 2 }, names);
  }
  if (sorted.length >= 3) {
    return messagePieces(t, "hero.subline.many", { count: sorted.length, city: common("city") });
  }
  return messagePieces(t, "hero.subline.none");
};

/** The plain text of mixed pieces (tests, aria). */
export const piecesText = (pieces: ReadonlyArray<TextPiece>): string =>
  pieces.map((piece) => piece.text).join("");

/** First announcement, else first promotion; null while either is unknown. */
export const heroNotice = (
  feed: HomeInputs["feed"],
  promotions: HomeInputs["promotions"],
  { locale, t }: Pick<HomeCopy, "locale" | "t">,
): ReadonlyArray<TextPiece> | null => {
  if (feed.isLoading) return null;
  const announcement = feed.error ? undefined : feed.data.notices[0];
  if (announcement) return [{ text: announcement.title, data: true }];
  if (!isReady(promotions)) return null;
  const promotion = promotions.data[0];
  if (!promotion) return null;
  const until = promotion.validTo ? formatShortDate(promotion.validTo, locale) || null : null;
  return until
    ? messagePieces(t, "hero.notice.promotionUntil", { title: promotion.title, date: until })
    : messagePieces(t, "hero.notice.promotion", { title: promotion.title });
};

const readyBranches = (input: HomeInputs): ReadonlyArray<SiteBranch> =>
  isReady(input.branches) ? sortBranches(input.branches.data) : [];

const buildHero = (input: HomeInputs, used: Set<string>, booking: string): HeroModel => {
  const subline = input.branches.isLoading
    ? null
    : heroSubline(input.branches.error ? [] : input.branches.data, input);
  const notice = heroNotice(input.feed, input.promotions, input);
  const base = { subline, notice, bookingHref: booking };

  if (photosSettling(input)) return { variant: "loading", photo: null, ...base };

  const banners = input.feed.error ? [] : input.feed.data.banners;
  const candidates: HomePhoto[] = [
    ...banners.map(bannerPhoto(input)),
    ...readyDesigns(input)
      .map(designPhoto(input.common))
      .filter((photo): photo is HomePhoto => photo !== null),
  ];
  const [photo] = pickDistinct(candidates, (candidate) => candidate.src, used, 1);
  if (!photo) return { variant: "statement", photo: null, ...base };
  return { variant: "photo", photo, ...base };
};

/**
 * The facts band: the walk, the latest closing time, the warranty and the
 * payments, each from the data and left out when its data is missing.
 */
const buildFacts = (input: HomeInputs): FactsModel => {
  if (input.branches.isLoading || input.menu.isLoading) return { status: "loading" };
  const branches = readyBranches(input);
  if (branches.some((branch) => input.salons[branch.id] === undefined)) return { status: "loading" };

  const { t, locale } = input;
  const separator = t("separator");
  const cells: FactCell[] = [];
  const access = parseAccess(branches);
  if (access) {
    cells.push({
      key: "walk",
      value: formatDuration(access.minutes, locale),
      label: messagePieces(t, "facts.walk", {}, stationPieces(access.stations, separator)),
    });
  }
  const close = latestClose(branches, input.salons);
  if (close) {
    cells.push({
      key: "hours",
      value: close.time,
      label: messagePieces(t, "facts.hours", { branch: close.branch.name }),
    });
  }
  const warranty = maxWarranty(input);
  if (warranty !== null) {
    cells.push({
      key: "warranty",
      value: t("facts.warranty.value", { days: warranty }),
      label: [{ text: t("facts.warranty.label") }],
    });
  }
  // The band speaks for the whole salon: state only what every branch with known payments accepts.
  const known = branches
    .map((branch) => input.salons[branch.id]?.payments ?? [])
    .filter((list) => list.length > 0);
  const payments = known.length > 0 ? [...new Set(known[0])].filter((payment) => known.every((list) => list.includes(payment))) : [];
  if (payments.length > 0) {
    // Lead with PayPay when accepted: the distinctive one for Fukuoka visitors.
    const lead = payments.includes("PAYPAY") ? "PAYPAY" : payments[0];
    const rest = payments.filter((payment) => payment !== lead).map((code) => input.common(`payment.${code}`));
    cells.push({
      key: "payments",
      value: input.common(`payment.${lead}`),
      label: rest.length > 0 ? messagePieces(t, "facts.payments", {}, [{ text: rest.join(separator) }]) : [],
    });
  }
  return cells.length > 0 ? { status: "ready", cells } : { status: "hidden" };
};

const maxWarranty = (input: HomeInputs): number | null => {
  const days = (featuredGroup(input.menu)?.services ?? [])
    .map((service) => service.warrantyDays)
    .filter((value) => Number.isFinite(value) && value > 0);
  return days.length > 0 ? Math.max(...days) : null;
};

const buildCollection = (input: HomeInputs, used: Set<string>): CollectionModel => {
  if (photosSettling(input)) return { status: "loading" };
  const withPhoto = readyDesigns(input);
  if (withPhoto.length === 0) return { status: "hidden" };

  const photos = pickDistinct(withPhoto, designPhotoUrl, used, COLLECTION_PHOTOS)
    .map(designPhoto(input.common))
    .filter((photo): photo is HomePhoto => photo !== null);
  if (photos.length === 0) return { status: "hidden" };

  // The range comes from the designs' indicative prices only, never from a
  // service (the ¥200 add-on list is stored as a service, A-8).
  const prices = withPhoto
    .map((design) => (design.price === null ? null : effectivePrice(design.price, design.sale)))
    .filter((price): price is number => typeof price === "number" && Number.isFinite(price) && price > 0);

  return {
    status: "ready",
    photos,
    count: withPhoto.length,
    minPrice: prices.length > 0 ? Math.min(...prices) : null,
    maxPrice: prices.length > 0 ? Math.max(...prices) : null,
  };
};

const buildPrices = (input: HomeInputs, used: Set<string>): PricesModel => {
  const { branches, menu } = input;
  if (branches.isLoading) return { status: "loading" };
  if (branches.error) return { status: "error" };
  const branch = defaultBranch(branches.data);
  if (!branch) return { status: "empty", branch: null };
  if (menu.isLoading) return { status: "loading" };
  if (menu.error) return { status: "error" };

  const group = featuredGroup(menu);
  if (!group) return { status: "empty", branch };

  const rows = sortedSets(group.services)
    .slice(0, PRICE_ROWS)
    .map((service) => ({
      service,
      href: bookingHref(branch.id, service.id),
      ariaLabel: input.t("links.book", { service: service.name }),
    }));
  const [pictured] = pickDistinct(rows, (row) => row.service.imageUrl, used, 1);
  const photo: HomePhoto | null = pictured
    ? {
        key: `service-${pictured.service.id}`,
        src: pictured.service.imageUrl as string,
        alt: input.t("alt.service", { name: pictured.service.name }),
        href: pictured.href,
        linkLabel: pictured.ariaLabel,
      }
    : null;

  return { status: "ready", branch, groupName: group.name ?? input.common("otherGroup"), rows, photo };
};

const buildWhy = (input: HomeInputs, used: Set<string>): WhyModel => {
  let photo: PhotoSlot;
  if (photosSettling(input)) {
    photo = undefined;
  } else {
    const [design] = pickDistinct(readyDesigns(input), designPhotoUrl, used, 1);
    const picked = design ? designPhoto(input.common)(design) : null;
    photo = picked ? { ...picked, href: "/designs", linkLabel: input.t("links.allDesigns") } : null;
  }
  return { photo, warrantyDays: maxWarranty(input) };
};

const buildVisit = (input: HomeInputs, used: Set<string>): VisitModel => {
  const { branches } = input;
  if (branches.isLoading) return { status: "loading" };
  if (branches.error) return { status: "error" };
  const sorted = sortBranches(branches.data);
  if (sorted.length === 0) return { status: "empty" };

  const shown = sorted.slice(0, VISIT_BRANCHES);
  const first = shown[0];
  let photo: HomePhoto | null = null;
  // Only the branch's own photo stands for the branch; a nail photo never does (critique item 13).
  if (first.imageUrl && !used.has(first.imageUrl)) {
    used.add(first.imageUrl);
    photo = {
      key: `branch-${first.id}`,
      src: first.imageUrl,
      alt: input.t("alt.branch", { name: first.name }),
      href: "/branches",
      linkLabel: input.t("links.allBranches"),
    };
  }

  return {
    status: "ready",
    branches: shown.map((branch) => ({ branch, salon: input.salons[branch.id] })),
    total: sorted.length,
    linkLabel:
      sorted.length > VISIT_BRANCHES
        ? input.t("visit.actionMany", { count: sorted.length })
        : input.t("visit.action"),
    photo,
    access: parseAccess(shown),
  };
};

const buildGuide = (input: HomeInputs, booking: string): GuideModel => {
  const durations = (featuredGroup(input.menu)?.services ?? [])
    .map((service) => service.durationMinutes)
    .filter((minutes) => Number.isFinite(minutes) && minutes > 0);
  return {
    bookingHref: booking,
    duration: durations.length > 0 ? { min: Math.min(...durations), max: Math.max(...durations) } : null,
  };
};

const buildReviews = (input: HomeInputs): ReviewsModel => {
  const { reviews } = input;
  if (!isReady(reviews) || reviews.data.length === 0) return { show: false };
  return { show: true, reviews: reviews.data.slice(0, REVIEW_CARDS) };
};

const buildPromotions = (input: HomeInputs): PromotionsModel => {
  const { promotions } = input;
  if (!isReady(promotions) || promotions.data.length === 0) return { show: false };
  return { show: true, promotions: promotions.data.slice(0, PROMOTION_CARDS) };
};

export const buildHomeModel = (input: HomeInputs): HomeModel => {
  const used = new Set<string>();
  const booking = bookingStartHref(
    isReady(input.branches) ? (defaultBranch(input.branches.data)?.id ?? null) : null,
  );
  // Page order: each section takes its photos before the next one.
  const hero = buildHero(input, used, booking);
  const collection = buildCollection(input, used);
  const prices = buildPrices(input, used);
  const why = buildWhy(input, used);
  const visit = buildVisit(input, used);
  return {
    hero,
    facts: buildFacts(input),
    collection,
    prices,
    why,
    visit,
    reviews: buildReviews(input),
    promotions: buildPromotions(input),
    guide: buildGuide(input, booking),
  };
};

/** Every photo URL the model places, in page order (tests and the checker). */
export const placedPhotoUrls = (model: HomeModel): string[] => [
  ...(model.hero.photo ? [model.hero.photo.src] : []),
  ...(model.collection.status === "ready" ? model.collection.photos.map((photo) => photo.src) : []),
  ...(model.prices.status === "ready" && model.prices.photo ? [model.prices.photo.src] : []),
  ...(model.why.photo ? [model.why.photo.src] : []),
  ...(model.visit.status === "ready" && model.visit.photo ? [model.visit.photo.src] : []),
];
