import { renderSite } from "@/components/site/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDesignGallery, type SiteDesign } from "@/components/site/data";
import { DesignsView } from "./designs-view";

const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<object>()), useSearchParams: () => new URLSearchParams(query.value) }));
vi.mock("@/components/site/data", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/site/data")>(), useDesignGallery: vi.fn(),
}));
const ready = { isLoading: false, error: null, retry: vi.fn(), facets: { styles: [], nailLengths: [] } };
const design: SiteDesign = {
  id: "design-1", title: null, number: "29", imageUrl: "/29.webp", images: ["/29.webp"],
  price: 7980, sale: null, relatedService: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  query.value = "";
  vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [design] });
});

describe("designs page", () => {
  it("counts photographs and hides filters when no facets exist", () => {
    const markup = renderSite(<DesignsView />);
    expect(markup).toContain("1 mẫu kèm giá tham khảo.");
    expect(markup).not.toContain('role="group"');
    expect(markup).toContain('href="/vi/designs/design-1"');
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
  });

  it("passes both URL filters and preserves the other filter in facet links", () => {
    query.value = "style=花&nailLength=short";
    vi.mocked(useDesignGallery).mockReturnValue({
      ...ready, designs: [design], facets: { styles: ["花", "シンプル"], nailLengths: ["short", "long"] },
    });
    const markup = renderSite(<DesignsView />);
    expect(useDesignGallery).toHaveBeenCalledWith({ style: "花", nailLength: "short" });
    expect(markup).toContain('href="/vi/designs?nailLength=short"');
    expect(markup).toContain('href="/vi/designs?style=%E8%8A%B1"');
    expect(markup).toContain('lang="ja"');
    expect(markup).toContain('aria-current="true"');
  });

  it("shows loading, error and empty states", () => {
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [], isLoading: true });
    expect(renderSite(<DesignsView />)).toContain('aria-busy="true"');
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [], error: new Error("offline") });
    expect(renderSite(<DesignsView />)).toContain("Không tải được mẫu nail.");
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [] });
    const empty = renderSite(<DesignsView />);
    expect(empty).toContain("Chưa có mẫu nào được công bố.");
    expect(empty).toContain('href="/vi/services"');
  });
});

describe("designs page in Japanese", () => {
  const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

  it("renders the head, the count, the filters and the cards in Japanese", () => {
    query.value = "style=花";
    vi.mocked(useDesignGallery).mockReturnValue({
      ...ready, designs: [design], facets: { styles: ["花"], nailLengths: ["ショート"] },
    });
    const markup = renderSite(<DesignsView />, { locale: "ja" });
    expect(markup).toContain(">ネイルデザイン</h1>");
    expect(markup).toContain("1点のデザインを参考価格つきで掲載しています。お好みのデザインを選んでご予約ください。");
    expect(markup).toContain('aria-label="スタイル"');
    expect(markup).toContain('aria-label="爪の長さ"');
    expect(markup).toContain(">すべて<");
    expect(markup).toContain('href="/ja/designs"');
    expect(markup).toContain('href="/ja/designs/design-1"');
    expect(markup).toContain("デザイン No.29");
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN|href="\/vi/);
  });

  it("words the loading, error and empty states in Japanese", () => {
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [], isLoading: true });
    expect(renderSite(<DesignsView />, { locale: "ja" })).toContain("読み込み中…");
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [], error: new Error("offline") });
    expect(renderSite(<DesignsView />, { locale: "ja" })).toContain("ネイルデザインを読み込めませんでした。");
    vi.mocked(useDesignGallery).mockReturnValue({ ...ready, designs: [] });
    const empty = renderSite(<DesignsView />, { locale: "ja" });
    expect(empty).toContain("公開中のデザインはまだありません。");
    expect(empty).toContain("メニュー・料金を見る");
    expect(empty).toContain('href="/ja/services"');
    expect(empty).not.toMatch(VIETNAMESE);
  });
});
