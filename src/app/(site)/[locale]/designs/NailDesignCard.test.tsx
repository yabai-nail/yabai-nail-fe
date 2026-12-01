import { renderSite } from "@/components/site/test-utils";
import { describe, expect, it } from "vitest";

import { toSiteDesign, type SiteDesign } from "@/components/site/data";
import { NailDesignCard } from "./NailDesignCard";

const design: SiteDesign = {
  id: "design-1", title: "Hoa anh đào", number: null, imageUrl: "/design.webp",
  images: ["/design.webp"], price: 10980, sale: null, relatedService: null,
};

describe("public nail-design card", () => {
  it("links the photo, name and indicative price to the design detail", () => {
    const markup = renderSite(<NailDesignCard design={design} />);
    expect(markup).toContain("Hoa anh đào");
    expect(markup).toContain('href="/vi/designs/design-1"');
    expect(markup).toContain('alt="Mẫu nail Hoa anh đào"');
    expect(markup).toContain("Giá tham khảo");
    expect(markup).toContain("¥10.980");
    expect(markup.indexOf("p-4")).toBeGreaterThan(markup.indexOf("<img"));
    expect(markup).not.toContain("gradient");
    expect(markup).not.toContain("absolute inset-x-0 bottom-0");
  });

  it("keeps legacy data and invalid prices in the shared adapter", () => {
    const legacy = toSiteDesign({ id: "legacy", name: "Legacy", imageUrl: "/legacy.webp", indicativePrice: -1 }, "vi");
    expect(legacy).not.toBeNull();
    const markup = renderSite(<NailDesignCard design={legacy!} />);
    expect(markup).toContain("Legacy");
    expect(markup).toContain("/legacy.webp");
    expect(markup).not.toContain("¥");
  });

  it("names numbered designs once in the link label and the alt text (review R2-4)", () => {
    const numbered = { ...design, title: null, number: "29" };
    const vi = renderSite(<NailDesignCard design={numbered} />);
    expect(vi).toContain('aria-label="Xem mẫu 29"');
    expect(vi).toContain('alt="Mẫu nail 29"');
    expect(vi).toContain(">Mẫu 29</h2>");
    const ja = renderSite(<NailDesignCard design={numbered} />, { locale: "ja" });
    expect(ja).toContain('aria-label="ネイルデザイン No.29を見る"');
    expect(ja).toContain('alt="ネイルデザイン No.29"');
    expect(ja).toContain(">デザイン No.29</h2>");
  });

  it("renders in Japanese with a /ja link, the indicative price and the title tagged as Vietnamese", () => {
    const markup = renderSite(<NailDesignCard design={design} />, { locale: "ja" });
    expect(markup).toContain('href="/ja/designs/design-1"');
    expect(markup).toContain('aria-label="「Hoa anh đào」のデザインを見る"');
    expect(markup).toContain('alt="ネイルデザイン「Hoa anh đào」"');
    expect(markup).toContain('<h2 lang="vi"');
    expect(markup).toContain("参考価格");
    expect(markup).toContain("¥10,980");
  });

  it("omits designs without a photograph", () => {
    expect(renderSite(<NailDesignCard design={{ ...design, imageUrl: null }} />)).toBe("");
  });
});
