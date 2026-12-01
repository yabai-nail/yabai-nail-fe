import { renderSite } from "@/components/site/test-utils";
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
  id: "design-1", title: null, number: "29", imageUrl: "/29.webp",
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
    const markup = renderSite(<DesignDetailView designId={design.id} />);
    expect(useDesign).toHaveBeenCalledWith(design.id);
    expect(markup).toContain("Lưu ảnh mẫu này và đưa kỹ thuật viên xem khi đến tiệm.");
    expect(markup).toContain('href="/vi/booking/services"');
    expect(markup.match(/<img\b/g)).toHaveLength(2);
    expect(markup.match(/loading="eager"/g)).toHaveLength(1);
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
    expect(markup).not.toContain("Mẫu khác");
  });

  it("builds production-shaped booking links for every published branch", () => {
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: { ...design, relatedService: service }, notFound: false });
    const markup = renderSite(<DesignDetailView designId={design.id} />);
    expect(markup).toContain("Dịch vụ phù hợp");
    expect(markup).toContain("90 phút");
    expect(markup).toContain('href="/vi/booking?branchId=branch-hakata&amp;serviceId=service-1"');
    expect(markup).toContain('href="/vi/booking?branchId=branch-tenjin&amp;serviceId=service-1"');
    expect(markup).not.toContain("branchId=&amp;");
    expect(markup).toContain('lang="ja"');
  });

  it("distinguishes not-found, other errors and loading", () => {
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: true, error: new Error("404") });
    expect(renderSite(<DesignDetailView designId="missing" />)).toContain("Mẫu này không còn được hiển thị.");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, error: new Error("offline") });
    expect(renderSite(<DesignDetailView designId="missing" />)).toContain("Không tải được mẫu nail.");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, isLoading: true });
    expect(renderSite(<DesignDetailView designId="missing" />)).toContain('aria-busy="true"');
  });

  it("shows at most four other designs and excludes repeated photos", () => {
    const others = Array.from({ length: 6 }, (_, index) => ({
      ...design, id: `other-${index}`, imageUrl: `/other-${index}.webp`,
    }));
    vi.mocked(useDesignGallery).mockReturnValue({
      ...ready, facets: { styles: [], nailLengths: [] },
      designs: [design, { ...design, id: "duplicate-photo" }, ...others],
    });
    const markup = renderSite(<DesignDetailView designId={design.id} />);
    expect(markup).toContain("Mẫu khác");
    expect(markup).not.toContain('href="/vi/designs/design-1"');
    expect(markup).not.toContain('href="/vi/designs/duplicate-photo"');
    expect(markup.match(/href="\/vi\/designs\/other-/g)).toHaveLength(4);
    // Review R2-4: the shared label helpers, so the number is not said twice.
    expect(markup).toContain('alt="Mẫu nail 29"');
    expect(markup).toContain('aria-label="Xem mẫu 29"');
    expect(markup).not.toContain("Mẫu nail Mẫu");
    expect(markup).not.toContain("Xem Mẫu");
  });
});

describe("design detail in Japanese", () => {
  const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

  it("renders the design, the matching menu and a booking link per branch in Japanese", () => {
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: { ...design, relatedService: service }, notFound: false });
    vi.mocked(useDesignGallery).mockReturnValue({
      ...ready, facets: { styles: [], nailLengths: [] },
      designs: [{ ...design, id: "other-1", imageUrl: "/other-1.webp" }],
    });
    const markup = renderSite(<DesignDetailView designId={design.id} />, { locale: "ja" });
    expect(markup).toContain("ネイルデザイン一覧");
    expect(markup).toContain('href="/ja/designs"');
    expect(markup).toContain("デザイン No.29");
    expect(markup).toContain("参考価格");
    expect(markup).toContain("この画像を保存して、ご来店時にスタッフへお見せください。");
    expect(markup).toContain('<span class="site-ph">このデザインの</span><span class="site-ph">メニュー</span>');
    expect(markup).toContain("90分");
    expect(markup).toContain('aria-label="博多店で予約する"');
    expect(markup).toContain("<span>博多店</span>で予約する");
    expect(markup).toContain('href="/ja/booking?branchId=branch-tenjin&amp;serviceId=service-1"');
    expect(markup).toContain('alt="ネイルデザイン No.29"');
    expect(markup).toContain('<span class="site-ph">ほかの</span><span class="site-ph">デザイン</span>');
    expect(markup).toContain("デザインをすべて見る");
    expect(markup).toContain('aria-label="ネイルデザイン No.29を見る"');
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN|href="\/vi/);
  });

  it("keeps the Japanese heading face on its h1: no sans override, no data span (review ja-c note 3)", () => {
    const named = { ...design, title: "桜フレンチ", number: null };
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: named, notFound: false });
    expect(renderSite(<DesignDetailView designId={design.id} />, { locale: "ja" }))
      .toContain('<h1 id="design-title" class="t-h1">桜フレンチ</h1>');
    // On a vi page the same Japanese data stays out of Playfair, tagged lang="ja".
    expect(renderSite(<DesignDetailView designId={design.id} />, { locale: "vi" })).toContain(
      '<h1 id="design-title" class="t-h1 font-sans font-medium not-italic tracking-normal"><span lang="ja">桜フレンチ</span></h1>',
    );
  });

  it("words the general booking link, not-found, error and loading in Japanese", () => {
    const general = renderSite(<DesignDetailView designId={design.id} />, { locale: "ja" });
    expect(general).toContain('href="/ja/booking/services"');
    expect(general).toContain(">予約する<");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: true, error: new Error("404") });
    const missing = renderSite(<DesignDetailView designId="missing" />, { locale: "ja" });
    expect(missing).toContain("このデザインは現在掲載していません。");
    expect(missing).toContain(">ネイルデザイン</h1>");
    expect(missing).not.toMatch(VIETNAMESE);
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, error: new Error("offline") });
    expect(renderSite(<DesignDetailView designId="missing" />, { locale: "ja" })).toContain("ネイルデザインを読み込めませんでした。");
    vi.mocked(useDesign).mockReturnValue({ ...ready, design: null, notFound: false, isLoading: true });
    expect(renderSite(<DesignDetailView designId="missing" />, { locale: "ja" })).toContain(">ネイルデザイン</h1>");
  });
});
