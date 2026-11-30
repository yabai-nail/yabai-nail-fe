import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDesign, useDesignGallery, useSiteBranches, type SiteBranch, type SiteDesign, type SiteService } from "@/components/site/data";
import { DesignDetailView } from "./design-detail-view";

vi.mock("@/components/site/data", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/site/data")>(), useDesign: vi.fn(), useDesignGallery: vi.fn(), useSiteBranches: vi.fn(),
}));
const ready = { isLoading: false, error: null, retry: vi.fn() };
const branches: SiteBranch[] = [
  { id: "branch-hakata", name: "博多店", address: "博多", timezone: "Asia/Tokyo", phone: null, accessNote: null, imageUrl: null },
  { id: "branch-tenjin", name: "天神店", address: "天神", timezone: "Asia/Tokyo", phone: null, accessNote: null, imageUrl: null },
];
const design: SiteDesign = {
  id: "design-1", displayName: "Mẫu 29", imageUrl: "/29.webp",
  images: ["/29.webp", "/29.webp", "/29-side.webp"], price: 7980, sale: null, relatedService: null,
};
const service: SiteService = {
  id: "service-1", branchId: "", name: "マグネット", price: 7980,
  durationMinutes: 90, warrantyDays: 7, highlights: [], imageUrl: null, sale: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useDesign).mockReturnValue({ ...ready, design, notFound: false });
  vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [], facets: { styles: [], nailLengths: [] } });
  vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches });
});

describe("design detail", () => {
  it("shows unique full-size photos and the general booking link without a related service", () => {
    const markup = renderToStaticMarkup(<DesignDetailView designId={design.id} />);
    expect(useDesign).toHaveBeenCalledWith(design.id);
    expect(markup).toContain("Lưu ảnh mẫu này và đưa kỹ thuật viên xem khi đến tiệm.");
    expect(markup).toContain('href="/booking/services"');
    expect(markup.match(/<img\b/g)).toHaveLength(2);
    expect(markup.match(/loading="eager"/g)).toHaveLength(1);
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
    expect(markup).not.toContain("Mẫu khác");
  });

  it("builds production-shaped booking links for every published branch", () => {
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: { ...design, relatedService: service }, notFound: false });
    const markup = renderToStaticMarkup(<DesignDetailView designId={design.id} />);
    expect(markup).toContain("Dịch vụ phù hợp");
    expect(markup).toContain("90 phút");
    expect(markup).toContain('href="/booking?branchId=branch-hakata&amp;serviceId=service-1"');
    expect(markup).toContain('href="/booking?branchId=branch-tenjin&amp;serviceId=service-1"');
    expect(markup).not.toContain("branchId=&amp;");
    expect(markup).toContain('lang="ja"');
  });

  it("distinguishes not-found, other errors and loading", () => {
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: true, error: new Error("404") });
    expect(renderToStaticMarkup(<DesignDetailView designId="missing" />)).toContain("Mẫu này không còn được hiển thị.");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, error: new Error("offline") });
    expect(renderToStaticMarkup(<DesignDetailView designId="missing" />)).toContain("Không tải được mẫu nail.");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, isLoading: true });
    expect(renderToStaticMarkup(<DesignDetailView designId="missing" />)).toContain('aria-busy="true"');
  });

  it("shows at most four other designs and excludes repeated photos", () => {
    const others = Array.from({ length: 6 }, (_, index) => ({
      ...design, id: `other-${index}`, imageUrl: `/other-${index}.webp`,
    }));
    vi.mocked(useDesignGallery).mockReturnValue({
      ...ready, facets: { styles: [], nailLengths: [] },
      designs: [design, { ...design, id: "duplicate-photo" }, ...others],
    });
    const markup = renderToStaticMarkup(<DesignDetailView designId={design.id} />);
    expect(markup).toContain("Mẫu khác");
    expect(markup).not.toContain('href="/designs/design-1"');
    expect(markup).not.toContain('href="/designs/duplicate-photo"');
    expect(markup.match(/href="\/designs\/other-/g)).toHaveLength(4);
  });
});
