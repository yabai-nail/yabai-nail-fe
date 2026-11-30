import { describe, expect, it } from "vitest";

import { sortBranches } from "@/components/site/data";
import type { SiteBranch, SiteDesign, SitePromotion } from "@/components/site/data";
import { formatList } from "@/components/site/format";

import {
  HAKATA,
  common,
  copyFor,
  MEDIA,
  SET_PRICES,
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
  removals,
  review,
  salon,
  service,
  sets,
  tenjinSalon,
  today,
  vi,
} from "./home-fixtures.test-utils";
import {
  bookingStartHref,
  buildHomeModel,
  designAlt,
  designLinkLabel,
  heroSubline,
  parseAccess,
  piecesText,
  placedPhotoUrls,
  type FactCell,
} from "./home-model";

const EMPTY_FEED = { banners: [], notices: [] };
const designUrl = (n: number) => `${MEDIA}/design-${n}/public-content`;
const cellOf = (cells: ReadonlyArray<FactCell>, key: FactCell["key"]) =>
  cells.find((cell) => cell.key === key);

describe("buildHomeModel: photos in page order", () => {
  it("places 8 distinct photos: hero, the 5-photo band, one service photo, the why photo", () => {
    const model = buildHomeModel(today());
    const urls = placedPhotoUrls(model);

    expect(urls).toHaveLength(8);
    expect(new Set(urls).size).toBe(8);
    expect(model.hero.photo).toMatchObject({ key: "banner-banner-1", href: "/designs" });
    expect(model.collection.status === "ready" && model.collection.photos.map((photo) => photo.src)).toEqual(
      [1, 2, 3, 4, 5].map(designUrl),
    );
    expect(model.why.photo?.src).toBe(designUrl(6));
  });

  it("never stands a nail photo in for a branch (critique item 13)", () => {
    const model = buildHomeModel(today());

    expect(model.visit.status === "ready" && model.visit.photo).toBeNull();
  });

  it("uses the first branch's own photo when the data has one", () => {
    const photo = `${MEDIA}/branch-hakata/public-content`;
    const model = buildHomeModel(today({ branches: ready([TENJIN, branch(HAKATA.id, HAKATA.name, photo)]) }));

    expect(model.visit.status === "ready" && model.visit.photo).toMatchObject({
      src: photo,
      alt: "Chi nhánh 博多店",
      href: "/branches",
    });
  });

  it("skips a design whose photo the banner already shows, and designs with no photo", () => {
    const noPhoto: SiteDesign = { ...design(99), imageUrl: null, images: [] };
    const model = buildHomeModel(
      today({
        feed: ready({ banners: [banner(1, designUrl(1))], notices: [] }),
        designs: ready([noPhoto, ...designs(12)]),
      }),
    );

    expect(model.collection.status === "ready" && model.collection.photos[0].src).toBe(designUrl(2));
    expect(model.collection.status === "ready" && model.collection.count).toBe(12);
    expect(placedPhotoUrls(model).some((url) => url.includes("design-99"))).toBe(false);
  });

  it("waits with every design slot while banners or designs load", () => {
    const model = buildHomeModel(today({ designs: loading([]) }));

    expect(model.hero.variant).toBe("loading");
    expect(model.collection.status).toBe("loading");
    expect(model.why.photo).toBeUndefined();
  });

  it("falls back to the statement hero when there is no photo at all", () => {
    for (const overrides of [
      { feed: ready(EMPTY_FEED), designs: ready([]) },
      { feed: failed(EMPTY_FEED), designs: failed([]) },
    ]) {
      const model = buildHomeModel(today(overrides));
      expect(model.hero).toMatchObject({ variant: "statement", photo: null });
      expect(model.collection.status).toBe("hidden");
      expect(model.why.photo).toBeNull();
    }
  });
});

describe("buildHomeModel: hero", () => {
  it.each([
    { count: 0, list: [] as SiteBranch[], text: TAIL },
    { count: 1, list: [HAKATA], text: `Chi nhánh 博多店. ${TAIL}` },
    { count: 3, list: [HAKATA, TENJIN, branch("c", "小倉店")], text: `3 chi nhánh tại Fukuoka. ${TAIL}` },
  ])("writes the sub-line for $count branches", ({ list, text }) => {
    expect(piecesText(heroSubline(list, vi))).toBe(text);
  });

  it("writes the 2-branch sub-line, 博多店 first (review R-2), each name as data", () => {
    const pieces = heroSubline([TENJIN, HAKATA], vi);

    expect(piecesText(pieces)).toBe(`2 chi nhánh: ${formatList(["博多店", "天神店"], "vi")}. ${TAIL}`);
    expect(pieces.filter((piece) => piece.data).map((piece) => piece.text)).toEqual(["博多店", "天神店"]);
  });

  it("links booking to the branch the price section shows (critique item 21)", () => {
    const model = buildHomeModel(today());

    expect(model.hero.bookingHref).toBe(`/booking/services?branchId=${HAKATA.id}`);
    expect(model.guide.bookingHref).toBe(model.hero.bookingHref);
    expect(buildHomeModel(today({ branches: failed([]) })).hero.bookingHref).toBe("/booking/services");
    expect(bookingStartHref(null)).toBe("/booking/services");
  });
});

