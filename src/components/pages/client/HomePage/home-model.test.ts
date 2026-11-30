import { describe, expect, it } from "vitest";

import { joinNames, sortBranches } from "@/components/site/data";
import type { SiteBranch, SiteDesign, SitePromotion } from "@/components/site/data";

import {
  HAKATA,
  MEDIA,
  TAIL,
  TENJIN,
  banner,
  branch,
  design,
  designs,
  failed,
  group,
  loading,
  ready,
  review,
  service,
  today,
} from "./home-fixtures";
import {
  buildHomeModel,
  designLinkLabel,
  heroSubline,
  piecesText,
  placedPhotoUrls,
  type ProofItem,
} from "./home-model";

const EMPTY_FEED = { banners: [], notices: [] };
const designUrl = (n: number) => `${MEDIA}/design-${n}/public-content`;
const proofOf = (items: ReadonlyArray<ProofItem>, key: ProofItem["key"]) =>
  items.find((item) => item.key === key);

const expectNoRepeats = (urls: string[]) => {
  expect(new Set(urls).size).toBe(urls.length);
};

describe("buildHomeModel: distinct photos in page order", () => {
  it("never places one photo URL twice across every section", () => {
    const model = buildHomeModel(today());
    const urls = placedPhotoUrls(model);

    // hero 1, collection 4, why 1, steps 3, prices 2, visit 1, FAQ 1
    expect(urls).toHaveLength(13);
    expectNoRepeats(urls);
  });

  it("gives the hero the banner, then the designs in order to the later sections", () => {
    const model = buildHomeModel(today());

    expect(model.hero).toMatchObject({
      variant: "photo",
      photo: { key: "banner-banner-1", href: "/designs", alt: "Mẫu nail tại YABAI" },
    });
    expect(model.collection.status === "ready" && model.collection.cards.map((card) => card.photo.src)).toEqual(
      [1, 2, 3, 4].map(designUrl),
    );
    expect(model.why.photo?.src).toBe(designUrl(5));
    expect(model.steps.photos.map((photo) => photo?.src)).toEqual([6, 7, 8].map(designUrl));
    expect(model.visit.status === "ready" && model.visit.photo?.src).toBe(designUrl(9));
    expect(model.faq.photo?.src).toBe(designUrl(10));
  });

  it("skips a design whose photo the banner already shows, and an already used branch photo", () => {
    const [first, second] = sortBranches([TENJIN, HAKATA]);
    const model = buildHomeModel(
      today({
        feed: ready({ banners: [banner(1, designUrl(1))], notices: [] }),
        branches: ready([second, branch(first.id, first.name, designUrl(2))]),
      }),
    );

    expectNoRepeats(placedPhotoUrls(model));
    expect(model.hero.photo?.src).toBe(designUrl(1));
    expect(model.collection.status === "ready" && model.collection.cards[0].photo.src).toBe(designUrl(2));
    // The branch photo was taken by the collection: visit falls back to the next design.
    expect(model.visit.status === "ready" && model.visit.photo?.alt).toMatch(/^Mẫu nail /);
  });

  it("uses the first branch's own photo for visit when it is free", () => {
    const photo = `${MEDIA}/branch-first/public-content`;
    const [first, second] = sortBranches([TENJIN, HAKATA]);
    const model = buildHomeModel(today({ branches: ready([second, branch(first.id, first.name, photo)]) }));

    expect(model.visit.status === "ready" && model.visit.photo).toMatchObject({
      src: photo,
      alt: `Chi nhánh ${first.name}`,
      href: "/branches",
    });
  });

  it("leaves out designs that have no photo", () => {
    const noPhoto: SiteDesign = { ...design(99), imageUrl: null, images: [] };
    const model = buildHomeModel(today({ designs: ready([noPhoto, ...designs(12)]) }));

    expect(placedPhotoUrls(model).some((url) => url.includes("design-99"))).toBe(false);
    expect(model.collection.status === "ready" && model.collection.count).toBe(12);
  });

  it("waits with every design slot while banners or designs load", () => {
    const model = buildHomeModel(today({ designs: loading([]) }));

    expect(model.hero.variant).toBe("loading");
    expect(model.collection.status).toBe("loading");
    expect(model.why.photo).toBeUndefined();
    expect(model.steps.photos).toEqual([undefined, undefined, undefined]);
    expect(model.visit.status === "ready" && model.visit.photo).toBeUndefined();
    expect(model.faq.photo).toBeUndefined();
  });

  it("drops the later slots, never repeating a photo, when designs run out", () => {
    const model = buildHomeModel(today({ feed: ready(EMPTY_FEED), designs: ready(designs(6)) }));

    expectNoRepeats(placedPhotoUrls(model));
    expect(model.steps.photos[2]).toBeNull();
    expect(model.faq.photo).toBeNull();
  });
});

