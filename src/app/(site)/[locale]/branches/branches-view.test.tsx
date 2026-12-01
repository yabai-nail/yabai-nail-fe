import { renderSite } from "@/components/site/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSalon, useSiteBranches, type SiteBranch } from "@/components/site/data";
import { BranchesView } from "./branches-view";

vi.mock("@/components/site/data", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/components/site/data")>(), useSiteBranches: vi.fn(), useSalon: vi.fn(),
}));
const ready = { isLoading: false, error: null, retry: vi.fn() };
const branch: SiteBranch = {
  id: "branch-1", name: "博多店", address: "博多駅南1-10-18-4F", timezone: "Asia/Tokyo",
  phone: null, accessNote: null, imageUrl: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [branch] });
  vi.mocked(useSalon).mockReturnValue({ ...ready, salon: null });
});

describe("branches page", () => {
  it("loads salon facts for each branch and retains contacts if those facts fail", () => {
    vi.mocked(useSalon).mockReturnValue({ ...ready, salon: null, error: new Error("offline") });
    const markup = renderSite(<BranchesView />);
    expect(useSalon).toHaveBeenCalledWith(branch.id);
    expect(markup).toContain("1 chi nhánh tại Fukuoka.");
    expect(markup).toContain(branch.address);
    expect(markup).not.toContain("Giờ mở cửa");
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
  });

  it("shows loading, empty and error states", () => {
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], isLoading: true });
    expect(renderSite(<BranchesView />)).toContain('aria-busy="true"');
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [] });
    expect(renderSite(<BranchesView />)).toContain("Chưa có chi nhánh nào được công bố.");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], error: new Error("offline") });
    expect(renderSite(<BranchesView />)).toContain("Không tải được danh sách chi nhánh.");
  });

  it("renders the head and every state in Japanese", () => {
    const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
    const markup = renderSite(<BranchesView />, { locale: "ja" });
    expect(markup).toContain(">店舗</h1>");
    expect(markup).toContain("福岡に1店舗あります。各店舗の住所、営業時間、ご予約方法をご案内します。");
    expect(markup).toContain('href="/ja/booking/services?branchId=branch-1"');
    expect(markup).not.toMatch(VIETNAMESE);
    expect(markup).not.toMatch(/undefined|NaN|href="\/vi/);
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], isLoading: true });
    expect(renderSite(<BranchesView />, { locale: "ja" })).toContain("読み込み中…");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [] });
    expect(renderSite(<BranchesView />, { locale: "ja" })).toContain("公開中の店舗はまだありません。");
    vi.mocked(useSiteBranches).mockReturnValue({ ...ready, branches: [], error: new Error("offline") });
    expect(renderSite(<BranchesView />, { locale: "ja" })).toContain("店舗一覧を読み込めませんでした。");
  });
});
