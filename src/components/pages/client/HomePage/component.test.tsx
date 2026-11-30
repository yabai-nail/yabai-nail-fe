import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { _HomePage } from "./component";
import { designs, failed, group, loading, ready, review, service, today } from "./home-fixtures";
import { buildHomeModel, type HomeInputs } from "./home-model";

const noop = () => {};

const render = (overrides: Partial<HomeInputs> = {}) =>
  renderToStaticMarkup(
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

describe("_HomePage with today's data", () => {
  const html = render();

  it("renders one main#main with the sections in order, no reviews and no promotions", () => {
    expect(count(html, /<main\b/g)).toBe(1);
    expect(html).toContain('<main id="main"');
    expect(sectionIds(html)).toEqual(["hero", "designs", "why", "booking-guide", "prices", "visit", "faq"]);
  });

  it("has exactly one h1, benefit-led and naming the place", () => {
    expect(count(html, /<h1\b/g)).toBe(1);
    expect(text(html)).toContain("Nail đẹp đúng mẫu bạn chọn, ngay tại Fukuoka");
  });

  it("offers the two hero actions", () => {
    const hero = section(html, "hero");

    expect(hero).toMatch(/href="\/booking\/services"[^>]*>Đặt lịch ngay</);
    expect(hero).toMatch(/href="\/designs"[^>]*>Xem bộ sưu tập</);
  });

  it("states only real figures in the proof row", () => {
    const proof = text(section(html, "hero"));

    for (const fact of ["2 chi nhánh tại Fukuoka", "30 mẫu nail để chọn", "11 dịch vụ trong bảng giá", "từ ¥7.980 cho một bộ nail"]) {
      expect(proof).toContain(fact);
    }
    expect(proof).not.toContain("¥200");
  });

  it("links the collection cards to their design pages with name and indicative price", () => {
    const collection = section(html, "designs");

    expect(count(collection, /class="site-card/g)).toBe(4);
    expect(collection).toContain('href="/designs/design-1"');
    expect(text(collection)).toContain("Mẫu 1 Giá tham khảo ¥8.080");
    expect(text(collection)).toContain("30 mẫu kèm giá tham khảo, từ ¥8.080.");
  });

  it("writes the four pillars, the warranty from the data", () => {
    const why = text(section(html, "why"));

    for (const title of ["Làm đúng mẫu bạn chọn", "Chọn kỹ thuật viên của bạn", "Giá rõ ràng trước khi đặt", "Có bảo hành sau khi làm"]) {
      expect(why).toContain(title);
    }
    expect(why).toContain("tới 7 ngày.");
  });

  it("ends the booking steps with the booking button", () => {
    const steps = section(html, "booking-guide");

    expect(count(steps, /<li\b/g)).toBe(3);
    expect(steps).toMatch(/href="\/booking\/services"[^>]*>Đặt lịch ngay</);
  });

  it("answers the process questions, the duration from the data", () => {
    const faq = text(section(html, "faq"));

    expect(faq).toContain("Tôi có cần tài khoản để đặt lịch không?");
    expect(faq).toContain("Tùy dịch vụ, từ 120 đến 120 phút.");
    expect(faq).toContain("Tôi muốn đổi hoặc hủy lịch thì làm sao?");
  });

  it("marks Japanese data with lang=ja", () => {
    expect(html).toMatch(/lang="ja"[^>]*>博多店</);
    expect(html).toMatch(/lang="ja"[^>]*>天神店</);
  });

  it("loads only the hero photo eagerly", () => {
    expect(count(html, /loading="eager"/g)).toBe(1);
    expect(count(section(html, "hero"), /loading="eager"/g)).toBe(1);
  });

  it("never prints a raw or empty value", () => {
    expectClean(html);
  });
});

describe("_HomePage states", () => {
  it("loading: keeps the h1 and the actions, reserves the photo, announces the load", () => {
    const html = render({ branches: loading([]), feed: loading(EMPTY_FEED), designs: loading([]), menu: loading([]) });

    expect(text(html)).toContain("Nail đẹp đúng mẫu bạn chọn");
    expect(html).toContain('href="/booking/services"');
    expect(html).toContain("Đang tải…");
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("<img");
    expectClean(html);
  });

  it("statement hero: no photo, no collection; the other sections keep their text", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready([]) });

    expect(section(html, "hero")).not.toContain("<img");
    expect(sectionIds(html)).not.toContain("designs");
    expect(sectionIds(html)).toContain("why");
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

  it("no warranty in the data: the warranty pillar is left out", () => {
    const html = render({ menu: ready([group("main", [service(1, { warrantyDays: 0 })])]) });

    expect(text(section(html, "why"))).not.toContain("bảo hành");
  });

  it("few designs: the later photo slots are left out, never repeated", () => {
    const html = render({ feed: ready(EMPTY_FEED), designs: ready(designs(6)) });

    expect(section(html, "faq")).not.toContain("<img");
    expectClean(html);
  });

  it("reviews and promotions appear only with real data", () => {
    const html = render({
      reviews: ready([{ ...review(1), reply: "ありがとうございます" }]),
      promotions: ready([{ id: "p1", title: "冬のキャンペーン", validTo: "2026-12-24T03:00:00.000Z" }]),
    });

    expect(sectionIds(html)).toEqual([
      "hero",
      "designs",
      "why",
      "booking-guide",
      "prices",
      "visit",
      "reviews",
      "promotions",
      "faq",
    ]);
    expect(text(html)).toContain("5/5 · 01/11/2026");
    expect(text(html)).toContain("Đến 24/12/2026");
    expect(text(html)).toContain("Ưu đãi: 冬のキャンペーン, đến 24/12");
    expectClean(html);
  });
});
