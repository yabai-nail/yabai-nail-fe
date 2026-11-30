import {
  SITE_CITY,
  formatDate,
  pickDistinct,
  sortBranches,
} from "@/components/site/data";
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

import { homeCopy } from "./home-copy";

/**
 * The home page view model: the premium landing (owner direction, F-2.4).
 *
 * `buildHomeModel` is pure: it takes the adapter results and decides everything
 * the sections draw, including which photograph goes where and every number
 * the page states. Photos are picked in one pass, in page order (hero →
 * collection → why → steps → prices → visit → FAQ), so no URL appears twice.
 * Every figure comes from the data; nothing is invented.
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
};

/**
 * A piece of mixed text. `data` pieces are API strings and must be drawn
 * through `DataText` (they may be Japanese); the others are our Vietnamese copy.
 */
export type TextPiece = { readonly text: string; readonly data?: true };

export type HomePhoto = {
  readonly key: string;
  readonly src: string;
  readonly alt: string;
  readonly href: string;
  readonly linkLabel: string;
};

/** A photo slot: undefined while the photos settle, null when none is left. */
export type PhotoSlot = HomePhoto | null | undefined;

export type HeroModel = {
  /** loading: the photo frame reserved · photo: the hero photograph · statement: no photo at all. */
  readonly variant: "loading" | "photo" | "statement";
  readonly photo: HomePhoto | null;
  /** null while the branches load (a one-line skeleton). */
  readonly subline: ReadonlyArray<TextPiece> | null;
  /** The still notice line above the h1, or null (nothing rendered). */
  readonly notice: ReadonlyArray<TextPiece> | null;
};

/** One real figure of the proof strip. Items whose data failed are left out. */
export type ProofItem = {
  readonly key: "branches" | "designs" | "services" | "price";
  readonly value: number;
  readonly kind: "count" | "price";
  readonly label: string;
};

export type ProofModel =
  | { readonly status: "loading" }
  | { readonly status: "hidden" }
  | { readonly status: "ready"; readonly items: ReadonlyArray<ProofItem> };

export type CollectionCard = {
  readonly photo: HomePhoto;
  readonly name: string;
  readonly price: number | null;
  readonly sale: SiteSale | null;
};

export type CollectionModel =
  | { readonly status: "loading" | "hidden" }
  | {
      readonly status: "ready";
      readonly cards: ReadonlyArray<CollectionCard>;
      readonly count: number;
      readonly minPrice: number | null;
    };

export type WhyModel = {
  readonly photo: PhotoSlot;
  /** The longest warranty among the listed services, or null (that pillar is left out). */
  readonly warrantyDays: number | null;
};

export type StepsModel = {
  /** One photo per step (3), each undefined while settling or null when none is left. */
  readonly photos: ReadonlyArray<PhotoSlot>;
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
      readonly photo: PhotoSlot;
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
      readonly rows: ReadonlyArray<PriceRow>;
      /** 0, 1 or 2 photos, from the rows shown. */
      readonly photos: ReadonlyArray<HomePhoto>;
    };

export type FaqModel = {
  readonly photo: PhotoSlot;
  /** The shortest and longest service durations in the listed menu, or null. */
  readonly duration: { readonly min: number; readonly max: number } | null;
};

export type ReviewsModel =
  | { readonly show: false }
  | { readonly show: true; readonly reviews: ReadonlyArray<SiteReview> };

export type PromotionsModel =
  | { readonly show: false }
  | { readonly show: true; readonly promotions: ReadonlyArray<SitePromotion> };

export type HomeModel = {
  readonly hero: HeroModel;
  readonly proof: ProofModel;
  readonly collection: CollectionModel;
  readonly why: WhyModel;
  readonly steps: StepsModel;
  readonly prices: PricesModel;
  readonly visit: VisitModel;
  readonly reviews: ReviewsModel;
  readonly promotions: PromotionsModel;
  readonly faq: FaqModel;
};

export const COLLECTION_CARDS = 4;
export const STEP_PHOTOS = 3;
export const VISIT_BRANCHES = 2;
export const PRICE_ROWS = 6;
export const PRICE_PHOTOS = 2;
export const REVIEW_CARDS = 3;
export const PROMOTION_CARDS = 3;

