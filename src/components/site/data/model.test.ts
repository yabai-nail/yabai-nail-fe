import { describe, expect, it } from "vitest";

import {
  OTHER_GROUP_NAME,
  SITE_CITY,
  amenityLabel,
  designAlt,
  designLinkLabel,
  formatDate,
  formatDuration,
  groupServices,
  joinNames,
  listItems,
  mapsHref,
  paymentLabel,
  pickDistinct,
  sortBranches,
  telHref,
  textLang,
  toHomeFeed,
  toSiteBranch,
  toSiteDesign,
  toSitePromotion,
  toSiteReview,
  toSiteSalon,
  toSiteService,
  type SiteService,
} from "./model";

// Real-shaped fixtures: the production JSON of 2026-11-29 (design.md section 0.1).
const MEDIA = "https://apiyabai.tedo.vn/api/v1/media";

const HAKATA = {
  id: "bee49259-b4fc-4caa-b06b-7be362b99e06",
  createdAt: "2026-11-09T08:06:38.581Z",
  updatedAt: "2026-11-28T09:02:57.579Z",
  version: 4,
  name: "博多店",
  address: "福岡県福岡市博多区博多駅南1-10-18-4F",
  timezone: "Asia/Tokyo",
  phone: "050-6872-5942",
  accessNote: "博多駅から徒歩3分",
  active: true,
  imageUrl: null,
  deletedAt: null,
};

const TENJIN = {
  ...HAKATA,
  id: "a4079696-9c8e-459d-966c-1d168dbf6a0f",
  name: "天神店",
  address: "天神2丁目3-10 天神パインクレスト 901号",
  accessNote: "天神駅から徒歩3分",
};

const HOME = {
  selectedBranch: HAKATA,
  salon: {
    branchId: HAKATA.id,
    openingHours: { openTime: "09:00", closeTime: "23:00", lastBookingTime: "22:00" },
    amenities: ["WIFI", "REFRESHMENTS", "PHONE_CHARGING", "LUGGAGE_STORAGE"],
    paymentMethods: ["CASH", "PAYPAY", "VISA", "MASTERCARD"],
  },
  heroContent: { title: "Yabai Nail", locale: "vi" },
  heroBanners: [
    {
      id: "ad74dddd-0d6a-4e9a-aadc-45bacaca4ee6",
      imageUrl: `${MEDIA}/a8f3/public-content`,
      title: "nail",
      link: "https://www.bing.com/images/search?view=detailV2",
    },
  ],
  announcements: [],
  activePromotions: [],
  nextAppointment: null,
};

const service = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  createdAt: "2026-11-09T08:37:21.701Z",
  version: 7,
  name: `💝【人気No.1】長さ出し10本★マグネット ${id}`,
  nameJa: `💝【人気No.1】長さ出し10本★マグネット ${id}`,
  durationMinutes: 180,
  warrantyDays: 7,
  price: 10480,
  description: "",
  highlights: ["持ち込みデザインOK", "パーツ・ストーンつけ放題"],
  imageUrl: `${MEDIA}/${id}/public-content`,
  categoryId: "5a4d5f31-8e0d-4f2c-a549-e38e612e3c89",
  serviceType: "BASE",
  active: true,
  sale: null,
  ...extra,
});

const DESIGN = {
  id: "47490fb0-7fb9-4405-aa3e-ec53ca550218",
  localizedName: "29",
  thumbnailUrl: `${MEDIA}/93ba/public-content`,
  tags: [],
  title: "29",
  images: [`${MEDIA}/93ba/public-content`],
  nameJa: null,
  nameVi: "29",
  status: "PUBLISHED",
  styles: [],
  indicativePrice: 8980,
  sale: null,
};

const siteService = (id: string): SiteService => toSiteService(service(id))!;