describe("buildHomeModel: facts band (critique item 5)", () => {
  it("states the walk, the latest closing time, the warranty and the payments from the data", () => {
    const model = buildHomeModel(today());

    expect(model.facts.status).toBe("ready");
    if (model.facts.status !== "ready") return;
    const cells = model.facts.cells;
    expect(cells.map((cell) => cell.key)).toEqual(["walk", "hours", "warranty", "payments"]);
    expect(cellOf(cells, "walk")).toEqual({
      key: "walk",
      value: "3 phút",
      label: [
        { text: "đi bộ từ " },
        { text: "博多駅", data: true },
        { text: " · " },
        { text: "天神駅", data: true },
      ],
    });
    expect(cellOf(cells, "hours")).toEqual({
      key: "hours",
      value: "23:00",
      label: [{ text: "博多店", data: true }, { text: " mở cửa đến" }],
    });
    expect(cellOf(cells, "warranty")).toMatchObject({ value: "7 ngày" });
    expect(cellOf(cells, "payments")).toEqual({
      key: "payments",
      value: "PayPay",
      label: [{ text: "và Tiền mặt · Visa · Mastercard" }],
    });
  });

  it("states only the payments every branch accepts (review R2-2)", () => {
    const model = buildHomeModel(
      today({ salons: { [HAKATA.id]: salon, [TENJIN.id]: { ...tenjinSalon, payments: ["CASH", "VISA"] } } }),
    );

    expect(model.facts.status).toBe("ready");
    if (model.facts.status !== "ready") return;
    expect(cellOf(model.facts.cells, "payments")).toEqual({
      key: "payments",
      value: "Tiền mặt",
      label: [{ text: "và Visa" }],
    });
  });

  it("prints no count of branches, designs or services, and no 'from' price (critique items 5, 22)", () => {
    const model = buildHomeModel(today());
    const text = model.facts.status === "ready" ? model.facts.cells.map((cell) => cell.value).join(" ") : "";

    expect(text).not.toMatch(/¥|từ/);
  });

  it("drops the walk unless every branch states the same minutes", () => {
    const differ = buildHomeModel(
      today({ branches: ready([HAKATA, { ...TENJIN, accessNote: "天神駅から徒歩5分" }]) }),
    );
    const missing = buildHomeModel(today({ branches: ready([HAKATA, { ...TENJIN, accessNote: null }]) }));

    for (const model of [differ, missing]) {
      expect(model.facts.status === "ready" && model.facts.cells.map((cell) => cell.key)).not.toContain("walk");
    }
  });

  it("waits for every salon, and drops the hours when no salon answers", () => {
    const waiting = buildHomeModel(today({ salons: { [HAKATA.id]: undefined, [TENJIN.id]: salon } }));
    const none = buildHomeModel(today({ salons: { [HAKATA.id]: null, [TENJIN.id]: null } }));

    expect(waiting.facts).toEqual({ status: "loading" });
    expect(none.facts.status === "ready" && none.facts.cells.map((cell) => cell.key)).toEqual(["walk", "warranty"]);
  });

  it("is hidden when no fact is known", () => {
    const model = buildHomeModel(
      today({ branches: ready([]), menu: ready([]), salons: {} }),
    );

    expect(model.facts).toEqual({ status: "hidden" });
  });

  it("reads half- and full-width minutes, and needs a station", () => {
    expect(parseAccess([HAKATA, { ...TENJIN, accessNote: "天神駅から徒歩３分" }])).toEqual({
      minutes: 3,
      stations: ["博多駅", "天神駅"],
    });
    expect(parseAccess([{ ...HAKATA, accessNote: "徒歩3分" }])).toBeNull();
    expect(parseAccess([])).toBeNull();
  });
});

