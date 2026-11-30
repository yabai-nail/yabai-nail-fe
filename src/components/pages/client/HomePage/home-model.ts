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
  SiteSalon,
  SiteService,
} from "@/components/site/data";

/**
 * The home page view model (design.md section 7.2).
 *
 * `buildHomeModel` is pure: it takes the adapter results and decides everything
 * the sections draw, including which photograph goes where. Photos are picked
 * in one pass, hero → visit → prices → gallery, so no URL appears twice.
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
  /** `useServiceMenu(defaultBranchId(branches))`. */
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

export type HeroModel = {
  /** loading: frames reserved · strip: the photo strip · statement: no photos. */
  readonly variant: "loading" | "strip" | "statement";
  /** Up to 4 distinct frames, banners first. Only frames 1 and 2 are eager. */
  readonly frames: ReadonlyArray<HomePhoto>;
  /** null while the branches load (a one-line skeleton). */
  readonly subline: ReadonlyArray<TextPiece> | null;
  /** The still notice line above the h1, or null (nothing rendered). */
  readonly notice: ReadonlyArray<TextPiece> | null;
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
      /** undefined while the design photos still load; null = no picture. */
      readonly photo: HomePhoto | null | undefined;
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
      /** 0, 1 or 2 square photos, from the rows shown. */
      readonly photos: ReadonlyArray<HomePhoto>;
    };

export type GalleryModel =
  | { readonly status: "loading" | "hidden" }
  | {
      readonly status: "ready";
      readonly photos: ReadonlyArray<HomePhoto>;
      readonly count: number;
      readonly minPrice: number | null;
    };

export type ReviewsModel =
  | { readonly show: false }
  | { readonly show: true; readonly reviews: ReadonlyArray<SiteReview> };

export type HomeModel = {
  readonly hero: HeroModel;
  readonly visit: VisitModel;
  readonly prices: PricesModel;
  readonly gallery: GalleryModel;
  readonly reviews: ReviewsModel;
};

export const HERO_FRAMES = 4;
export const VISIT_BRANCHES = 2;
export const PRICE_ROWS = 6;
export const PRICE_PHOTOS = 2;
export const GALLERY_PHOTOS = 3;
export const REVIEW_CARDS = 3;
/** The strip needs at least the 2 frames the phone shows; fewer → statement. */
export const HERO_MIN_FRAMES = 2;

const SUBLINE_TAIL = "Đặt lịch trực tuyến, chọn kỹ thuật viên và giờ hẹn.";

/** The first branch by name: the home default (design.md A-3). */
export const defaultBranch = (
  branches: ReadonlyArray<SiteBranch>,
): SiteBranch | null => sortBranches(branches)[0] ?? null;

export const bookingHref = (branchId: string, serviceId: string): string =>
  `/booking?branchId=${encodeURIComponent(branchId)}&serviceId=${encodeURIComponent(serviceId)}`;

const designPhotoUrl = (design: SiteDesign): string | null =>
  design.imageUrl ?? design.images[0] ?? null;

/** "Xem mẫu 29" for "Mẫu 29"; "Xem mẫu yabai01" for "yabai01". */
export const designLinkLabel = (displayName: string): string =>
  /^Mẫu\s/.test(displayName)
    ? `Xem ${displayName.replace(/^Mẫu/, "mẫu")}`
    : `Xem mẫu ${displayName}`;

const designPhoto = (design: SiteDesign): HomePhoto | null => {
  const src = designPhotoUrl(design);
  if (!src) return null;
  return {
    key: `design-${design.id}`,
    src,
    alt: `Mẫu nail ${design.displayName}`,
    href: `/designs/${encodeURIComponent(design.id)}`,
    linkLabel: designLinkLabel(design.displayName),
  };
};

const bannerPhoto = (banner: SiteBanner): HomePhoto => ({
  key: `banner-${banner.id}`,
  src: banner.imageUrl,
  alt: banner.alt,
  href: "/designs",
  linkLabel: "Xem tất cả mẫu nail",
});

const isReady = <T>(source: HomeSource<T>): boolean =>
  !source.isLoading && !source.error;

/**
 * The hero picks first, from banners and designs. Until both have settled,
 * the later design slots wait too, so a photo never jumps between sections.
 */
const photosSettling = (input: HomeInputs): boolean =>
  input.feed.isLoading || input.designs.isLoading;

/** The hero sub-line for 0 (or unknown), 1, 2 and 3+ branches. */
export const heroSubline = (
  branches: ReadonlyArray<SiteBranch>,
): ReadonlyArray<TextPiece> => {
  const sorted = sortBranches(branches);
  if (sorted.length === 1) {
    return [
      { text: "Chi nhánh " },
      { text: sorted[0].name, data: true },
      { text: `. ${SUBLINE_TAIL}` },
    ];
  }
  if (sorted.length === 2) {
    // Reads as `2 chi nhánh: ${joinNames(names)}.`, but the names stay
    // separate pieces so each one gets its own lang attribute.
    const [first, second] = sorted;
    return [
      { text: "2 chi nhánh: " },
      { text: first.name, data: true },
      { text: " và " },
      { text: second.name, data: true },
      { text: `. ${SUBLINE_TAIL}` },
    ];
  }
  if (sorted.length >= 3) {
    return [{ text: `${sorted.length} chi nhánh tại ${SITE_CITY}. ${SUBLINE_TAIL}` }];
  }
  return [{ text: SUBLINE_TAIL }];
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
    { text: "Ưu đãi: " },
    { text: promotion.title, data: true },
    ...(until ? [{ text: `, đến ${until}` }] : []),
  ];
};

