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
} from "./home-model";

const expectNoRepeats = (urls: string[]) => {
  expect(new Set(urls).size).toBe(urls.length);
};

// ---- tests ----

describe("buildHomeModel: distinct photos", () => {
  it("never places one photo URL twice across hero, visit, prices and gallery", () => {
    const model = buildHomeModel(today());
    const urls = placedPhotoUrls(model);

    expect(model.hero.variant).toBe("strip");
    expect(urls).toHaveLength(4 + 1 + 2 + 3);
    expectNoRepeats(urls);
  });

  it("puts banners first in the hero, then the newest designs, linked to /designs and /designs/{id}", () => {
    const model = buildHomeModel(today());

    expect(model.hero.frames.map((frame) => frame.key)).toEqual([
      "banner-banner-1",
      "design-design-1",
      "design-design-2",
      "design-design-3",
    ]);
    expect(model.hero.frames[0]).toMatchObject({ href: "/designs", alt: "Mẫu nail tại YABAI" });
    expect(model.hero.frames[1]).toMatchObject({
      href: "/designs/design-1",
      alt: "Mẫu nail Mẫu 1",
      linkLabel: "Xem mẫu 1",
    });
  });

  it("skips a design whose photo is already a banner, and a branch photo already used", () => {
    const shared = `${MEDIA}/design-1/public-content`;
    const model = buildHomeModel(
      today({
        feed: ready({ banners: [banner(1, shared)], notices: [] }),
        branches: ready([branch(HAKATA.id, HAKATA.name, `${MEDIA}/design-2/public-content`), TENJIN]),
      }),
    );
    const urls = placedPhotoUrls(model);

    expectNoRepeats(urls);
    expect(model.hero.frames.map((frame) => frame.src)).toEqual([
      shared,
      `${MEDIA}/design-2/public-content`,
      `${MEDIA}/design-3/public-content`,
      `${MEDIA}/design-4/public-content`,
    ]);
    // The branch photo is taken by the hero, so visit falls back to the next design.
    expect(model.visit.status === "ready" && model.visit.photo?.src).toBe(
      `${MEDIA}/design-5/public-content`,
    );
  });

  it("uses the first branch's own photo for visit when it has one", () => {
    const photo = `${MEDIA}/branch-first/public-content`;
    const [first, second] = sortBranches([TENJIN, HAKATA]);
    const model = buildHomeModel(
      today({ branches: ready([second, branch(first.id, first.name, photo)]) }),
    );

    expect(model.visit.status).toBe("ready");
    if (model.visit.status !== "ready") return;
    expect(model.visit.photo).toMatchObject({
      src: photo,
      alt: `Chi nhánh ${first.name}`,
      href: "/branches",
    });
    // The design that would have gone to visit goes to the gallery instead.
    expect(model.gallery.status === "ready" && model.gallery.photos[0].src).toBe(
      `${MEDIA}/design-4/public-content`,
    );
  });

  it("leaves out designs that have no photo", () => {
    const noPhoto: SiteDesign = { ...design(99), imageUrl: null, images: [] };
    const model = buildHomeModel(today({ designs: ready([noPhoto, ...designs(6)]) }));

    expect(placedPhotoUrls(model).some((url) => url.includes("design-99"))).toBe(false);
    expect(model.gallery.status === "ready" && model.gallery.count).toBe(6);
  });
});