describe("buildHomeModel: hero", () => {
  it.each([
    { count: 0, list: [] as SiteBranch[], text: TAIL },
    { count: 1, list: [HAKATA], text: `Chi nhánh 博多店. ${TAIL}` },
    { count: 3, list: [HAKATA, TENJIN, branch("c", "小倉店")], text: `3 chi nhánh tại Fukuoka. ${TAIL}` },
  ])("writes the sub-line for $count branches", ({ list, text }) => {
    expect(piecesText(heroSubline(list))).toBe(text);
  });

  it("writes the 2-branch sub-line with both names joined, sorted by name, each as data", () => {
    const pieces = heroSubline([TENJIN, HAKATA]);
    const names = sortBranches([TENJIN, HAKATA]).map((item) => item.name);

    expect(piecesText(pieces)).toBe(`2 chi nhánh: ${joinNames(names)}. ${TAIL}`);
    expect(pieces.filter((piece) => piece.data).map((piece) => piece.text)).toEqual(names);
  });

  it("keeps the sub-line as a skeleton while branches load, and falls back on a branch error", () => {
    expect(buildHomeModel(today({ branches: loading([]) })).hero.subline).toBeNull();
    expect(piecesText(buildHomeModel(today({ branches: failed([]) })).hero.subline ?? [])).toBe(TAIL);
  });

  it("falls back to the statement hero when there is no photo at all", () => {
    for (const overrides of [
      { feed: ready(EMPTY_FEED), designs: ready([]) },
      { feed: failed(EMPTY_FEED), designs: failed([]) },
    ]) {
      const model = buildHomeModel(today(overrides));
      expect(model.hero).toMatchObject({ variant: "statement", photo: null });
      expect(model.collection.status).toBe("hidden");
    }
  });

  it("takes a design for the hero when the banners fail", () => {
    const model = buildHomeModel(today({ feed: failed(EMPTY_FEED) }));

    expect(model.hero).toMatchObject({ variant: "photo", photo: { src: designUrl(1), href: "/designs/design-1" } });
  });
});

describe("buildHomeModel: proof strip", () => {
  it("states only real figures: branches, designs, services and the lowest featured price", () => {
    const model = buildHomeModel(today());

    expect(model.proof.status).toBe("ready");
    if (model.proof.status !== "ready") return;
    expect(model.proof.items).toEqual([
      { key: "branches", value: 2, kind: "count", label: "chi nhánh tại Fukuoka" },
      { key: "designs", value: 30, kind: "count", label: "mẫu nail để chọn" },
      { key: "services", value: 11, kind: "count", label: "dịch vụ trong bảng giá" },
      { key: "price", value: 7980, kind: "price", label: "cho một bộ nail" },
    ]);
  });

  it("never takes the headline price from the ¥200 add-on list (A-8)", () => {
    const model = buildHomeModel(today());

    expect(model.proof.status === "ready" && proofOf(model.proof.items, "price")?.value).not.toBe(200);
    expect(model.collection.status === "ready" && model.collection.minPrice).toBe(8080);
  });

  it("uses a sale price when it is lower", () => {
    const onSale = { ...service(1), sale: { price: 5980, endsAt: null } };
    const model = buildHomeModel(today({ menu: ready([group("main", [onSale, service(2)])]) }));

    expect(model.proof.status === "ready" && proofOf(model.proof.items, "price")?.value).toBe(5980);
  });

  it("leaves out each figure whose source failed, and hides when none is left", () => {
    const partial = buildHomeModel(today({ menu: failed([]) }));
    const none = buildHomeModel(
      today({ branches: failed([]), designs: failed([]), feed: ready(EMPTY_FEED), menu: failed([]) }),
    );

    expect(partial.proof.status === "ready" && partial.proof.items.map((item) => item.key)).toEqual([
      "branches",
      "designs",
    ]);
    expect(none.proof).toEqual({ status: "hidden" });
  });

  it("is loading while branches, designs or the menu load", () => {
    expect(buildHomeModel(today({ menu: loading([]) })).proof).toEqual({ status: "loading" });
    expect(buildHomeModel(today({ branches: loading([]) })).proof).toEqual({ status: "loading" });
  });
});