const buildHero = (
  input: HomeInputs,
  used: Set<string>,
): HeroModel => {
  const subline = input.branches.isLoading
    ? null
    : heroSubline(input.branches.error ? [] : input.branches.data);
  const notice = heroNotice(input.feed, input.promotions);

  if (input.feed.isLoading || input.designs.isLoading) {
    return { variant: "loading", frames: [], subline, notice };
  }

  const banners = input.feed.error ? [] : input.feed.data.banners;
  const designs = input.designs.error ? [] : input.designs.data;
  const candidates: HomePhoto[] = [
    ...banners.map(bannerPhoto),
    ...designs.map(designPhoto).filter((photo): photo is HomePhoto => photo !== null),
  ];
  // Pick on a scratch set first: a strip too short to draw uses nothing.
  const trial = new Set(used);
  const frames = pickDistinct(candidates, (photo) => photo.src, trial, HERO_FRAMES);
  if (frames.length < HERO_MIN_FRAMES) {
    return { variant: "statement", frames: [], subline, notice };
  }
  for (const frame of frames) used.add(frame.src);
  return { variant: "strip", frames, subline, notice };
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
      ? `Xem tất cả ${sorted.length} chi nhánh`
      : "Xem tất cả chi nhánh";

  const first = shown[0];
  let photo: HomePhoto | null | undefined;
  if (first.imageUrl && !used.has(first.imageUrl)) {
    used.add(first.imageUrl);
    photo = {
      key: `branch-${first.id}`,
      src: first.imageUrl,
      alt: `Chi nhánh ${first.name}`,
      href: "/branches",
      linkLabel: "Xem tất cả chi nhánh",
    };
  } else if (photosSettling(input)) {
    photo = undefined;
  } else {
    const designs = input.designs.error ? [] : input.designs.data;
    const [design] = pickDistinct(designs, designPhotoUrl, used, 1);
    const picked = design ? designPhoto(design) : null;
    photo = picked
      ? { ...picked, href: "/branches", linkLabel: "Xem tất cả chi nhánh" }
      : null;
  }

  return {
    status: "ready",
    branches: shown.map((branch) => ({ branch, salon: input.salons[branch.id] })),
    total: sorted.length,
    linkLabel,
    photo,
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

  const group = menu.data.find((candidate) => candidate.services.length > 0);
  if (!group) return { status: "empty", branch };

  const rows = group.services.slice(0, PRICE_ROWS).map((service) => ({
    service,
    href: bookingHref(branch.id, service.id),
    ariaLabel: `Đặt lịch ${service.name}`,
  }));
  const photos = pickDistinct(rows, (row) => row.service.imageUrl, used, PRICE_PHOTOS).map(
    (row): HomePhoto => ({
      key: `service-${row.service.id}`,
      src: row.service.imageUrl as string,
      alt: `Ảnh dịch vụ ${row.service.name}`,
      href: row.href,
      linkLabel: row.ariaLabel,
    }),
  );

  return { status: "ready", branch, groupName: group.name, rows, photos };
};

const buildGallery = (input: HomeInputs, used: Set<string>): GalleryModel => {
  const { designs } = input;
  if (photosSettling(input)) return { status: "loading" };
  if (designs.error) return { status: "hidden" };
  const withPhoto = designs.data.filter((design) => designPhotoUrl(design) !== null);
  if (withPhoto.length === 0) return { status: "hidden" };

  const photos = pickDistinct(withPhoto, designPhotoUrl, used, GALLERY_PHOTOS)
    .map(designPhoto)
    .filter((photo): photo is HomePhoto => photo !== null);
  if (photos.length === 0) return { status: "hidden" };

  // The headline price comes from the designs' indicative prices only, never
  // from a service (the ¥200 add-on list is stored as a service, A-8).
  const prices = withPhoto
    .map((design) => design.sale?.price ?? design.price)
    .filter((price): price is number => typeof price === "number" && Number.isFinite(price) && price > 0);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;

  return { status: "ready", photos, count: withPhoto.length, minPrice };
};

const buildReviews = (input: HomeInputs): ReviewsModel => {
  const { reviews } = input;
  if (!isReady(reviews) || reviews.data.length === 0) return { show: false };
  return { show: true, reviews: reviews.data.slice(0, REVIEW_CARDS) };
};

export const buildHomeModel = (input: HomeInputs): HomeModel => {
  const used = new Set<string>();
  const hero = buildHero(input, used);
  const visit = buildVisit(input, used);
  const prices = buildPrices(input, used);
  const gallery = buildGallery(input, used);
  return { hero, visit, prices, gallery, reviews: buildReviews(input) };
};

/** Every photo URL the model places, in page order (tests and the checker). */
export const placedPhotoUrls = (model: HomeModel): string[] => [
  ...model.hero.frames.map((frame) => frame.src),
  ...(model.visit.status === "ready" && model.visit.photo ? [model.visit.photo.src] : []),
  ...(model.prices.status === "ready" ? model.prices.photos.map((photo) => photo.src) : []),
  ...(model.gallery.status === "ready" ? model.gallery.photos.map((photo) => photo.src) : []),
];
