import { renderSite } from "@/components/site/test-utils";
import { describe, expect, it } from "vitest";

import { _HomePage } from "./component";
import {
  HAKATA,
  copyFor,
  designs,
  failed,
  group,
  loading,
  ready,
  review,
  service,
  today,
} from "./home-fixtures.test-utils";
import { buildHomeModel, type HomeInputs } from "./home-model";

const noop = () => {};

const render = (overrides: Partial<HomeInputs> = {}) =>
  renderSite(
    <_HomePage model={buildHomeModel(today(overrides))} onRetryBranches={noop} onRetryPrices={noop} />,
  );

/** The section ids in page order. */
const sectionIds = (html: string) =>
  Array.from(html.matchAll(/<section[^>]*\sid="([^"]+)"/g), (match) => match[1]);

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    // Tags become spaces: close the gap a tag leaves before punctuation.
    .replace(/ ([.,])/g, "$1")
    .trim();

/** The markup of one section, by id. */
const section = (html: string, id: string) => {
  const start = html.indexOf(`id="${id}"`);
  const next = html.indexOf("<section", start);
  return html.slice(start, next < 0 ? undefined : next);
};

const expectClean = (html: string) => {
  const plain = text(html);
  for (const bad of ["undefined", "null", "NaN", "[object Object]"]) expect(plain).not.toContain(bad);
};

const EMPTY_FEED = { banners: [], notices: [] };
const BOOKING = `/vi/booking/services?branchId=${HAKATA.id}`;