describe("site data model", () => {
  it("names the city once", () => {
    expect(SITE_CITY).toBe("Fukuoka");
  });

  describe("listItems", () => {
    it("normalises a bare array, an { items } page and anything else", () => {
      expect(listItems([HAKATA])).toEqual([HAKATA]);
      expect(listItems({ items: [HAKATA], pageInfo: { hasNextPage: false } })).toEqual([HAKATA]);
      expect(listItems({ designs: [], items: [DESIGN], facets: {} })).toEqual([DESIGN]);
      expect(listItems(undefined)).toEqual([]);
      expect(listItems(null)).toEqual([]);
      expect(listItems({ items: "nope" })).toEqual([]);
    });
  });

  describe("toSiteBranch", () => {
    it("reads the production branch, including imageUrl", () => {
      expect(toSiteBranch(HAKATA)).toEqual({
        id: HAKATA.id,
        name: "博多店",
        address: "福岡県福岡市博多区博多駅南1-10-18-4F",
        timezone: "Asia/Tokyo",
        phone: "050-6872-5942",
        accessNote: "博多駅から徒歩3分",
        imageUrl: null,
      });
      expect(toSiteBranch({ ...HAKATA, imageUrl: `${MEDIA}/shop/public-content` })?.imageUrl).toBe(
        `${MEDIA}/shop/public-content`,
      );
    });

    it("drops missing and null fields instead of printing them", () => {
      expect(toSiteBranch({ id: "b", name: "Shop" })).toEqual({
        id: "b",
        name: "Shop",
        address: "",
        timezone: "",
        phone: null,
        accessNote: null,
        imageUrl: null,
      });
      expect(toSiteBranch({ ...HAKATA, phone: "  ", accessNote: null })).toMatchObject({ phone: null, accessNote: null });
    });

    it("rejects records without an id or a name, inactive branches and non-objects", () => {
      expect(toSiteBranch({ ...HAKATA, id: undefined })).toBeNull();
      expect(toSiteBranch({ ...HAKATA, name: "" })).toBeNull();
      expect(toSiteBranch({ ...HAKATA, active: false })).toBeNull();
      expect(toSiteBranch(null)).toBeNull();
      expect(toSiteBranch([HAKATA])).toBeNull();
    });
  });

  // Code-point order is the backend's `ORDER BY name` and booking step 1's
  // order, so every page defaults to the same branch: 博多店 (review R-2).
  it("sorts branches by name in code-point order, 博多店 first, without mutating the input", () => {
    const list = [toSiteBranch(TENJIN)!, toSiteBranch(HAKATA)!];
    expect(sortBranches(list).map((branch) => branch.name)).toEqual(["博多店", "天神店"]);
    expect(sortBranches([...list].reverse()).map((branch) => branch.name)).toEqual(["博多店", "天神店"]);
    expect(list.map((branch) => branch.name)).toEqual(["天神店", "博多店"]);
  });

  it("does not use locale collation for branch names", () => {
    const named = (name: string) => toSiteBranch({ ...HAKATA, id: name, name })!;
    expect(sortBranches([named("b"), named("B"), named("a"), named("Ä")]).map((branch) => branch.name)).toEqual([
      "B",
      "a",
      "b",
      "Ä",
    ]);
  });

  describe("toSiteSalon", () => {
    it("reads hours and labels amenities and payments", () => {
      expect(toSiteSalon(HOME)).toEqual({
        hours: { open: "09:00", close: "23:00", lastBooking: "22:00" },
        amenities: ["Wi-Fi", "Đồ uống", "Sạc điện thoại", "Gửi hành lý"],
        payments: ["Tiền mặt", "PayPay", "Visa", "Mastercard"],
      });
    });

    it("drops unknown amenity and payment codes", () => {
      const salon = toSiteSalon({
        salon: { ...HOME.salon, amenities: ["WIFI", "SPA_JACUZZI", 7], paymentMethods: ["CASH", "BITCOIN", "JCB", "AMEX"] },
      });
      expect(salon?.amenities).toEqual(["Wi-Fi"]);
      expect(salon?.payments).toEqual(["Tiền mặt", "JCB", "American Express"]);
    });

    it("drops only the hours it cannot read", () => {
      expect(toSiteSalon({ salon: { amenities: ["WIFI"] } })).toEqual({ hours: null, amenities: ["Wi-Fi"], payments: [] });
      expect(toSiteSalon({ salon: { openingHours: { openTime: "10:00" } } })?.hours).toBeNull();
      expect(toSiteSalon({ salon: { openingHours: { openTime: "10:00", closeTime: "20:00" } } })?.hours).toEqual({
        open: "10:00",
        close: "20:00",
        lastBooking: null,
      });
    });

    it("is null without a salon", () => {
      expect(toSiteSalon({ hero: {}, sections: [] })).toBeNull();
      expect(toSiteSalon(undefined)).toBeNull();
    });
  });

  describe("toSiteService", () => {
    it("reads the production service", () => {
      expect(toSiteService(service("s1", { sale: { saleId: "x", name: "Sale", price: 8980, endsAt: null } }))).toEqual({
        id: "s1",
        branchId: "",
        name: "💝【人気No.1】長さ出し10本★マグネット s1",
        price: 10480,
        durationMinutes: 180,
        warrantyDays: 7,
        highlights: ["持ち込みデザインOK", "パーツ・ストーンつけ放題"],
        imageUrl: `${MEDIA}/s1/public-content`,
        sale: { price: 8980, endsAt: null },
      });
    });

    it("drops missing and invalid fields", () => {
      const raw = service("s2", {
        branchId: "b1",
        durationMinutes: null,
        warrantyDays: undefined,
        highlights: ["", null, "OK"],
        imageUrl: null,
        sale: { price: "free" },
      });
      expect(toSiteService(raw)).toMatchObject({
        branchId: "b1",
        durationMinutes: 0,
        warrantyDays: 0,
        highlights: ["OK"],
        imageUrl: null,
        sale: null,
      });
    });

    it("rejects a service without an id, a name or a readable price", () => {
      expect(toSiteService(service("s3", { id: "" }))).toBeNull();
      expect(toSiteService(service("s3", { name: "", nameJa: null }))).toBeNull();
      expect(toSiteService(service("s3", { price: Number.NaN }))).toBeNull();
      expect(toSiteService(service("s3", { price: -1 }))).toBeNull();
      expect(toSiteService(service("s3", { active: false }))).toBeNull();
    });
  });

  describe("groupServices", () => {
    // Production: category ids do not join to service.categoryId; only the
    // embedded services[] says who belongs where.
    const categories = [
      { id: "c-other", name: "その他", localizedName: "その他", sortOrder: 3, services: [service("s5")] },
      { id: "c-pop", name: "大人気ネイルメニュー", sortOrder: 0, serviceIds: [], services: [service("s2"), service("s1")] },
      { id: "c-empty", name: "ハンド付替えオフ", sortOrder: 2, services: [] },
      { id: "c-off", name: "オフのみ", sortOrder: 1, services: [service("s3")] },
    ];
    const list = ["s1", "s2", "s3", "s4", "s5", "s6"].map(siteService);

    it("orders groups by sortOrder, keeps API order inside, drops empty groups and collects leftovers last", () => {
      const groups = groupServices(categories, list);
      expect(groups.map((group) => group.name)).toEqual(["大人気ネイルメニュー", "オフのみ", "その他", OTHER_GROUP_NAME]);
      expect(groups[0].services.map((item) => item.id)).toEqual(["s2", "s1"]);
      expect(groups[3]).toEqual({ id: "other", name: "Dịch vụ khác", services: [siteService("s4"), siteService("s6")] });
    });

    it("prefers the branch list copy and never puts a service in two groups", () => {
      const listed = { ...siteService("s1"), branchId: "branch-1" };
      const twice = [
        { id: "a", name: "A", sortOrder: 0, services: [service("s1")] },
        { id: "b", name: "B", sortOrder: 1, services: [service("s1"), service("s2")] },
      ];
      const groups = groupServices(twice, [listed, siteService("s2")]);
      expect(groups.map((group) => group.services.map((item) => item.id))).toEqual([["s1"], ["s2"]]);
      expect(groups[0].services[0].branchId).toBe("branch-1");
    });

    it("joins serviceIds when a category lists them", () => {
      const groups = groupServices([{ id: "a", name: "A", serviceIds: ["s2"] }], [siteService("s1"), siteService("s2")]);
      expect(groups.map((group) => [group.name, group.services.map((item) => item.id)])).toEqual([
        ["A", ["s2"]],
        [OTHER_GROUP_NAME, ["s1"]],
      ]);
    });

    it("falls back to one group from the services when categories are missing", () => {
      expect(groupServices([], list)).toEqual([{ id: "other", name: OTHER_GROUP_NAME, services: list }]);
    });

    it("uses the embedded services when the service list is missing", () => {
      const groups = groupServices(categories, []);
      expect(groups.map((group) => group.services.length)).toEqual([2, 1, 1]);
    });

    it("is empty when there is nothing to show", () => {
      expect(groupServices([], [])).toEqual([]);
    });
  });

  describe("toSiteDesign", () => {
    it("shows a numeric name as Mẫu 29 and reads the photos and price", () => {
      expect(toSiteDesign(DESIGN)).toEqual({
        id: DESIGN.id,
        displayName: "Mẫu 29",
        imageUrl: `${MEDIA}/93ba/public-content`,
        images: [`${MEDIA}/93ba/public-content`],
        price: 8980,
        sale: null,
        relatedService: null,
      });
    });

    it("keeps a non-numeric name and falls back across legacy fields", () => {
      expect(toSiteDesign({ ...DESIGN, localizedName: "yabai01" })?.displayName).toBe("yabai01");
      const legacy = toSiteDesign({ id: "legacy", name: "Legacy", imageUrl: "/legacy.webp", indicativePrice: -1 });
      expect(legacy).toMatchObject({ displayName: "Legacy", imageUrl: "/legacy.webp", images: ["/legacy.webp"], price: null });
    });

    it("leaves the photo null when the design has none", () => {
      expect(toSiteDesign({ id: "bare", localizedName: "Bare" })).toMatchObject({ imageUrl: null, images: [] });
    });

    it("reads the related service and the sale", () => {
      const design = toSiteDesign({
        ...DESIGN,
        sale: { price: 7980, endsAt: "2026-12-31T00:00:00Z" },
        relatedService: service("s1", { branchId: HAKATA.id }),
      });
      expect(design?.sale).toEqual({ price: 7980, endsAt: "2026-12-31T00:00:00Z" });
      expect(design?.relatedService).toMatchObject({ id: "s1", branchId: HAKATA.id, durationMinutes: 180 });
    });

    it("rejects a design without an id", () => {
      expect(toSiteDesign({ ...DESIGN, id: null })).toBeNull();
      expect(toSiteDesign("29")).toBeNull();
    });
  });

  // Review R-8: one label and one alt for a design everywhere, never "Mẫu nail Mẫu 29" or "Xem Mẫu 29".
  describe("design labels", () => {
    it("names a numbered design once in its link label and alt", () => {
      expect(designLinkLabel("Mẫu 29")).toBe("Xem mẫu 29");
      expect(designAlt("Mẫu 29")).toBe("Mẫu nail 29");
    });

    it("keeps a named design's name", () => {
      expect(designLinkLabel("yabai01")).toBe("Xem mẫu yabai01");
      expect(designAlt("yabai01")).toBe("Mẫu nail yabai01");
    });

    it("works on the mapper's output", () => {
      const design = toSiteDesign(DESIGN)!;
      expect(designLinkLabel(design.displayName)).toBe("Xem mẫu 29");
      expect(designAlt(design.displayName)).toBe("Mẫu nail 29");
    });
  });

  describe("toSiteReview", () => {
    const review = {
      displayName: "Khách",
      avatarUrl: null,
      rating: 5,
      comment: "Đẹp",
      managerReply: "Cảm ơn",
      createdAt: "2026-11-20T03:00:00.000Z",
    };

    it("keys a review without an id by createdAt and index", () => {
      expect(toSiteReview(review, 2)).toEqual({
        key: "2026-11-20T03:00:00.000Z-2",
        name: "Khách",
        avatarUrl: null,
        rating: 5,
        comment: "Đẹp",
        reply: "Cảm ơn",
        createdAt: "2026-11-20T03:00:00.000Z",
      });
    });

    it("drops missing optional fields and rejects unreadable reviews", () => {
      expect(toSiteReview({ ...review, comment: undefined, managerReply: null }, 0)).toMatchObject({ comment: "", reply: null });
      expect(toSiteReview({ ...review, displayName: "" }, 0)).toBeNull();
      expect(toSiteReview({ ...review, rating: "5" }, 0)).toBeNull();
      expect(toSiteReview({ ...review, rating: 9 }, 0)).toBeNull();
      expect(toSiteReview({ ...review, createdAt: null }, 0)).toBeNull();
    });
  });

  describe("toSitePromotion", () => {
    it("reads the real promotion shape", () => {
      expect(
        toSitePromotion({
          id: "p1",
          code: "WINTER",
          title: "Giảm 10%",
          localizedName: "Giảm 10%",
          discountPercent: 10,
          validTo: "2026-12-31T14:59:59.000Z",
        }),
      ).toEqual({ id: "p1", title: "Giảm 10%", validTo: "2026-12-31T14:59:59.000Z" });
    });

    it("keeps a missing end date as null and rejects a promotion without a title", () => {
      expect(toSitePromotion({ id: "p2", localizedName: "冬", validTo: null })).toEqual({ id: "p2", title: "冬", validTo: null });
      expect(toSitePromotion({ id: "p3", title: " " })).toBeNull();
    });
  });

  describe("toHomeFeed", () => {
    it("reads banners, ignores their links, and gives a meaningful alt", () => {
      const feed = toHomeFeed({
        ...HOME,
        heroBanners: [
          ...HOME.heroBanners,
          { id: "b2", imageUrl: `${MEDIA}/b2/public-content`, title: "Mẫu nail mùa đông" },
          { id: "b3", imageUrl: null, title: "No photo" },
        ],
        announcements: [{ id: "a1", title: "Nghỉ lễ 31/12" }, { id: "a2", title: "" }],
      });
      expect(feed.banners).toEqual([
        { id: HOME.heroBanners[0].id, imageUrl: `${MEDIA}/a8f3/public-content`, alt: "Mẫu nail tại YABAI" },
        { id: "b2", imageUrl: `${MEDIA}/b2/public-content`, alt: "Mẫu nail mùa đông" },
      ]);
      expect(JSON.stringify(feed)).not.toContain("bing.com");
      expect(feed.notices).toEqual([{ id: "a1", title: "Nghỉ lễ 31/12" }]);
    });

    it("is empty for the declared-but-wrong frontend type and for nothing", () => {
      expect(toHomeFeed({ hero: {}, sections: [], generatedAt: "x" })).toEqual({ banners: [], notices: [] });
      expect(toHomeFeed(undefined)).toEqual({ banners: [], notices: [] });
    });
  });

  describe("formatting", () => {
    it("tags Japanese text only", () => {
      expect(textLang("博多店")).toBe("ja");
      expect(textLang("💝【人気No.1】")).toBe("ja");
      expect(textLang("ネイル")).toBe("ja");
      expect(textLang("Dịch vụ")).toBeUndefined();
      expect(textLang("Mẫu 29")).toBeUndefined();
    });

    it("builds a Google Maps search link", () => {
      expect(mapsHref("福岡県福岡市博多区博多駅南1-10-18-4F")).toBe(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("福岡県福岡市博多区博多駅南1-10-18-4F")}`,
      );
    });

    it("builds a tel link from digits, keeping a leading +", () => {
      expect(telHref("050-6872-5942")).toBe("tel:05068725942");
      expect(telHref(" +81 50 6872 5942 ")).toBe("tel:+815068725942");
    });

    it("formats durations without printing 0 or NaN", () => {
      expect(formatDuration(180)).toBe("180 phút");
      expect(formatDuration(0)).toBe("");
      expect(formatDuration(Number.NaN)).toBe("");
    });

    it("formats dates as dd/MM/yyyy in Asia/Tokyo", () => {
      expect(formatDate("2026-11-29T20:00:00.000Z")).toBe("30/11/2026");
      expect(formatDate("not a date")).toBe("");
    });

    it("labels amenity and payment codes from the copy deck", () => {
      expect(amenityLabel("WIFI")).toBe("Wi-Fi");
      expect(amenityLabel("LUGGAGE_STORAGE")).toBe("Gửi hành lý");
      expect(amenityLabel("UNKNOWN")).toBeNull();
      expect(paymentLabel("AMEX")).toBe("American Express");
      expect(paymentLabel("CRYPTO")).toBeNull();
    });

    it("joins names with và", () => {
      expect(joinNames([])).toBe("");
      expect(joinNames(["博多店"])).toBe("博多店");
      expect(joinNames(["博多店", "天神店"])).toBe("博多店 và 天神店");
      expect(joinNames(["A", "B", "C"])).toBe("A, B và C");
    });
  });

  describe("pickDistinct", () => {
    type Item = { id: string; url: string | null };
    const items: Item[] = [
      { id: "1", url: "u1" },
      { id: "2", url: null },
      { id: "3", url: "u1" },
      { id: "4", url: "u2" },
      { id: "5", url: "u3" },
      { id: "6", url: "u4" },
    ];

    it("never returns a used or repeated URL, and records what it picks", () => {
      const used = new Set<string>(["u2"]);
      const first = pickDistinct(items, (item) => item.url, used, 2);
      expect(first.map((item) => item.id)).toEqual(["1", "5"]);
      const second = pickDistinct(items, (item) => item.url, used, 5);
      expect(second.map((item) => item.id)).toEqual(["6"]);
      expect([...used]).toEqual(["u2", "u1", "u3", "u4"]);
    });

    it("returns fewer than asked when the supply runs out", () => {
      expect(pickDistinct(items, (item) => item.url, new Set(), 0)).toEqual([]);
      expect(pickDistinct<Item>([], (item) => item.url, new Set(), 3)).toEqual([]);
    });
  });
});

