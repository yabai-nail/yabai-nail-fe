import { renderSite } from "@/components/site/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useHomeFeed, usePromotions, useServiceMenu, useSiteBranches,
  type SiteBranch,
} from "@/components/site/data";
import { ServicesView } from "./services-view";

const query = vi.hoisted(() => ({ branchId: null as string | null }));
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<object>()), useSearchParams: () => new URLSearchParams(query.branchId ? { branchId: query.branchId } : {}) }));
vi.mock("@/components/site/data", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/site/data")>(),
  useSiteBranches: vi.fn(), useServiceMenu: vi.fn(), useHomeFeed: vi.fn(), usePromotions: vi.fn(),
}));

const ready = { isLoading: false, error: null, retry: vi.fn() };
const branches: SiteBranch[] = [
  { id: "hakata", name: "博多店", address: "博多", timezone: "Asia/Tokyo", phone: null, accessNote: null, imageUrl: null },
  { id: "tenjin", name: "天神店", address: "天神", timezone: "Asia/Tokyo", phone: null, accessNote: null, imageUrl: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  query.branchId = null;
  vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches });
  vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [] });
  vi.mocked(useHomeFeed).mockReturnValue({ ...ready, notices: [], banners: [] });
  vi.mocked(usePromotions).mockReturnValue({ ...ready, promotions: [] });
});

describe("services page", () => {
  it.each([["tenjin", "tenjin"], ["missing", "hakata"], [null, "hakata"]])(
    "resolves requested branch %s to %s", (requested, expected) => {
      query.branchId = requested;
      const markup = renderSite(<ServicesView />);
      expect(useServiceMenu).toHaveBeenCalledWith(expected);
      expect(markup).toContain("Chọn một dịch vụ để đặt lịch.");
      expect(markup).toContain("Trước và sau buổi làm nail");
      expect(markup.match(/<main\b/g)).toHaveLength(1);
      expect(markup.match(/<h1\b/g)).toHaveLength(1);
    },
  );

  it("ends after the empty branch state", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [] });
    const markup = renderSite(<ServicesView />);
    expect(useServiceMenu).toHaveBeenCalledWith(null);
    expect(markup).toContain("Chưa có chi nhánh nào nhận đặt lịch trực tuyến.");
    expect(markup).not.toContain("Trước và sau buổi làm nail");
  });

  it("distinguishes branch and menu loading, errors and empty menus", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], isLoading: true });
    expect(renderSite(<ServicesView />)).toContain('aria-busy="true"');
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], error: new Error("offline") });
    expect(renderSite(<ServicesView />)).toContain("Không tải được thông tin chi nhánh.");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches });
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], isLoading: true });
    expect(renderSite(<ServicesView />)).toContain("Đang tải…");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], error: new Error("offline") });
    expect(renderSite(<ServicesView />)).toContain("Không tải được bảng giá.");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [] });
    expect(renderSite(<ServicesView />)).toContain("Chi nhánh này chưa công bố bảng giá trực tuyến.");
  });

  it("prefers an announcement over a promotion and omits an absent promotion date", () => {
    vi.mocked(useHomeFeed).mockReturnValue({ ...ready, banners: [], notices: [{ id: "notice", title: "お知らせ" }] });
    vi.mocked(usePromotions).mockReturnValue({ ...ready, promotions: [{ id: "sale", title: "Giá tháng này", validTo: null }] });
    let markup = renderSite(<ServicesView />);
    expect(markup).toContain("お知らせ");
    expect(markup).not.toContain("Ưu đãi:");
    vi.mocked(useHomeFeed).mockReturnValue({ ...ready, banners: [], notices: [] });
    markup = renderSite(<ServicesView />);
    expect(markup).toContain("Ưu đãi:");
    expect(markup).toContain("Giá tháng này");
    expect(markup).not.toContain(", đến");
  });

  it("prints the promotion end date in the sentence when there is one", () => {
    vi.mocked(usePromotions).mockReturnValue({ ...ready, promotions: [{ id: "sale", title: "Giá tháng này", validTo: "2026-11-30T05:00:00.000Z" }] });
    expect(renderSite(<ServicesView />)).toContain("Ưu đãi: <span>Giá tháng này</span>, đến 30/11");
    expect(renderSite(<ServicesView />, { locale: "ja" })).toContain('キャンペーン：<span lang="vi">Giá tháng này</span>（11月30日まで）');
  });
});

describe("services page in Japanese", () => {
  const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
  const menu = {
    ...ready,
    groups: [{ id: "other", name: null, services: [{
      id: "s1", branchId: "tenjin", name: "ワンカラー", price: 4980, durationMinutes: 60,
      warrantyDays: 0, highlights: [], imageUrl: null, sale: null,
    }] }],
  };

  it("renders the head, lead, branch chips, menu and tips in Japanese", () => {
    query.branchId = "tenjin";
    vi.mocked(useServiceMenu).mockReturnValue(menu);
    const markup = renderSite(<ServicesView />, { locale: "ja" });
    expect(markup).toContain('<span class="site-ph">メニュー・</span><span class="site-ph">料金</span></h1>');
    expect(markup).toContain("<span>天神店</span>の各メニューの料金と所要時間をご案内します。メニューを選んでご予約ください。");
    expect(markup).toContain('aria-label="店舗"');
    expect(markup).toContain('href="/ja/services?branchId=hakata"');
    expect(markup).toContain("その他のメニュー");
    expect(markup).toContain("¥4,980");
    expect(markup).toContain('<span class="site-ph">施術前後の</span><span class="site-ph">ポイント</span>');
    expect(markup).toContain("数分早めにご来店ください。");
    expect(markup).toContain("手袋を着用してください。");
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN|href="\/vi/);
  });

  it("words every state in Japanese", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [] });
    expect(renderSite(<ServicesView />, { locale: "ja" })).toContain("オンライン予約を受け付けている店舗はまだありません。");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], error: new Error("offline") });
    expect(renderSite(<ServicesView />, { locale: "ja" })).toContain("店舗情報を読み込めませんでした。");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches });
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], isLoading: true });
    expect(renderSite(<ServicesView />, { locale: "ja" })).toContain("読み込み中…");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], error: new Error("offline") });
    const error = renderSite(<ServicesView />, { locale: "ja" });
    expect(error).toContain("料金表を読み込めませんでした。");
    expect(error).toContain("再読み込み");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [] });
    const empty = renderSite(<ServicesView />, { locale: "ja" });
    expect(empty).toContain("この店舗の料金は、まだオンラインで公開していません。");
    expect(empty).toContain('href="/ja/branches"');
    expect(empty).toContain("ほかの店舗を見る");
    expect(empty).not.toMatch(VIETNAMESE);
  });
});