describe("_HomePage with today's data", () => {
  const html = render();

  it("renders one main#main with the sections in the order that sells (critique item 9)", () => {
    expect(count(html, /<main\b/g)).toBe(1);
    expect(html).toContain('<main id="main"');
    expect(sectionIds(html)).toEqual(["hero", "designs", "prices", "why", "visit", "booking-guide"]);
  });

  it("has exactly one h1, with the owner-approved wording (review R-4)", () => {
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(text(html)).toContain("Nail theo mẫu bạn chọn, ngay tại Fukuoka");
    expect(text(html)).not.toMatch(/đúng mẫu/);
  });

  it("uses one wording per action (review R-6, critique item 22)", () => {
    const filled = Array.from(html.matchAll(/class="site-btn site-btn--primary[^"]*"[^>]*>([^<]+)</g), (m) => m[1]);

    expect(new Set(filled)).toEqual(new Set(["Đặt lịch"]));
    expect(html).not.toContain("Đặt lịch ngay");
    expect(text(html)).not.toMatch(/Xem bộ sưu tập|Xem tất cả mẫu/);
    expect(text(section(html, "hero"))).toContain("Xem mẫu nail");
  });

  it("carries the shown branch into booking (critique item 21)", () => {
    expect(count(section(html, "hero"), new RegExp(`href="${BOOKING.replace(/[?]/g, "\\?")}"`, "g"))).toBe(1);
    expect(section(html, "booking-guide")).toContain(`href="${BOOKING}"`);
  });

  it("states the decision facts in the hero, from the data (critique items 4, 5)", () => {
    const hero = text(section(html, "hero"));

    for (const fact of ["3 phút đi bộ từ 博多駅 · 天神駅", "23:00 博多店 mở cửa đến", "7 ngày bảo hành cho bộ nail", "PayPay và Tiền mặt · Visa · Mastercard"]) {
      expect(hero).toContain(fact);
    }
    expect(hero).not.toMatch(/¥|dịch vụ trong bảng giá|mẫu nail để chọn/);
  });

  it("draws the collection as a band of linked photos with no captions (critique item 10)", () => {
    const band = section(html, "designs");

    expect(count(band, /<img\b/g)).toBe(5);
    expect(band).not.toContain("site-card");
    expect(band).toContain('aria-label="Xem mẫu 1"');
    expect(text(band)).toContain("30 mẫu · giá tham khảo ¥8.080–¥10.980. Chọn mẫu bạn thích rồi đặt lịch.");
  });

  it("lists the cheapest featured set first, with one photo and its detail crop", () => {
    const prices = section(html, "prices");

    expect(text(prices).indexOf("¥7.480")).toBeLessThan(text(prices).indexOf("¥7.980"));
    expect(text(prices)).not.toContain("¥200");
    expect(count(prices, /<img\b/g)).toBe(2);
    expect(prices).toMatch(/aria-hidden="true"[^>]*>\s*<span[^>]*><img\salt=""/);
  });

  it("shows the access moment instead of a nail photo in the branches (critique item 13)", () => {
    const visit = section(html, "visit");

    expect(visit).not.toContain("<img");
    expect(text(visit)).toContain("3 phút đi bộ từ 博多駅 · 天神駅");
  });

  it("merges the steps and the questions with no photograph (critique item 9)", () => {
    const guide = section(html, "booking-guide");

    expect(guide).not.toContain("<img");
    expect(count(guide, /<li\b/g)).toBe(3);
    expect(text(guide)).toContain("Tùy gói, từ 150 đến 210 phút.");
    expect(text(guide)).toContain("Tôi muốn đổi hoặc hủy lịch thì làm sao?");
  });

  it("marks Japanese with lang=ja", () => {
    expect(html).toMatch(/lang="ja"[^>]*>博多店</);
    expect(html).toMatch(/lang="ja"[^>]*>天神駅</);
    expect(html).toMatch(/lang="ja"[^>]*>福岡のネイルサロン</);
  });

  it("loads only the hero photo eagerly, and prints no raw value", () => {
    expect(count(html, /loading="eager"/g)).toBe(1);
    expect(count(section(html, "hero"), /loading="eager"/g)).toBe(1);
    expectClean(html);
  });
});

describe("_HomePage states", () => {
  it("loading: keeps the h1 and the action, reserves the photo, announces the load", () => {
    const html = render({ branches: loading([]), feed: loading(EMPTY_FEED), designs: loading([]), menu: loading([]) });

    expect(text(html)).toContain("Nail theo mẫu bạn chọn");
    expect(html).toContain('href="/vi/booking/services"');
    expect(html).toContain("Đang tải…");
    expect(html).not.toContain("<img");
    expectClean(html);
  });

  it("statement hero: no photo and no collection; the facts still follow on a phone", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready([]) });

    expect(section(html, "hero")).not.toContain("<img");
    expect(sectionIds(html)).toContain("facts");
    expect(sectionIds(html)).not.toContain("designs");
    expectClean(html);
  });

  it("visit error: the error line and a retry button", () => {
    const html = render({ branches: failed([]) });

    expect(text(html)).toContain("Không tải được thông tin chi nhánh.");
    expect(html).toMatch(/<button[^>]*>[^<]*Thử lại/);
  });

  it("no branches: the visit empty state and no price section", () => {
    const html = render({ branches: ready([]) });

    expect(text(html)).toContain("Chưa có chi nhánh nào nhận đặt lịch trực tuyến.");
    expect(sectionIds(html)).not.toContain("prices");
  });

  it("prices empty and error", () => {
    expect(text(render({ menu: ready([group("empty", [])]) }))).toContain("Chi nhánh này chưa công bố bảng giá trực tuyến.");
    expect(text(render({ menu: failed([]) }))).toContain("Không tải được bảng giá.");
  });

  it("prices without photos draw no frame", () => {
    const html = render({ menu: ready([group("main", [service(1, { imageUrl: null }), service(2, { imageUrl: null })])]) });

    expect(section(html, "prices")).not.toContain("<img");
  });

  it("no warranty in the featured sets: the warranty pillar and fact are left out", () => {
    const html = render({ menu: ready([group("main", [service(1, { warrantyDays: 0 })])]) });

    expect(text(section(html, "why"))).not.toContain("bảo hành");
    expect(text(section(html, "hero"))).not.toContain("bảo hành");
  });

  it("few designs: the why photo is left out, never repeated", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready(designs(6)) });

    expect(section(html, "why")).not.toContain("<img");
    expectClean(html);
  });

  it("reviews and promotions appear only with real data", () => {
    const html = render({
      reviews: ready([{ ...review(1), reply: "ありがとうございます" }]),
      promotions: ready([{ id: "p1", title: "冬のキャンペーン", validTo: "2026-12-24T03:00:00.000Z" }]),
    });

    expect(sectionIds(html)).toEqual(["hero", "designs", "prices", "why", "visit", "reviews", "promotions", "booking-guide"]);
    expect(text(html)).toContain("5/5 · 01/11/2026");
    expect(text(html)).toContain("Đến 24/12/2026");
    expectClean(html);
  });
});