describe("buildHomeModel: collection, why and FAQ data", () => {
  it("builds 4 linked cards with name and indicative price, plus the count and lowest price", () => {
    const model = buildHomeModel(today());

    expect(model.collection.status).toBe("ready");
    if (model.collection.status !== "ready") return;
    expect(model.collection.cards).toHaveLength(4);
    expect(model.collection.cards[0]).toMatchObject({
      name: "Mẫu 1",
      price: 8080,
      photo: { href: "/designs/design-1", linkLabel: "Xem mẫu 1", alt: "Mẫu nail Mẫu 1" },
    });
    expect(model.collection.count).toBe(30);
  });

  it("drops the lowest price when no design has one", () => {
    const model = buildHomeModel(today({ designs: ready(designs(8).map((item) => ({ ...item, price: null }))) }));

    expect(model.collection.status === "ready" && model.collection.minPrice).toBeNull();
  });

  it("reads the longest warranty from the menu, or none", () => {
    expect(buildHomeModel(today()).why.warrantyDays).toBe(7);
    expect(
      buildHomeModel(today({ menu: ready([group("main", [service(1, { warrantyDays: 0 })])]) })).why.warrantyDays,
    ).toBeNull();
  });

  it("reads the duration range from the menu, leaving out the 1-minute add-on listing", () => {
    const model = buildHomeModel(
      today({
        menu: ready([
          group("main", [service(1, { durationMinutes: 150 }), service(2, { durationMinutes: 210 })]),
          group("off", [service(3, { durationMinutes: 30 }), service(4, { durationMinutes: 1 })]),
        ]),
      }),
    );

    expect(model.faq.duration).toEqual({ min: 30, max: 210 });
    expect(buildHomeModel(today({ menu: failed([]) })).faq.duration).toBeNull();
  });
});

describe("buildHomeModel: notice line", () => {
  const promotion = (validTo: string | null): SitePromotion => ({ id: "promo-1", title: "冬のキャンペーン", validTo });

  it("shows nothing today (no announcements, no promotions)", () => {
    expect(buildHomeModel(today()).hero.notice).toBeNull();
  });

  it("uses the first announcement first", () => {
    const model = buildHomeModel(
      today({
        feed: ready({ banners: [banner(1)], notices: [{ id: "n1", title: "年末年始のお知らせ" }] }),
        promotions: ready([promotion("2026-12-24T03:00:00.000Z")]),
      }),
    );

    expect(model.hero.notice).toEqual([{ text: "年末年始のお知らせ", data: true }]);
  });

  it("falls back to the first promotion, with its end date when it has one", () => {
    expect(piecesText(buildHomeModel(today({ promotions: ready([promotion("2026-12-24T03:00:00.000Z")]) })).hero.notice ?? [])).toBe(
      "Ưu đãi: 冬のキャンペーン, đến 24/12",
    );
    expect(piecesText(buildHomeModel(today({ promotions: ready([promotion(null)]) })).hero.notice ?? [])).toBe(
      "Ưu đãi: 冬のキャンペーン",
    );
  });

  it("renders nothing while the feed loads, and uses the promotion when the feed fails", () => {
    const promotions = ready([promotion(null)]);

    expect(buildHomeModel(today({ feed: loading(EMPTY_FEED), promotions })).hero.notice).toBeNull();
    expect(piecesText(buildHomeModel(today({ feed: failed(EMPTY_FEED), promotions })).hero.notice ?? [])).toBe(
      "Ưu đãi: 冬のキャンペーン",
    );
  });
});

