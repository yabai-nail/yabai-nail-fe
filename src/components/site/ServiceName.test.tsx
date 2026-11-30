import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RuledRows, ServiceName, splitServiceName } from "./index";

// Real production names (GET /branches/{id}/services, 2026-11-29). Critique item 16.
describe("splitServiceName", () => {
  it("lifts a leading emoji and 【tag】 into a tag and drops the emoji", () => {
    expect(splitServiceName("👑【PREMIUM DESIGN】長さ出し10本★持込＆アート★パーツつけ放題")).toEqual({
      tag: "PREMIUM DESIGN",
      phrases: ["長さ出し10本★", "持込＆アート★", "パーツつけ放題"],
    });
    expect(splitServiceName("💝【人気No.1】長さ出し10本★マグネット＆パーツ4個無料")).toEqual({
      tag: "人気No.1",
      phrases: ["長さ出し10本★", "マグネット＆パーツ4個無料"],
    });
    expect(splitServiceName("🖤【Y2K・地雷系】長さ出し10本★パーツつけ放題").tag).toBe("Y2K・地雷系");
  });

  it("reads a tag without an emoji and trims a stray full-width space after it", () => {
    expect(splitServiceName("【当店】　チップ/ハンドチップスカルプオフのみ")).toEqual({
      tag: "当店",
      phrases: ["チップ/ハンドチップスカルプオフのみ"],
    });
    expect(splitServiceName("【ご予約前にご確認ください】追加オプション・料金一覧")).toEqual({
      tag: "ご予約前にご確認ください",
      phrases: ["追加オプション・料金一覧"],
    });
  });

  it("leaves a name without a tag whole, emoji included", () => {
    expect(splitServiceName("💅 Sơn gel trơn")).toEqual({ tag: null, phrases: ["💅 Sơn gel trơn"] });
    expect(splitServiceName("ハンド10本★持ち込みOK")).toEqual({ tag: null, phrases: ["ハンド10本★", "持ち込みOK"] });
  });

  it("keeps a name that is only a tag readable", () => {
    expect(splitServiceName("【当店】")).toEqual({ tag: null, phrases: ["【当店】"] });
  });
});

describe("ServiceName", () => {
  it("keeps the whole API string for screen readers and shows the tag line and phrases", () => {
    const name = "💝【人気No.1】長さ出し10本★マグネット＆パーツ4個無料";
    const markup = renderToStaticMarkup(<ServiceName name={name} textClassName="x" />);
    expect(markup).toBe(
      `<span lang="ja" class="site-svc"><span class="sr-only">${name}</span><span aria-hidden="true"><span class="t-label site-svc-tag">人気No.1</span><span class="x"><span class="site-svc-phrase">長さ出し10本★</span><span class="site-svc-phrase">マグネット＆パーツ4個無料</span></span></span></span>`,
    );
    expect(markup).not.toContain("💝</span>");
  });

  it("renders a plain name as it is", () => {
    expect(renderToStaticMarkup(<ServiceName name="Sơn gel" textClassName="x" />)).toBe('<span class="x">Sơn gel</span>');
  });

  it("is what RuledRows draws for a row title", () => {
    const markup = renderToStaticMarkup(
      <RuledRows rows={[{ key: "s", title: "👑【PREMIUM DESIGN】長さ出し10本★持込＆アート", href: "/booking?serviceId=s" }]} />,
    );
    expect(markup).toContain('<span class="t-label site-svc-tag">PREMIUM DESIGN</span>');
    expect(markup).toContain('<span class="site-row-title-text"><span class="site-svc-phrase">長さ出し10本★</span>');
    expect(markup).toContain('<span class="sr-only">👑【PREMIUM DESIGN】長さ出し10本★持込＆アート</span>');
  });
});
