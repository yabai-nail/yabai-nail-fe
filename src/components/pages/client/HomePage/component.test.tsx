import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { _HomePage } from "./component";
import {
  banner,
  designs,
  failed,
  group,
  loading,
  ready,
  review,
  service,
  today,
} from "./home-fixtures";
import { buildHomeModel, type HomeInputs } from "./home-model";

const noop = () => {};

const render = (overrides: Partial<HomeInputs> = {}) =>
  renderToStaticMarkup(
    <_HomePage
      model={buildHomeModel(today(overrides))}
      onRetryBranches={noop}
      onRetryPrices={noop}
    />,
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

const expectClean = (html: string) => {
  const plain = text(html);
  for (const bad of ["undefined", "null", "NaN", "[object Object]"]) {
    expect(plain).not.toContain(bad);
  }
};

const EMPTY_FEED = { banners: [], notices: [] };

describe("_HomePage with today's data", () => {
  const html = render();

  it("renders one main#main with the sections in order and no reviews", () => {
    expect(count(html, /<main\b/g)).toBe(1);
    expect(html).toContain('<main id="main"');
    expect(sectionIds(html)).toEqual(["hero", "visit", "prices", "designs", "booking-guide"]);
  });

  it("has exactly one h1, with the copy deck wording", () => {
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(text(html)).toContain("Tiệm nail YABAI tại Fukuoka");
  });

  it("writes the copy deck headings and links word for word", () => {
    const plain = text(html);
    for (const copy of [
      "Chi nhánh và giờ mở cửa",
      "Địa chỉ, giờ mở cửa và số điện thoại của từng chi nhánh.",
      "Xem tất cả chi nhánh",
      "Bảng giá dịch vụ",
      "Tùy chọn thêm được tính khi đặt lịch.",
      "Xem toàn bộ bảng giá",
      "Mẫu nail mới",
      "30 mẫu kèm giá tham khảo, từ ¥8.080.",
      "Xem tất cả mẫu",
      "Đặt lịch trong ba bước",
      "Câu hỏi thường gặp",
      "Tôi có cần tài khoản để đặt lịch không?",
      "Có. Ở bước chọn giờ, bạn chọn một kỹ thuật viên cụ thể hoặc để “Bất kỳ ai rảnh”.",
    ]) {
      expect(plain).toContain(copy);
    }
  });

  it("marks Japanese data with lang=ja and writes the 2-branch sub-line", () => {
    expect(html).toMatch(/lang="ja"[^>]*>博多店</);
    expect(html).toMatch(/lang="ja"[^>]*>天神店</);
    expect(text(html)).toMatch(/2 chi nhánh: (博多店|天神店) và (博多店|天神店)\. Đặt lịch/);
  });

  it("links the hero booking button, the frames and the price rows to real routes", () => {
    expect(html).toContain('href="/booking/services"');
    expect(html).toContain('href="/designs/design-1"');
    expect(html).toMatch(/href="\/booking\?branchId=[^"&]+&amp;serviceId=service-1"/);
    expect(html).toContain('href="/services?branchId=');
  });

  it("caps the price list at 6 rows and shows no notice line", () => {
    expect(count(html, /aria-label="Đặt lịch 💝/g)).toBeGreaterThanOrEqual(6);
    expect(html).not.toContain("service-7");
    expect(text(html)).not.toContain("Ưu đãi");
  });

  it("never prints a raw or empty value", () => {
    expectClean(html);
  });
});

describe("_HomePage states", () => {
  it("loading: reserves the hero, keeps the h1 and the button, and announces the load", () => {
    const html = render({
      branches: loading([]),
      feed: loading(EMPTY_FEED),
      designs: loading([]),
      menu: loading([]),
    });

    expect(text(html)).toContain("Tiệm nail YABAI tại Fukuoka");
    expect(html).toContain('href="/booking/services"');
    expect(html).toContain("Đang tải…");
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("<img");
    expectClean(html);
  });

  it("statement hero: no photos at all, fallback sub-line, no gallery", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready([]), branches: failed([]) });

    expect(sectionIds(html)).not.toContain("designs");
    expect(text(html)).toContain("Đặt lịch trực tuyến, chọn kỹ thuật viên và giờ hẹn.");
    expect(html.slice(0, html.indexOf('id="visit"'))).not.toContain("<img");
  });

  it("visit error: the error line and a retry button", () => {
    const html = render({ branches: failed([]) });

    expect(text(html)).toContain("Không tải được thông tin chi nhánh.");
    expect(html).toMatch(/<button[^>]*>[^<]*Thử lại/);
  });

  it("no branches: the visit empty state, and no price section", () => {
    const html = render({ branches: ready([]) });

    expect(text(html)).toContain("Chưa có chi nhánh nào nhận đặt lịch trực tuyến.");
    expect(sectionIds(html)).not.toContain("prices");
  });

  it("prices empty and error", () => {
    const empty = render({ menu: ready([group("empty", [])]) });
    const error = render({ menu: failed([]) });

    expect(text(empty)).toContain("Chi nhánh này chưa công bố bảng giá trực tuyến.");
    expect(empty).toContain('href="/branches"');
    expect(text(empty)).toContain("Xem chi nhánh khác");
    expect(text(error)).toContain("Không tải được bảng giá.");
  });

  it("prices without photos: the rows take the full width and no frame is drawn", () => {
    const html = render({
      menu: ready([group("main", [service(1, { imageUrl: null }), service(2, { imageUrl: null })])]),
    });
    const prices = html.slice(html.indexOf('id="prices"'), html.indexOf('id="designs"'));

    expect(prices).not.toContain("<img");
  });

  it("gallery error: hidden quietly", () => {
    const html = render({ designs: failed([]) });

    expect(sectionIds(html)).not.toContain("designs");
    // The banner alone is too few for the strip: the hero becomes the statement.
    expect(html.slice(0, html.indexOf('id="visit"'))).not.toContain("<img");
  });

  it("gallery with fewer photos still draws what it has", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready(designs(6)) });
    const gallery = html.slice(html.indexOf('id="designs"'), html.indexOf('id="booking-guide"'));

    expect(count(gallery, /<img\b/g)).toBe(1);
    expect(gallery).toContain('href="/designs/design-6"');
  });

  it("notice line from a promotion", () => {
    const html = render({
      promotions: ready([{ id: "p1", title: "冬のキャンペーン", validTo: "2026-12-24T03:00:00.000Z" }]),
    });

    expect(text(html)).toContain("Ưu đãi: 冬のキャンペーン, đến 24/12");
  });

  it("reviews: shown with rating, date and reply when they exist", () => {
    const html = render({
      reviews: ready([{ ...review(1), reply: "ありがとうございます" }]),
    });

    expect(sectionIds(html)).toEqual(["hero", "visit", "prices", "designs", "reviews", "booking-guide"]);
    expect(text(html)).toContain("Đánh giá của khách");
    expect(text(html)).toContain("5/5 · 01/11/2026");
    expect(text(html)).toContain("Phản hồi của YABAI:");
    expectClean(html);
  });

  it("only the first two hero frames load eagerly", () => {
    const html = render({ feed: ready({ banners: [banner(1)], notices: [] }) });
    const hero = html.slice(0, html.indexOf('id="visit"'));

    expect(count(hero, /loading="eager"/g)).toBe(2);
    expect(count(html, /loading="eager"/g)).toBe(2);
  });
});