describe("buildHomeModel: visit", () => {
  it("shows at most 2 branches sorted by name, with their salons", () => {
    const third = branch("c", "小倉店");
    const model = buildHomeModel(today({ branches: ready([TENJIN, third, HAKATA]) }));

    expect(model.visit.status).toBe("ready");
    if (model.visit.status !== "ready") return;
    expect(model.visit.branches.map((item) => item.branch.id)).toEqual(
      sortBranches([TENJIN, third, HAKATA]).slice(0, 2).map((item) => item.id),
    );
    expect(model.visit.linkLabel).toBe("Xem tất cả 3 chi nhánh");
  });

  it("maps loading, error and 0 branches to their states", () => {
    expect(buildHomeModel(today({ branches: loading([]) })).visit.status).toBe("loading");
    expect(buildHomeModel(today({ branches: failed([]) })).visit.status).toBe("error");
    expect(buildHomeModel(today({ branches: ready([]) })).visit.status).toBe("empty");
  });
});

describe("buildHomeModel: prices", () => {
  it("uses the first branch by name and the first non-empty group, capped at 6 rows", () => {
    const model = buildHomeModel(today());
    const first = sortBranches([TENJIN, HAKATA])[0];

    expect(model.prices.status).toBe("ready");
    if (model.prices.status !== "ready") return;
    expect(model.prices.branch.id).toBe(first.id);
    expect(model.prices.rows).toHaveLength(6);
    expect(model.prices.rows[0]).toMatchObject({
      href: `/booking?branchId=${first.id}&serviceId=service-1`,
      ariaLabel: `Đặt lịch ${service(1).name}`,
    });
  });

  it.each([
    { services: [service(1), service(2), service(3)], expected: ["service-1", "service-2"] },
    { services: [service(1, { imageUrl: null }), service(2), service(3)], expected: ["service-2", "service-3"] },
    { services: [service(1, { imageUrl: null }), service(2), service(3, { imageUrl: null })], expected: ["service-2"] },
    { services: [service(1, { imageUrl: null }), service(2, { imageUrl: null })], expected: [] },
  ])("takes the pair from the rows shown ($expected.length images)", ({ services, expected }) => {
    const model = buildHomeModel(today({ menu: ready([group("main", services)]) }));

    expect(model.prices.status === "ready" && model.prices.photos.map((photo) => photo.key)).toEqual(
      expected.map((id) => `service-${id}`),
    );
  });

  it("maps loading, error and empty menus to their states", () => {
    expect(buildHomeModel(today({ menu: loading([]) })).prices.status).toBe("loading");
    expect(buildHomeModel(today({ menu: failed([]) })).prices.status).toBe("error");
    expect(buildHomeModel(today({ menu: ready([group("empty", [])]) })).prices.status).toBe("empty");
    expect(buildHomeModel(today({ branches: ready([]) })).prices).toEqual({ status: "empty", branch: null });
  });
});

describe("buildHomeModel: reviews and promotions", () => {
  it("are hidden with none (today), while loading and on error", () => {
    expect(buildHomeModel(today()).reviews).toEqual({ show: false });
    expect(buildHomeModel(today()).promotions).toEqual({ show: false });
    expect(buildHomeModel(today({ reviews: loading([review(1)]) })).reviews).toEqual({ show: false });
    expect(buildHomeModel(today({ reviews: failed([review(1)]) })).reviews).toEqual({ show: false });
  });

  it("show up to 3 when real ones exist", () => {
    const many = buildHomeModel(
      today({
        reviews: ready([1, 2, 3, 4].map(review)),
        promotions: ready([1, 2, 3, 4].map((n) => ({ id: `p${n}`, title: `Ưu đãi ${n}`, validTo: null }))),
      }),
    );

    expect(many.reviews.show && many.reviews.reviews).toHaveLength(3);
    expect(many.promotions.show && many.promotions.promotions).toHaveLength(3);
  });
});

describe("designLinkLabel", () => {
  it("names the destination for numeric and named designs", () => {
    expect(designLinkLabel("Mẫu 29")).toBe("Xem mẫu 29");
    expect(designLinkLabel("yabai01")).toBe("Xem mẫu yabai01");
  });
});