describe("buildHomeModel: prices (critique item 6)", () => {
  it("lists the featured sets cheapest first, so the lowest price is always shown, capped at 6", () => {
    const model = buildHomeModel(today());

    expect(model.prices.status).toBe("ready");
    if (model.prices.status !== "ready") return;
    expect(model.prices.rows.map((row) => row.service.price)).toEqual(
      [...SET_PRICES].sort((a, b) => a - b).slice(0, 6),
    );
    expect(model.prices.rows[0].service.price).toBe(Math.min(...SET_PRICES));
    expect(model.prices.rows[0]).toMatchObject({
      href: `/booking?branchId=${HAKATA.id}&serviceId=service-10`,
      ariaLabel: `Đặt lịch ${service(10).name}`,
    });
  });

  it("never lists the ¥200 add-on sheet or a removal-only row (A-8)", () => {
    const model = buildHomeModel(today());

    expect(model.prices.status === "ready" && model.prices.rows.some((row) => row.service.price <= 4500)).toBe(false);
  });

  it("keeps the API order between equal prices, and uses a lower sale price", () => {
    const onSale = { ...service(1, { price: 9980 }), sale: { price: 6980, endsAt: null } };
    const model = buildHomeModel(
      today({ menu: ready([group("main", [service(2, { price: 8680 }), onSale, service(3, { price: 8680 })])]) }),
    );

    expect(model.prices.status === "ready" && model.prices.rows.map((row) => row.service.id)).toEqual([
      "service-1",
      "service-2",
      "service-3",
    ]);
  });

  it("takes its one photo from the first row shown that has one", () => {
    const withGap = buildHomeModel(
      today({ menu: ready([group("main", [service(1, { price: 7000, imageUrl: null }), service(2, { price: 8000 })])]) }),
    );
    const none = buildHomeModel(today({ menu: ready([group("main", [service(1, { imageUrl: null })])]) }));

    expect(withGap.prices.status === "ready" && withGap.prices.photo?.key).toBe("service-service-2");
    expect(none.prices.status === "ready" && none.prices.photo).toBeNull();
  });

  it("maps loading, error and empty menus to their states", () => {
    expect(buildHomeModel(today({ menu: loading([]) })).prices.status).toBe("loading");
    expect(buildHomeModel(today({ menu: failed([]) })).prices.status).toBe("error");
    expect(buildHomeModel(today({ menu: ready([group("empty", [])]) })).prices.status).toBe("empty");
    expect(buildHomeModel(today({ branches: ready([]) })).prices).toEqual({ status: "empty", branch: null });
  });
});

describe("buildHomeModel: figures come from the featured sets only (review R-3)", () => {
  it("reads the duration range and the warranty from the 10 sets, not the 4 removals or the add-on sheet", () => {
    const model = buildHomeModel(today());

    expect(model.guide.duration).toEqual({ min: 150, max: 210 });
    expect(model.why.warrantyDays).toBe(7);
  });

  it("has no range and no warranty pillar when the featured group has none", () => {
    const model = buildHomeModel(today({ menu: ready([group("off", removals())]) }));

    expect(model.guide.duration).toEqual({ min: 30, max: 40 });
    expect(model.why.warrantyDays).toBeNull();
    expect(buildHomeModel(today({ menu: failed([]) })).guide.duration).toBeNull();
  });

  it("uses the first non-empty group, whatever comes after it", () => {
    const model = buildHomeModel(today({ menu: ready([group("main", sets()), group("off", removals())]) }));

    expect(model.guide.duration).toEqual({ min: 150, max: 210 });
  });
});

describe("buildHomeModel: collection", () => {
  it("states the count and the indicative price range of the designs", () => {
    const model = buildHomeModel(today());

    expect(model.collection).toMatchObject({ status: "ready", count: 30, minPrice: 8080, maxPrice: 10980 });
  });

  it("drops the range when no design has a price", () => {
    const model = buildHomeModel(today({ designs: ready(designs(8).map((item) => ({ ...item, price: null }))) }));

    expect(model.collection).toMatchObject({ minPrice: null, maxPrice: null });
  });
});

describe("buildHomeModel: notice line", () => {
  const promotion = (validTo: string | null): SitePromotion => ({ id: "promo-1", title: "冬のキャンペーン", validTo });

  it("shows nothing today, the first announcement first, else the first promotion", () => {
    expect(buildHomeModel(today()).hero.notice).toBeNull();
    expect(
      buildHomeModel(
        today({
          feed: ready({ banners: [banner(1)], notices: [{ id: "n1", title: "年末年始のお知らせ" }] }),
          promotions: ready([promotion(null)]),
        }),
      ).hero.notice,
    ).toEqual([{ text: "年末年始のお知らせ", data: true }]);
    expect(piecesText(buildHomeModel(today({ promotions: ready([promotion("2026-12-24T03:00:00.000Z")]) })).hero.notice ?? [])).toBe(
      "Ưu đãi: 冬のキャンペーン, đến 24/12",
    );
  });
});