describe("_HomePage in ja", () => {
  const ja = copyFor("ja");
  const renderJa = (overrides: Partial<HomeInputs> = {}) =>
    renderSite(
      <_HomePage model={buildHomeModel(today({ ...ja, ...overrides }))} onRetryBranches={noop} onRetryPrices={noop} />,
      { locale: "ja" },
    );
  const html = renderJa();
  const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

  /** text() without any space: Japanese has none, and tags would add them. */
  const flat = (markup: string) => text(markup).replace(/\s+/g, "");

  it("draws the Japanese copy in the same section order", () => {
    expect(sectionIds(html)).toEqual(["hero", "designs", "prices", "why", "visit", "booking-guide"]);
    const plain = flat(html);
    for (const line of [
      "選んだデザインで、福岡のネイル",
      "おすすめデザイン",
      "30点のデザインを、参考価格¥8,080〜¥10,980でご紹介しています。",
      "メニュー・料金",
      "博多店の料金です。",
      "YABAIの特長",
      "店舗・営業時間",
      "分（博多駅・天神駅から徒歩）",
      "ご予約の流れ",
      "メニューにより150〜210分です。",
    ]) {
      expect(plain).toContain(line);
    }
  });

  it("marks the h1's phrases for iOS Safari (plan section 8)", () => {
    expect(html).toMatch(
      /<h1[^>]*><span class="site-ph[^"]*">選んだ<\/span><span class="site-ph[^"]*">デザインで、<\/span><span class="site-ph[^"]*">福岡のネイル<\/span><\/h1>/,
    );
  });

  it("uses the one CTA wording and Latin kickers (Q-7)", () => {
    const filled = Array.from(html.matchAll(/class="site-btn site-btn--primary[^"]*"[^>]*>([^<]+)</g), (m) => m[1]);

    expect(new Set(filled)).toEqual(new Set(["予約する"]));
    for (const kicker of ["Gallery", "Menu &amp; Price", "Why YABAI", "Access", "How to book", "FAQ"]) {
      expect(html).toMatch(new RegExp(`font-display italic[^"]*"[^>]*>(<span[^>]*></span>)?${kicker}<`));
    }
    // The tategaki stays Japanese: set vertically it labels the photo, it does not repeat the h1 (review ja-h).
    expect(html).toMatch(/lang="ja"[^>]*>ネイルケア・ネイルデザイン</);
  });

  it("states the facts in Japanese, with ja prices and durations", () => {
    const hero = flat(section(html, "hero"));
    for (const fact of ["3分博多駅・天神駅から徒歩", "23:00博多店の閉店", "7日間施術後の保証", "PayPay現金・Visa・Mastercardにも対応"]) {
      expect(hero).toContain(fact);
    }
    expect(text(section(html, "prices"))).toMatch(/180分・7日間保証/);
    expect(text(section(html, "prices"))).toContain("¥7,480");
  });

  it("prints no Vietnamese, links under /ja, and no raw value", () => {
    // Shows the context of a leak, markup and attributes included.
    expect(html.match(new RegExp(`.{0,60}${VIETNAMESE.source}.{0,20}`, "i"))?.[0]).toBeUndefined();
    const hrefs = Array.from(html.matchAll(/href="([^"]+)"/g), (match) => match[1]).filter((href) => href.startsWith("/"));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(href).toMatch(/^\/ja(\/|$|\?)/);
    expectClean(html);
  });

  it("states and optional sections in Japanese", () => {
    expect(text(renderJa({ branches: failed([]) }))).toContain("店舗情報を読み込めませんでした。");
    expect(text(renderJa({ menu: failed([]) }))).toContain("料金表を読み込めませんでした。");
    expect(text(renderJa({ menu: ready([group("empty", [])]) }))).toContain("この店舗の料金は、まだオンラインで公開していません。");
    expect(text(renderJa({ branches: ready([]) }))).toContain("オンライン予約を受け付けている店舗はまだありません。");

    const withData = renderJa({
      reviews: ready([{ ...review(1), comment: "とても綺麗でした。", reply: "ありがとうございます" }]),
      promotions: ready([{ id: "p1", title: "冬のキャンペーン", validTo: "2026-12-24T03:00:00.000Z" }]),
    });
    expect(flat(withData)).toContain("お客様の声");
    expect(flat(withData)).toContain("YABAIからの返信：ありがとうございます");
    expect(flat(withData)).toContain("キャンペーン：冬のキャンペーン（12月24日まで）");
    expect(flat(withData)).toContain("2026年12月24日まで");
    expect(flat(withData)).toContain("5/5・2026年11月1日");
  });
});