const { subline: SUBLINE, notice: NOTICE, proof: PROOF } = homeCopy.hero;
const { links: LINKS, alt: ALT } = homeCopy;

/** The first branch by name: the home default (design.md A-3). */
export const defaultBranch = (
  branches: ReadonlyArray<SiteBranch>,
): SiteBranch | null => sortBranches(branches)[0] ?? null;

export const bookingHref = (branchId: string, serviceId: string): string =>
  `/booking?branchId=${encodeURIComponent(branchId)}&serviceId=${encodeURIComponent(serviceId)}`;

const designPhotoUrl = (design: SiteDesign): string | null =>
  design.imageUrl ?? design.images[0] ?? null;

/** "Xem mẫu 29" for "Mẫu 29"; "Xem mẫu yabai01" for "yabai01". */
export const designLinkLabel = (displayName: string): string => {
  const numbered = /^Mẫu\s+(.+)$/.exec(displayName);
  return numbered ? LINKS.numberedDesign(numbered[1]) : LINKS.design(displayName);
};

const designPhoto = (design: SiteDesign): HomePhoto | null => {
  const src = designPhotoUrl(design);
  if (!src) return null;
  return {
    key: `design-${design.id}`,
    src,
    alt: ALT.design(design.displayName),
    href: `/designs/${encodeURIComponent(design.id)}`,
    linkLabel: designLinkLabel(design.displayName),
  };
};