describe("buildHomeModel: visit", () => {
  it("shows at most 2 branches, 博多店 first, with the access moment", () => {
    const third = branch("c", "小倉店");
    const model = buildHomeModel(today({ branches: ready([TENJIN, third, HAKATA]) }));

    expect(model.visit.status).toBe("ready");
    if (model.visit.status !== "ready") return;
    expect(model.visit.branches.map((item) => item.branch.id)).toEqual(
      sortBranches([TENJIN, third, HAKATA]).slice(0, 2).map((item) => item.id),
    );
    expect(model.visit.linkLabel).toBe("Xem tất cả 3 chi nhánh");
    expect(model.visit.access?.minutes).toBe(3);
  });

  it("maps loading, error and 0 branches to their states", () => {
    expect(buildHomeModel(today({ branches: loading([]) })).visit.status).toBe("loading");
    expect(buildHomeModel(today({ branches: failed([]) })).visit.status).toBe("error");
    expect(buildHomeModel(today({ branches: ready([]) })).visit.status).toBe("empty");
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

describe("buildHomeModel in ja", () => {
  const ja = copyFor("ja");
  const model = buildHomeModel(today(ja));
  const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

  it("writes every sub-line as one Japanese sentence, the names as data", () => {
    expect(piecesText(heroSubline([], ja))).toBe(
      "デザイン、担当スタッフ、ご希望の日時を選んで、アカウント登録なしでオンライン予約いただけます。",
    );
    expect(piecesText(heroSubline([HAKATA], ja))).toMatch(/^博多店で、デザイン/);
    const two = heroSubline([TENJIN, HAKATA], ja);
    expect(piecesText(two)).toMatch(/^博多店、天神店の2店舗で、/);
    expect(two.filter((piece) => piece.data).map((piece) => piece.text)).toEqual(["博多店", "天神店"]);
    expect(piecesText(heroSubline([HAKATA, TENJIN, branch("c", "小倉店")], ja))).toMatch(/^福岡の3店舗で、/);
  });

  it("states the facts in Japanese word order, stations and branch as data", () => {
    expect(model.facts.status).toBe("ready");
    if (model.facts.status !== "ready") return;
    const cells = model.facts.cells;
    expect(cellOf(cells, "walk")).toEqual({
      key: "walk",
      value: "3分",
      label: [{ text: "博多駅", data: true }, { text: "・" }, { text: "天神駅", data: true }, { text: "から徒歩" }],
    });
    expect(cellOf(cells, "hours")?.label).toEqual([{ text: "博多店", data: true }, { text: "の営業終了時間" }]);
    expect(cellOf(cells, "warranty")).toMatchObject({ value: "7日間", label: [{ text: "施術後の保証" }] });
    expect(cellOf(cells, "payments")).toEqual({
      key: "payments",
      value: "PayPay",
      label: [{ text: "現金・Visa・Mastercardにも対応" }],
    });
  });

  it("writes the promotion notice with the ja date", () => {
    const promotion: SitePromotion = { id: "p", title: "冬のキャンペーン", validTo: "2026-12-24T03:00:00.000Z" };
    expect(piecesText(buildHomeModel(today({ ...ja, promotions: ready([promotion]) })).hero.notice ?? [])).toBe(
      "キャンペーン：冬のキャンペーン（12月24日まで）",
    );
  });

  it("labels links and photos in Japanese, with no Vietnamese", () => {
    const withPhoto = buildHomeModel(
      today({ ...ja, branches: ready([TENJIN, branch(HAKATA.id, HAKATA.name, `${MEDIA}/branch-hakata/public-content`)]) }),
    );
    expect(model.prices.status === "ready" && model.prices.rows[0].ariaLabel).toBe(`${service(10).name}を予約する`);
    expect(withPhoto.visit.status === "ready" && withPhoto.visit.photo).toMatchObject({
      alt: "博多店の写真",
      linkLabel: "店舗一覧を見る",
    });
    expect(model.visit.status === "ready" && model.visit.linkLabel).toBe("店舗一覧を見る");
    const labels = [
      ...placedPhotoUrls(model),
      ...(model.collection.status === "ready" ? model.collection.photos.flatMap((photo) => [photo.alt, photo.linkLabel]) : []),
      model.why.photo?.linkLabel ?? "",
    ];
    expect(labels.join(" ")).not.toMatch(VIETNAMESE);
  });
});

describe("design labels (review R-8)", () => {
  it("never doubles the word Mẫu", () => {
    expect(designLinkLabel({ title: null, number: "29" }, common)).toBe("Xem mẫu 29");
    expect(designLinkLabel({ title: "yabai01", number: null }, common)).toBe("Xem mẫu yabai01");
    expect(designAlt({ title: null, number: "29" }, common)).toBe("Mẫu nail 29");
    expect(designAlt({ title: "yabai01", number: null }, common)).toBe("Mẫu nail yabai01");
  });
});