describe("buildHomeModel: hero", () => {
  it.each([
    { count: 0, list: [] as SiteBranch[], text: TAIL },
    { count: 1, list: [HAKATA], text: `Chi nhánh 博多店. ${TAIL}` },
    {
      count: 3,
      list: [HAKATA, TENJIN, branch("c", "小倉店")],
      text: `3 chi nhánh tại Fukuoka. ${TAIL}`,
    },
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

  it("reserves the strip while banners or designs load", () => {
    expect(buildHomeModel(today({ feed: loading({ banners: [], notices: [] }) })).hero.variant).toBe(
      "loading",
    );
    expect(buildHomeModel(today({ designs: loading([]) })).hero.variant).toBe("loading");
  });

  it("falls back to the statement hero when there are no photos", () => {
    const empty = buildHomeModel(
      today({ feed: ready({ banners: [], notices: [] }), designs: ready([]) }),
    );
    const errored = buildHomeModel(
      today({ feed: failed({ banners: [], notices: [] }), designs: failed([]) }),
    );

    for (const model of [empty, errored]) {
      expect(model.hero.variant).toBe("statement");
      expect(model.hero.frames).toEqual([]);
      expect(model.gallery.status).toBe("hidden");
    }
  });

  it("falls back to the statement hero with a single photo, and gives that photo to visit", () => {
    const model = buildHomeModel(
      today({ feed: ready({ banners: [], notices: [] }), designs: ready(designs(1)) }),
    );

    expect(model.hero.variant).toBe("statement");
    expect(model.visit.status === "ready" && model.visit.photo?.src).toBe(
      `${MEDIA}/design-1/public-content`,
    );
  });

  it("still draws the strip from designs when the banners fail", () => {
    const model = buildHomeModel(today({ feed: failed({ banners: [], notices: [] }) }));

    expect(model.hero.variant).toBe("strip");
    expect(model.hero.frames).toHaveLength(4);
  });
});

describe("buildHomeModel: notice line", () => {
  const promotion = (validTo: string | null): SitePromotion => ({
    id: "promo-1",
    title: "冬のキャンペーン",
    validTo,
  });

  it("shows nothing today (no announcements, no promotions)", () => {
    expect(buildHomeModel(today()).hero.notice).toBeNull();
  });

  it("uses the first announcement first", () => {
    const model = buildHomeModel(
      today({
        feed: ready({ banners: [banner(1)], notices: [{ id: "n1", title: "年末年始のお知らせ" }, { id: "n2", title: "x" }] }),
        promotions: ready([promotion("2026-12-24T03:00:00.000Z")]),
      }),
    );

    expect(model.hero.notice).toEqual([{ text: "年末年始のお知らせ", data: true }]);
  });

  it("falls back to the first promotion with its end date", () => {
    const model = buildHomeModel(today({ promotions: ready([promotion("2026-12-24T03:00:00.000Z")]) }));

    expect(piecesText(model.hero.notice ?? [])).toBe("Ưu đãi: 冬のキャンペーン, đến 24/12");
    expect(model.hero.notice?.find((piece) => piece.data)?.text).toBe("冬のキャンペーン");
  });

  it("leaves the date out when validTo is null", () => {
    const model = buildHomeModel(today({ promotions: ready([promotion(null)]) }));

    expect(piecesText(model.hero.notice ?? [])).toBe("Ưu đãi: 冬のキャンペーン");
  });

  it("renders nothing while the feed loads, and uses the promotion when the feed fails", () => {
    const promotions = ready([promotion(null)]);

    expect(
      buildHomeModel(today({ feed: loading({ banners: [], notices: [] }), promotions })).hero.notice,
    ).toBeNull();
    expect(
      piecesText(
        buildHomeModel(today({ feed: failed({ banners: [], notices: [] }), promotions })).hero.notice ?? [],
      ),
    ).toBe("Ưu đãi: 冬のキャンペーン");
  });
});

describe("buildHomeModel: visit", () => {
  it("shows at most 2 branches sorted by name, with their salons", () => {
    const third = branch("c", "小倉店");
    const model = buildHomeModel(today({ branches: ready([TENJIN, third, HAKATA]) }));
    const sorted = sortBranches([TENJIN, third, HAKATA]);

    expect(model.visit.status).toBe("ready");
    if (model.visit.status !== "ready") return;
    expect(model.visit.branches.map((item) => item.branch.id)).toEqual(
      sorted.slice(0, 2).map((item) => item.id),
    );
    expect(model.visit.total).toBe(3);
    expect(model.visit.linkLabel).toBe("Xem tất cả 3 chi nhánh");
  });

  it("uses the plain link label with 2 branches and passes the salon states through", () => {
    const model = buildHomeModel(today({ salons: { [HAKATA.id]: undefined, [TENJIN.id]: null } }));

    expect(model.visit.status).toBe("ready");
    if (model.visit.status !== "ready") return;
    expect(model.visit.linkLabel).toBe("Xem tất cả chi nhánh");
    expect(model.visit.branches.map((item) => item.salon)).toEqual(
      sortBranches([HAKATA, TENJIN]).map((item) => (item.id === HAKATA.id ? undefined : null)),
    );
  });

  it("maps loading, error and 0 branches to their states", () => {
    expect(buildHomeModel(today({ branches: loading([]) })).visit.status).toBe("loading");
    expect(buildHomeModel(today({ branches: failed([]) })).visit.status).toBe("error");
    expect(buildHomeModel(today({ branches: ready([]) })).visit.status).toBe("empty");
  });

  it("waits for the photo while designs load, and has none when nothing is left", () => {
    const pending = buildHomeModel(today({ designs: loading([]) }));
    const none = buildHomeModel(today({ feed: ready({ banners: [], notices: [] }), designs: ready([]) }));

    expect(pending.visit.status === "ready" && pending.visit.photo).toBeUndefined();
    expect(none.visit.status === "ready" && none.visit.photo).toBeNull();
  });
});

describe("buildHomeModel: prices", () => {
  it("uses the first branch by name and the first non-empty group, capped at 6 rows", () => {
    const model = buildHomeModel(today());
    const first = sortBranches([TENJIN, HAKATA])[0];

    expect(model.prices.status).toBe("ready");
    if (model.prices.status !== "ready") return;
    expect(model.prices.branch.id).toBe(first.id);
    expect(model.prices.groupName).toBe("カテゴリ main");
    expect(model.prices.rows).toHaveLength(6);
    expect(model.prices.rows[0]).toMatchObject({
      href: `/booking?branchId=${first.id}&serviceId=service-1`,
      ariaLabel: `Đặt lịch ${service(1).name}`,
    });
  });

  it.each([
    { images: 2, services: [service(1), service(2), service(3)], expected: ["service-1", "service-2"] },
    {
      images: 2,
      services: [service(1, { imageUrl: null }), service(2), service(3)],
      expected: ["service-2", "service-3"],
    },
    {
      images: 1,
      services: [service(1, { imageUrl: null }), service(2), service(3, { imageUrl: null })],
      expected: ["service-2"],
    },
    {
      images: 0,
      services: [service(1, { imageUrl: null }), service(2, { imageUrl: null })],
      expected: [],
    },
  ])("takes the pair from the rows shown ($images images)", ({ services, expected }) => {
    const model = buildHomeModel(today({ menu: ready([group("main", services)]) }));

    expect(model.prices.status).toBe("ready");
    if (model.prices.status !== "ready") return;
    expect(model.prices.photos.map((photo) => photo.key)).toEqual(
      expected.map((id) => `service-${id}`),
    );
    for (const photo of model.prices.photos) {
      expect(photo.href).toMatch(/^\/booking\?branchId=.+&serviceId=service-\d+$/);
      expect(photo.alt).toMatch(/^Ảnh dịch vụ /);
    }
  });

  it("never takes a pair photo from beyond the 6 rows shown", () => {
    const services = [
      ...Array.from({ length: 6 }, (_, index) => service(index + 1, { imageUrl: null })),
      service(7),
    ];
    const model = buildHomeModel(today({ menu: ready([group("main", services)]) }));

    expect(model.prices.status === "ready" && model.prices.photos).toEqual([]);
  });

  it("maps loading, error and empty menus to their states", () => {
    expect(buildHomeModel(today({ menu: loading([]) })).prices.status).toBe("loading");
    expect(buildHomeModel(today({ menu: failed([]) })).prices.status).toBe("error");
    expect(buildHomeModel(today({ menu: ready([group("empty", [])]) })).prices).toMatchObject({
      status: "empty",
      branch: { id: sortBranches([TENJIN, HAKATA])[0].id },
    });
    expect(buildHomeModel(today({ branches: ready([]) })).prices).toEqual({
      status: "empty",
      branch: null,
    });
    expect(buildHomeModel(today({ branches: loading([]) })).prices.status).toBe("loading");
    expect(buildHomeModel(today({ branches: failed([]) })).prices.status).toBe("error");
  });
});

describe("buildHomeModel: gallery", () => {
  it("takes the next 3 unused designs with the count and the lowest indicative price", () => {
    const model = buildHomeModel(today());

    expect(model.gallery.status).toBe("ready");
    if (model.gallery.status !== "ready") return;
    expect(model.gallery.photos.map((photo) => photo.href)).toEqual([
      "/designs/design-5",
      "/designs/design-6",
      "/designs/design-7",
    ]);
    expect(model.gallery.photos[0]).toMatchObject({ linkLabel: "Xem mẫu 5", alt: "Mẫu nail Mẫu 5" });
    expect(model.gallery.count).toBe(30);
    expect(model.gallery.minPrice).toBe(8080);
  });

  it("never takes its headline price from the ¥200 add-on list (A-8)", () => {
    const model = buildHomeModel(
      today({ menu: ready([group("main", [service(1, { price: 200 }), service(2)])]) }),
    );

    expect(model.gallery.status === "ready" && model.gallery.minPrice).toBe(8080);
    // The ¥200 service is only a ruled price row, never a headline.
    expect(model.prices.status === "ready" && model.prices.rows[0].service.price).toBe(200);
  });

  it("uses a sale price when lower, and drops the price when no design has one", () => {
    const onSale: SiteDesign = { ...design(1), sale: { price: 5980, endsAt: null } };
    const priced = buildHomeModel(today({ designs: ready([onSale, ...designs(8).slice(1)]) }));
    const unpriced = buildHomeModel(
      today({ designs: ready(designs(8).map((item) => ({ ...item, price: null }))) }),
    );

    expect(priced.gallery.status === "ready" && priced.gallery.minPrice).toBe(5980);
    expect(unpriced.gallery.status === "ready" && unpriced.gallery.minPrice).toBeNull();
  });

  it("shows fewer photos when the hero and visit took the rest", () => {
    const model = buildHomeModel(today({ feed: ready({ banners: [], notices: [] }), designs: ready(designs(6)) }));

    expect(model.gallery.status === "ready" && model.gallery.photos.map((photo) => photo.href)).toEqual([
      "/designs/design-6",
    ]);
  });

  it("is hidden when no unused design is left, on error and with no designs; loading while designs load", () => {
    expect(
      buildHomeModel(today({ feed: ready({ banners: [], notices: [] }), designs: ready(designs(5)) })).gallery
        .status,
    ).toBe("hidden");
    expect(buildHomeModel(today({ designs: failed([]) })).gallery.status).toBe("hidden");
    expect(buildHomeModel(today({ designs: ready([]) })).gallery.status).toBe("hidden");
    expect(buildHomeModel(today({ designs: loading([]) })).gallery.status).toBe("loading");
  });
});

describe("buildHomeModel: reviews", () => {
  it("is hidden with 0 reviews (today), while loading and on error", () => {
    expect(buildHomeModel(today()).reviews).toEqual({ show: false });
    expect(buildHomeModel(today({ reviews: loading([review(1)]) })).reviews).toEqual({ show: false });
    expect(buildHomeModel(today({ reviews: failed([review(1)]) })).reviews).toEqual({ show: false });
  });

  it("shows up to 3 reviews when at least 1 exists", () => {
    const one = buildHomeModel(today({ reviews: ready([review(1)]) }));
    const many = buildHomeModel(today({ reviews: ready([1, 2, 3, 4].map(review)) }));

    expect(one.reviews).toEqual({ show: true, reviews: [review(1)] });
    expect(many.reviews.show && many.reviews.reviews).toHaveLength(3);
  });
});

describe("designLinkLabel", () => {
  it("names the destination for numeric and named designs", () => {
    expect(designLinkLabel("Mẫu 29")).toBe("Xem mẫu 29");
    expect(designLinkLabel("yabai01")).toBe("Xem mẫu yabai01");
  });
});