const bannerPhoto = (banner: SiteBanner): HomePhoto => ({
  key: `banner-${banner.id}`,
  src: banner.imageUrl,
  alt: banner.alt,
  href: "/designs",
  linkLabel: LINKS.allDesigns,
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

/** The next unused design photo, re-pointed at `href` when given. */
const nextDesignPhoto = (
  input: HomeInputs,
  used: Set<string>,
  link?: { href: string; linkLabel: string },
): PhotoSlot => {
  if (photosSettling(input)) return undefined;
  const [design] = pickDistinct(readyDesigns(input), designPhotoUrl, used, 1);
  const photo = design ? designPhoto(design) : null;
  return photo && link ? { ...photo, ...link } : photo;
};

/** The hero sub-line for 0 (or unknown), 1, 2 and 3+ branches. */
export const heroSubline = (
  branches: ReadonlyArray<SiteBranch>,
): ReadonlyArray<TextPiece> => {
  const sorted = sortBranches(branches);
  if (sorted.length === 1) {
    return [
      { text: SUBLINE.oneBefore },
      { text: sorted[0].name, data: true },
      { text: `${SUBLINE.namesAfter}${SUBLINE.tail}` },
    ];
  }
  if (sorted.length === 2) {
    // Reads as `2 chi nhánh: ${joinNames(names)}.`, but the names stay
    // separate pieces so each one gets its own lang attribute.
    const [first, second] = sorted;
    return [
      { text: SUBLINE.twoBefore(2) },
      { text: first.name, data: true },
      { text: SUBLINE.and },
      { text: second.name, data: true },
      { text: `${SUBLINE.namesAfter}${SUBLINE.tail}` },
    ];
  }
  if (sorted.length >= 3) {
    return [{ text: `${SUBLINE.many(sorted.length, SITE_CITY)}${SUBLINE.tail}` }];
  }
  return [{ text: SUBLINE.tail }];
};

/** The plain text of mixed pieces (tests, aria). */
export const piecesText = (pieces: ReadonlyArray<TextPiece>): string =>
  pieces.map((piece) => piece.text).join("");

/** First announcement, else first promotion; null while either is unknown. */
export const heroNotice = (
  feed: HomeInputs["feed"],
  promotions: HomeInputs["promotions"],
): ReadonlyArray<TextPiece> | null => {
  if (feed.isLoading) return null;
  const announcement = feed.error ? undefined : feed.data.notices[0];
  if (announcement) return [{ text: announcement.title, data: true }];
  if (!isReady(promotions)) return null;
  const promotion = promotions.data[0];
  if (!promotion) return null;
  const until = promotion.validTo ? formatDate(promotion.validTo).slice(0, 5) : null;
  return [
    { text: NOTICE.promotionBefore },
    { text: promotion.title, data: true },
    ...(until ? [{ text: NOTICE.until(until) }] : []),
  ];
};

/** The first non-empty group of the menu: the featured prices (and the proof price). */
const featuredGroup = (menu: HomeInputs["menu"]): ServiceGroup | null =>
  isReady(menu) ? (menu.data.find((group) => group.services.length > 0) ?? null) : null;

const allServices = (menu: HomeInputs["menu"]): ReadonlyArray<SiteService> =>
  isReady(menu) ? menu.data.flatMap((group) => group.services) : [];

const effectivePrice = (price: number, sale: SiteSale | null): number =>
  sale && sale.price < price ? sale.price : price;

const buildHero = (input: HomeInputs, used: Set<string>): HeroModel => {
  const subline = input.branches.isLoading
    ? null
    : heroSubline(input.branches.error ? [] : input.branches.data);
  const notice = heroNotice(input.feed, input.promotions);

  if (photosSettling(input)) return { variant: "loading", photo: null, subline, notice };

  const banners = input.feed.error ? [] : input.feed.data.banners;
  const candidates: HomePhoto[] = [
    ...banners.map(bannerPhoto),
    ...readyDesigns(input)
      .map(designPhoto)
      .filter((photo): photo is HomePhoto => photo !== null),
  ];
  const [photo] = pickDistinct(candidates, (candidate) => candidate.src, used, 1);
  if (!photo) return { variant: "statement", photo: null, subline, notice };
  return { variant: "photo", photo, subline, notice };
};

/**
 * The proof strip: only figures the API gives, each left out when its source
 * failed. The price is the lowest in the featured group the price section
 * lists, never the ¥200 add-on list (design.md A-8).
 */
const buildProof = (input: HomeInputs): ProofModel => {
  const { branches, designs, menu } = input;
  if (branches.isLoading || designs.isLoading || menu.isLoading) return { status: "loading" };

  const items: ProofItem[] = [];
  if (isReady(branches) && branches.data.length > 0) {
    items.push({
      key: "branches",
      value: branches.data.length,
      kind: "count",
      label: PROOF.branches(SITE_CITY),
    });
  }
  const designCount = readyDesigns(input).length;
  if (isReady(designs) && designCount > 0) {
    items.push({ key: "designs", value: designCount, kind: "count", label: PROOF.designs });
  }
  const services = allServices(menu);
  if (services.length > 0) {
    items.push({
      key: "services",
      value: services.length,
      kind: "count",
      label: PROOF.services,
    });
  }
  const group = featuredGroup(menu);
  const prices = (group?.services ?? [])
    .map((service) => effectivePrice(service.price, service.sale))
    .filter((price) => Number.isFinite(price) && price > 0);
  if (prices.length > 0) {
    items.push({ key: "price", value: Math.min(...prices), kind: "price", label: PROOF.price });
  }
  return items.length > 0 ? { status: "ready", items } : { status: "hidden" };
};

const buildCollection = (input: HomeInputs, used: Set<string>): CollectionModel => {
  if (photosSettling(input)) return { status: "loading" };
  const withPhoto = readyDesigns(input);
  if (withPhoto.length === 0) return { status: "hidden" };

  const cards = pickDistinct(withPhoto, designPhotoUrl, used, COLLECTION_CARDS).flatMap(
    (design) => {
      const photo = designPhoto(design);
      return photo
        ? [{ photo, name: design.displayName, price: design.price, sale: design.sale }]
        : [];
    },
  );
  if (cards.length === 0) return { status: "hidden" };

  // The headline price comes from the designs' indicative prices only, never
  // from a service (the ¥200 add-on list is stored as a service, A-8).
  const prices = withPhoto
    .map((design) => (design.price === null ? null : effectivePrice(design.price, design.sale)))
    .filter((price): price is number => typeof price === "number" && Number.isFinite(price) && price > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;

  return { status: "ready", cards, count: withPhoto.length, minPrice };
};

const buildWhy = (input: HomeInputs, used: Set<string>): WhyModel => {
  const warranties = allServices(input.menu)
    .map((service) => service.warrantyDays)
    .filter((days) => Number.isFinite(days) && days > 0);
  return {
    photo: nextDesignPhoto(input, used, { href: "/designs", linkLabel: LINKS.allDesigns }),
    warrantyDays: warranties.length > 0 ? Math.max(...warranties) : null,
  };
};

const buildSteps = (input: HomeInputs, used: Set<string>): StepsModel => ({
  photos: Array.from({ length: STEP_PHOTOS }, () =>
    nextDesignPhoto(input, used),
  ),
});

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

  const rows = group.services.slice(0, PRICE_ROWS).map((service) => ({
    service,
    href: bookingHref(branch.id, service.id),
    ariaLabel: LINKS.book(service.name),
  }));
  const photos = pickDistinct(rows, (row) => row.service.imageUrl, used, PRICE_PHOTOS).map(
    (row): HomePhoto => ({
      key: `service-${row.service.id}`,
      src: row.service.imageUrl as string,
      alt: ALT.service(row.service.name),
      href: row.href,
      linkLabel: row.ariaLabel,
    }),
  );

  return { status: "ready", branch, groupName: group.name, rows, photos };
};

const buildVisit = (input: HomeInputs, used: Set<string>): VisitModel => {
  const { branches } = input;
  if (branches.isLoading) return { status: "loading" };
  if (branches.error) return { status: "error" };
  const sorted = sortBranches(branches.data);
  if (sorted.length === 0) return { status: "empty" };

  const shown = sorted.slice(0, VISIT_BRANCHES);
  const linkLabel =
    sorted.length > VISIT_BRANCHES
      ? homeCopy.visit.actionMany(sorted.length)
      : homeCopy.visit.action;

  const first = shown[0];
  const link = { href: "/branches", linkLabel: LINKS.allBranches };
  let photo: PhotoSlot;
  if (first.imageUrl && !used.has(first.imageUrl)) {
    used.add(first.imageUrl);
    photo = { key: `branch-${first.id}`, src: first.imageUrl, alt: ALT.branch(first.name), ...link };
  } else {
    photo = nextDesignPhoto(input, used, link);
  }

  return {
    status: "ready",
    branches: shown.map((branch) => ({ branch, salon: input.salons[branch.id] })),
    total: sorted.length,
    linkLabel,
    photo,
  };
};

const buildFaq = (input: HomeInputs, used: Set<string>): FaqModel => {
  const durations = allServices(input.menu)
    .map((service) => service.durationMinutes)
    // A listing row such as the add-on price list carries a 1-minute stand-in.
    .filter((minutes) => Number.isFinite(minutes) && minutes >= 10);
  return {
    photo: nextDesignPhoto(input, used, { href: "/designs", linkLabel: LINKS.allDesigns }),
    duration:
      durations.length > 0 ? { min: Math.min(...durations), max: Math.max(...durations) } : null,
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
  // Page order: each section takes its photos before the next one.
  const hero = buildHero(input, used);
  const collection = buildCollection(input, used);
  const why = buildWhy(input, used);
  const steps = buildSteps(input, used);
  const prices = buildPrices(input, used);
  const visit = buildVisit(input, used);
  const faq = buildFaq(input, used);
  return {
    hero,
    proof: buildProof(input),
    collection,
    why,
    steps,
    prices,
    visit,
    reviews: buildReviews(input),
    promotions: buildPromotions(input),
    faq,
  };
};

const slot = (photo: PhotoSlot): string[] => (photo ? [photo.src] : []);

/** Every photo URL the model places, in page order (tests and the checker). */
export const placedPhotoUrls = (model: HomeModel): string[] => [
  ...(model.hero.photo ? [model.hero.photo.src] : []),
  ...(model.collection.status === "ready" ? model.collection.cards.map((card) => card.photo.src) : []),
  ...slot(model.why.photo),
  ...model.steps.photos.flatMap(slot),
  ...(model.prices.status === "ready" ? model.prices.photos.map((photo) => photo.src) : []),
  ...(model.visit.status === "ready" ? slot(model.visit.photo) : []),
  ...slot(model.faq.photo),
];
