import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { toSiteDesign, type SiteDesign } from "@/components/site/data";
import { NailDesignCard } from "./NailDesignCard";

const design: SiteDesign = {
  id: "design-1", displayName: "Hoa anh đào", imageUrl: "/design.webp",
  images: ["/design.webp"], price: 10980, sale: null, relatedService: null,
};

describe("public nail-design card", () => {
  it("links the photo, name and indicative price to the design detail", () => {
    const markup = renderToStaticMarkup(<NailDesignCard design={design} />);
    expect(markup).toContain("Hoa anh đào");
    expect(markup).toContain('href="/designs/design-1"');
    expect(markup).toContain('alt="Mẫu nail Hoa anh đào"');
    expect(markup).toContain("Giá tham khảo");
    expect(markup).toContain("¥10.980");
    expect(markup.indexOf("p-4")).toBeGreaterThan(markup.indexOf("<img"));
    expect(markup).not.toContain("gradient");
    expect(markup).not.toContain("absolute inset-x-0 bottom-0");
  });

  it("keeps legacy data and invalid prices in the shared adapter", () => {
    const legacy = toSiteDesign({ id: "legacy", name: "Legacy", imageUrl: "/legacy.webp", indicativePrice: -1 });
    expect(legacy).not.toBeNull();
    const markup = renderToStaticMarkup(<NailDesignCard design={legacy!} />);
    expect(markup).toContain("Legacy");
    expect(markup).toContain("/legacy.webp");
    expect(markup).not.toContain("¥");
  });

  it("omits designs without a photograph", () => {
    expect(renderToStaticMarkup(<NailDesignCard design={{ ...design, imageUrl: null }} />)).toBe("");
  });
});
