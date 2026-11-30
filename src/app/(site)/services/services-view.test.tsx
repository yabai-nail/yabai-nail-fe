import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useHomeFeed, usePromotions, useServiceMenu, useSiteBranches,
  type SiteBranch,
} from "@/components/site/data";
import { ServicesView } from "./services-view";

const query = vi.hoisted(() => ({ branchId: null as string | null }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query.branchId ? { branchId: query.branchId } : {}) }));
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
      const markup = renderToStaticMarkup(<ServicesView />);
      expect(useServiceMenu).toHaveBeenCalledWith(expected);
      expect(markup).toContain("Chọn một dịch vụ để đặt lịch.");
      expect(markup).toContain("Trước và sau buổi làm nail");
      expect(markup.match(/<main\b/g)).toHaveLength(1);
      expect(markup.match(/<h1\b/g)).toHaveLength(1);
    },
  );

  it("ends after the empty branch state", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [] });
    const markup = renderToStaticMarkup(<ServicesView />);
    expect(useServiceMenu).toHaveBeenCalledWith(null);
    expect(markup).toContain("Chưa có chi nhánh nào nhận đặt lịch trực tuyến.");
    expect(markup).not.toContain("Trước và sau buổi làm nail");
  });

  it("distinguishes branch and menu loading, errors and empty menus", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], isLoading: true });
    expect(renderToStaticMarkup(<ServicesView />)).toContain('aria-busy="true"');
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], error: new Error("offline") });
    expect(renderToStaticMarkup(<ServicesView />)).toContain("Không tải được thông tin chi nhánh.");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches });
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], isLoading: true });
    expect(renderToStaticMarkup(<ServicesView />)).toContain("Đang tải…");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [], error: new Error("offline") });
    expect(renderToStaticMarkup(<ServicesView />)).toContain("Không tải được bảng giá.");
    vi.mocked(useServiceMenu).mockReturnValue({ ...ready, groups: [] });
    expect(renderToStaticMarkup(<ServicesView />)).toContain("Chi nhánh này chưa công bố bảng giá trực tuyến.");
  });

  it("prefers an announcement over a promotion and omits an absent promotion date", () => {
    vi.mocked(useHomeFeed).mockReturnValue({ ...ready, banners: [], notices: [{ id: "notice", title: "お知らせ" }] });
    vi.mocked(usePromotions).mockReturnValue({ ...ready, promotions: [{ id: "sale", title: "Giá tháng này", validTo: null }] });
    let markup = renderToStaticMarkup(<ServicesView />);
    expect(markup).toContain("お知らせ");
    expect(markup).not.toContain("Ưu đãi:");
    vi.mocked(useHomeFeed).mockReturnValue({ ...ready, banners: [], notices: [] });
    markup = renderToStaticMarkup(<ServicesView />);
    expect(markup).toContain("Ưu đãi:");
    expect(markup).toContain("Giá tháng này");
    expect(markup).not.toContain(", đến");
  });
});
