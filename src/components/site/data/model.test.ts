import { describe, expect, it } from "vitest";

import { SITE_LOCALES } from "@/i18n/site/routing";
import { createSiteTranslator } from "@/i18n/site/translator";
import {
  AMENITY_CODES,
  PAYMENT_CODES,
  amenityCode,
  dataLang,
  designAlt,
  designLabel,
  designLinkLabel,
  groupServices,
  listItems,
  mapsHref,
  paymentCode,
  pickDistinct,
  pickLocalized,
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

const common = { vi: createSiteTranslator("vi", "site.common"), ja: createSiteTranslator("ja", "site.common") };
const siteService = (id: string): SiteService => toSiteService(service(id), "vi")!;

describe("site data model", () => {
  describe("pickLocalized", () => {
    it("takes the first non-empty trimmed string of the locale's chain", () => {
      const chains = { ja: [null, " ", " 博多 ", "x"], vi: [undefined, 3, "Hà Nội"] };
      expect(pickLocalized("ja", chains)).toBe("博多");
      expect(pickLocalized("vi", chains)).toBe("Hà Nội");
      expect(pickLocalized("vi", { ja: ["a"], vi: [null, ""] })).toBeNull();
    });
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
    it("reads hours and the amenity and payment codes", () => {
      expect(toSiteSalon(HOME)).toEqual({
        hours: { open: "09:00", close: "23:00", lastBooking: "22:00" },
        amenities: ["WIFI", "REFRESHMENTS", "PHONE_CHARGING", "LUGGAGE_STORAGE"],
        payments: ["CASH", "PAYPAY", "VISA", "MASTERCARD"],
      });
    });

    it("drops unknown codes, normalises case and never repeats a code", () => {
      const salon = toSiteSalon({
        salon: { ...HOME.salon, amenities: ["WIFI", "SPA_JACUZZI", 7, "wifi"], paymentMethods: ["CASH", "BITCOIN", "jcb", "AMEX"] },
      });
      expect(salon?.amenities).toEqual(["WIFI"]);
      expect(salon?.payments).toEqual(["CASH", "JCB", "AMEX"]);
      expect(amenityCode("luggage_storage")).toBe("LUGGAGE_STORAGE");
      expect(amenityCode("SAUNA")).toBeNull();
      expect(paymentCode("PayPay")).toBe("PAYPAY");
      expect(paymentCode("CRYPTO")).toBeNull();
    });

    it("drops only the hours it cannot read", () => {
      expect(toSiteSalon({ salon: { amenities: ["WIFI"] } })).toEqual({ hours: null, amenities: ["WIFI"], payments: [] });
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

    it("has a label for every code in both locales", () => {
      for (const locale of SITE_LOCALES) {
        for (const code of AMENITY_CODES) expect(common[locale].has(`amenity.${code}`), `${locale} ${code}`).toBe(true);
        for (const code of PAYMENT_CODES) expect(common[locale].has(`payment.${code}`), `${locale} ${code}`).toBe(true);
      }
      expect(common.ja("amenity.LUGGAGE_STORAGE")).toBe("荷物のお預かり");
      expect(common.vi("amenity.LUGGAGE_STORAGE")).toBe("Gửi hành lý");
      expect(common.vi("payment.AMEX")).toBe("American Express");
    });
  });

  describe("toSiteService", () => {
    it("reads the production service", () => {
      expect(toSiteService(service("s1", { sale: { saleId: "x", name: "Sale", price: 8980, endsAt: null } }), "vi")).toEqual({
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

    it("picks the name per locale: ja nameJa, name, localizedName; vi localizedName, name, nameJa", () => {
      const raw = service("s9", { nameJa: "ジェル", name: "Gel name", localizedName: "Sơn gel" });
      expect(toSiteService(raw, "ja")?.name).toBe("ジェル");
      expect(toSiteService(raw, "vi")?.name).toBe("Sơn gel");
      expect(toSiteService({ ...raw, nameJa: null }, "ja")?.name).toBe("Gel name");
      expect(toSiteService({ ...raw, nameJa: null, name: "" }, "ja")?.name).toBe("Sơn gel");
      expect(toSiteService({ ...raw, localizedName: undefined }, "vi")?.name).toBe("Gel name");
      expect(toSiteService({ ...raw, localizedName: undefined, name: " " }, "vi")?.name).toBe("ジェル");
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
      expect(toSiteService(raw, "vi")).toMatchObject({
        branchId: "b1",
        durationMinutes: 0,
        warrantyDays: 0,
        highlights: ["OK"],
        imageUrl: null,
        sale: null,
      });
    });

    it("rejects a service without an id, a name or a readable price", () => {
      for (const locale of SITE_LOCALES) {
        expect(toSiteService(service("s3", { id: "" }), locale)).toBeNull();
        expect(toSiteService(service("s3", { name: "", nameJa: null }), locale)).toBeNull();
        expect(toSiteService(service("s3", { price: Number.NaN }), locale)).toBeNull();
        expect(toSiteService(service("s3", { price: -1 }), locale)).toBeNull();
        expect(toSiteService(service("s3", { active: false }), locale)).toBeNull();
      }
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
      const groups = groupServices(categories, list, "vi");
      expect(groups.map((group) => group.name)).toEqual(["大人気ネイルメニュー", "オフのみ", "その他", null]);
      expect(groups[0].services.map((item) => item.id)).toEqual(["s2", "s1"]);
      expect(groups[3]).toEqual({ id: "other", name: null, services: [siteService("s4"), siteService("s6")] });
    });

    it("picks the group name per locale and never shows a code", () => {
      const named = [{ id: "c", code: "NAIL_REMOVAL", nameJa: "オフ", nameVi: "Tháo nail", localizedName: "Tháo nail (vi)", name: "Off", services: [service("s1")] }];
      expect(groupServices(named, [], "ja")[0].name).toBe("オフ");
      expect(groupServices(named, [], "vi")[0].name).toBe("Tháo nail (vi)");
      expect(groupServices([{ ...named[0], localizedName: null }], [], "vi")[0].name).toBe("Tháo nail");
      expect(groupServices([{ ...named[0], nameJa: null }], [], "ja")[0].name).toBe("Off");
      // A NAIL_REMOVAL-style category with no name at all is dropped and its services fall to the leftover group.
      const bare = [{ id: "c", code: "NAIL_REMOVAL", services: [service("s1")] }];
      for (const locale of SITE_LOCALES) {
        const groups = groupServices(bare, [siteService("s1")], locale);
        expect(groups).toEqual([{ id: "other", name: null, services: [siteService("s1")] }]);
        expect(JSON.stringify(groups)).not.toContain("NAIL_REMOVAL");
      }
      expect(common.vi("otherGroup")).toBe("Dịch vụ khác");
      expect(common.ja("otherGroup")).toBe("その他のメニュー");
    });

    it("prefers the branch list copy and never puts a service in two groups", () => {
      const listed = { ...siteService("s1"), branchId: "branch-1" };
      const twice = [
        { id: "a", name: "A", sortOrder: 0, services: [service("s1")] },
        { id: "b", name: "B", sortOrder: 1, services: [service("s1"), service("s2")] },
      ];
      const groups = groupServices(twice, [listed, siteService("s2")], "vi");
      expect(groups.map((group) => group.services.map((item) => item.id))).toEqual([["s1"], ["s2"]]);
      expect(groups[0].services[0].branchId).toBe("branch-1");
    });

    it("joins serviceIds when a category lists them", () => {
      const groups = groupServices([{ id: "a", name: "A", serviceIds: ["s2"] }], [siteService("s1"), siteService("s2")], "vi");
      expect(groups.map((group) => [group.name, group.services.map((item) => item.id)])).toEqual([
        ["A", ["s2"]],
        [null, ["s1"]],
      ]);
    });

    it("falls back to one group from the services when categories are missing", () => {
      expect(groupServices([], list, "ja")).toEqual([{ id: "other", name: null, services: list }]);
    });

    it("uses the embedded services when the service list is missing", () => {
      const groups = groupServices(categories, [], "vi");
      expect(groups.map((group) => group.services.length)).toEqual([2, 1, 1]);
    });

    it("is empty when there is nothing to show", () => {
      expect(groupServices([], [], "vi")).toEqual([]);
    });
  });

  describe("toSiteDesign", () => {
    it("reads a numeric name as a number, and the photos and price", () => {
      for (const locale of SITE_LOCALES) {
        expect(toSiteDesign(DESIGN, locale)).toEqual({
          id: DESIGN.id,
          title: null,
          number: "29",
          imageUrl: `${MEDIA}/93ba/public-content`,
          images: [`${MEDIA}/93ba/public-content`],
          price: 8980,
          sale: null,
          relatedService: null,
        });
      }
    });

    it("picks the name per locale: ja nameJa, nameVi, title, name; vi localizedName, nameVi, title, name, nameJa", () => {
      const raw = { ...DESIGN, nameJa: "桜", nameVi: "Hoa anh đào", localizedName: "Hoa (vi)", title: "Sakura", name: "sakura" };
      expect(toSiteDesign(raw, "ja")?.title).toBe("桜");
      expect(toSiteDesign(raw, "vi")?.title).toBe("Hoa (vi)");
      expect(toSiteDesign({ ...raw, nameJa: null }, "ja")?.title).toBe("Hoa anh đào");
      expect(toSiteDesign({ ...raw, localizedName: null }, "vi")?.title).toBe("Hoa anh đào");
      expect(toSiteDesign({ ...raw, nameJa: null, nameVi: null }, "ja")?.title).toBe("Sakura");
      expect(toSiteDesign({ id: "j", nameJa: "桜" }, "vi")?.title).toBe("桜");
      expect(toSiteDesign({ ...DESIGN, localizedName: "yabai01" }, "vi")).toMatchObject({ title: "yabai01", number: null });
    });

    it("keeps legacy fields and leaves an unnamed design without a title or number", () => {
      const legacy = toSiteDesign({ id: "legacy", name: "Legacy", imageUrl: "/legacy.webp", indicativePrice: -1 }, "vi");
      expect(legacy).toMatchObject({ title: "Legacy", number: null, imageUrl: "/legacy.webp", images: ["/legacy.webp"], price: null });
      expect(toSiteDesign({ id: "anon", imageUrl: "/a.webp" }, "ja")).toMatchObject({ title: null, number: null });
    });

    it("leaves the photo null when the design has none", () => {
      expect(toSiteDesign({ id: "bare", localizedName: "Bare" }, "vi")).toMatchObject({ imageUrl: null, images: [] });
    });

    it("reads the related service and the sale", () => {
      const design = toSiteDesign(
        {
          ...DESIGN,
          sale: { price: 7980, endsAt: "2026-12-31T00:00:00Z" },
          relatedService: service("s1", { branchId: HAKATA.id }),
        },
        "ja",
      );
      expect(design?.sale).toEqual({ price: 7980, endsAt: "2026-12-31T00:00:00Z" });
      expect(design?.relatedService).toMatchObject({ id: "s1", branchId: HAKATA.id, durationMinutes: 180 });
    });

    it("rejects a design without an id", () => {
      expect(toSiteDesign({ ...DESIGN, id: null }, "vi")).toBeNull();
      expect(toSiteDesign("29", "vi")).toBeNull();
    });
  });

  // Review R-8: one label and one alt for a design everywhere, never "Mẫu nail Mẫu 29" or "Xem Mẫu 29".
  describe("design labels", () => {
    const numbered = { title: null, number: "29" };
    const named = { title: "yabai01", number: null };
    const unnamed = { title: null, number: null };

    it("names a numbered design once in its label, link label and alt", () => {
      expect(designLabel(numbered, common.vi)).toBe("Mẫu 29");
      expect(designLinkLabel(numbered, common.vi)).toBe("Xem mẫu 29");
      expect(designAlt(numbered, common.vi)).toBe("Mẫu nail 29");
      expect(designLabel(numbered, common.ja)).toBe("デザイン No.29");
      expect(designLinkLabel(numbered, common.ja)).toBe("ネイルデザイン No.29を見る");
      expect(designAlt(numbered, common.ja)).toBe("ネイルデザイン No.29");
    });

    it("keeps a named design's name", () => {
      expect(designLabel(named, common.vi)).toBe("yabai01");
      expect(designLinkLabel(named, common.vi)).toBe("Xem mẫu yabai01");
      expect(designAlt(named, common.vi)).toBe("Mẫu nail yabai01");
      expect(designLinkLabel(named, common.ja)).toBe("「yabai01」のデザインを見る");
      expect(designAlt(named, common.ja)).toBe("ネイルデザイン「yabai01」");
      expect(designLinkLabel({ title: "Mẫu hoa", number: null }, common.vi)).toBe("Xem mẫu hoa");
    });

    it("names a design without any name from the catalogue, never toNailDesignCard's Vietnamese", () => {
      expect(designLabel(unnamed, common.vi)).toBe("Mẫu nail YABAI");
      expect(designLabel(unnamed, common.ja)).toBe("YABAIのネイルデザイン");
      expect(designAlt(unnamed, common.ja)).toBe("ネイルデザイン「YABAIのネイルデザイン」");
    });

    it("works on the mapper's output", () => {
      const design = toSiteDesign(DESIGN, "vi")!;
      expect(designLinkLabel(design, common.vi)).toBe("Xem mẫu 29");
      expect(designAlt(design, common.vi)).toBe("Mẫu nail 29");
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
    const promotion = {
      id: "p1",
      code: "WINTER",
      title: "Giảm 10%",
      localizedName: "Giảm 10%",
      discountPercent: 10,
      validTo: "2026-12-31T14:59:59.000Z",
    };

    it("reads the /promotions shape (no nameJa): the Vietnamese title in both locales", () => {
      for (const locale of SITE_LOCALES) {
        expect(toSitePromotion(promotion, locale)).toEqual({ id: "p1", title: "Giảm 10%", validTo: "2026-12-31T14:59:59.000Z" });
      }
    });

    it("picks nameJa on ja and nameVi on vi from the customer-home payload", () => {
      const active = { ...promotion, nameJa: "冬の10%オフ", nameVi: "Ưu đãi mùa đông" };
      expect(toSitePromotion(active, "ja")?.title).toBe("冬の10%オフ");
      expect(toSitePromotion(active, "vi")?.title).toBe("Ưu đãi mùa đông");
    });

    it("keeps a missing end date as null and rejects a promotion without a title", () => {
      expect(toSitePromotion({ id: "p2", localizedName: "冬", validTo: null }, "vi")).toEqual({ id: "p2", title: "冬", validTo: null });
      expect(toSitePromotion({ id: "p3", title: " " }, "ja")).toBeNull();
    });
  });

  describe("toHomeFeed", () => {
    it("reads banners, ignores their links, and leaves a meaningless alt to the catalogue", () => {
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
        { id: HOME.heroBanners[0].id, imageUrl: `${MEDIA}/a8f3/public-content`, alt: null },
        { id: "b2", imageUrl: `${MEDIA}/b2/public-content`, alt: "Mẫu nail mùa đông" },
      ]);
      expect(JSON.stringify(feed)).not.toContain("bing.com");
      expect(feed.notices).toEqual([{ id: "a1", title: "Nghỉ lễ 31/12" }]);
      expect(common.vi("bannerAlt")).toBe("Mẫu nail tại YABAI");
      expect(common.ja("bannerAlt")).toBe("YABAIのネイルデザイン");
    });

    it("is empty for the declared-but-wrong frontend type and for nothing", () => {
      expect(toHomeFeed({ hero: {}, sections: [], generatedAt: "x" })).toEqual({ banners: [], notices: [] });
      expect(toHomeFeed(undefined)).toEqual({ banners: [], notices: [] });
    });
  });

  describe("text helpers", () => {
    it("detects Japanese and Vietnamese text", () => {
      expect(textLang("博多店")).toBe("ja");
      expect(textLang("💝【人気No.1】")).toBe("ja");
      expect(textLang("ネイル")).toBe("ja");
      expect(textLang("Dịch vụ")).toBe("vi");
      expect(textLang("Mẫu 29")).toBe("vi");
      expect(textLang("yabai01")).toBeUndefined();
    });

    it("sets lang only for text in the other language than the page", () => {
      expect(dataLang("博多店", "vi")).toBe("ja");
      expect(dataLang("博多店", "ja")).toBeUndefined();
      expect(dataLang("Giảm 10%", "ja")).toBe("vi");
      expect(dataLang("Giảm 10%", "vi")).toBeUndefined();
      expect(dataLang("PayPay", "ja")).toBeUndefined();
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
