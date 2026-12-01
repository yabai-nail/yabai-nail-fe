import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import type { BranchServiceAddonGroup } from "@/service";

const harness = vi.hoisted(() => ({
  query: new URLSearchParams(),
  addons: { groups: [] as ReadonlyArray<BranchServiceAddonGroup> },
}));

vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  useSearchParams: () => harness.query,
}));

const branch = { id: "branch-a", name: "博多店", timezone: "Asia/Tokyo" };
const service = {
  id: "service-a",
  branchId: "branch-a",
  name: "ワンカラー",
  nameJa: "ワンカラー（定額）",
  description: "シンプルなワンカラー。",
  price: 6980,
  durationMinutes: 60,
  active: true,
};

vi.mock("@/service", async (load) => ({
  ...(await load<typeof import("@/service")>()),
  useBranches: () => ({ branches: [branch] }),
  useBranchServices: () => ({ data: { items: [service] }, isLoading: false, error: null }),
  useBranch: () => ({ data: branch }),
  useBranchService: () => ({ data: service }),
  useBranchServiceAddons: () => ({ data: harness.addons, isLoading: false, error: null }),
  useBranchEligibleStaff: () => ({ data: { items: [{ id: "staff-a", displayName: "Mai" }] } }),
  useAvailability: () => ({
    data: { slots: [{ startsAt: "2026-11-30T05:00:00.000Z", status: "AVAILABLE" }] },
    isLoading: false,
  }),
}));

import BookingConfirmRoute from "./booking-confirm-route";
import BookingServicesRoute from "./services/page";

/** Vietnamese diacritics (the i18n:check leak rule). Data in these fixtures is Japanese or Latin. */
const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

beforeEach(() => {
  harness.query = new URLSearchParams();
  harness.addons = { groups: [] };
});

describe("booking step 1", () => {
  it("keeps the Vietnamese wording in vi", () => {
    const markup = renderSite(<BookingServicesRoute />, { locale: "vi" });
    expect(markup).toContain("Bước 1 trên 2");
    expect(markup).toContain("Chọn dịch vụ để đặt lịch");
    expect(markup).toContain("Chi nhánh: <strong");
    expect(markup).toContain("60 phút");
    expect(markup).toContain("Chọn dịch vụ này");
    expect(markup).toContain('aria-label="Chọn dịch vụ ワンカラー"');
    expect(markup).toContain('href="/vi/booking?branchId=branch-a&amp;serviceId=service-a"');
  });

  it("speaks Japanese in ja and prefers the Japanese service name", () => {
    const markup = renderSite(<BookingServicesRoute />, { locale: "ja" });
    expect(markup).toContain("ステップ 1／2");
    expect(markup).toContain("メニューを選ぶ");
    expect(markup).toContain("店舗：<strong");
    expect(markup).toContain("60分");
    expect(markup).toContain("このメニューを選ぶ");
    expect(markup).toContain("ワンカラー（定額）");
    expect(markup).toContain('aria-label="メニュー「ワンカラー（定額）」を選ぶ"');
    expect(markup).toContain('href="/ja/booking?branchId=branch-a&amp;serviceId=service-a"');
    expect(markup).not.toMatch(VIETNAMESE);
  });
});

describe("booking step 2", () => {
  beforeEach(() => {
    harness.query = new URLSearchParams({ branchId: "branch-a", serviceId: "service-a" });
  });

  it("keeps the Vietnamese wording in vi", () => {
    const markup = renderSite(<BookingConfirmRoute />, { locale: "vi" });
    expect(markup).toContain("Bước 2 trên 2");
    expect(markup).toContain("Chọn kỹ thuật viên và thời gian");
    expect(markup).toContain("Bất kỳ ai rảnh");
    expect(markup).toContain("Ngày hẹn");
    expect(markup).toContain('placeholder="Họ và tên của bạn"');
    expect(markup).toContain("Xác nhận đặt lịch");
    expect(markup).toContain("¥6.980");
    expect(markup).toContain("60 phút");
  });

  it("shows slots in salon time and prices per locale (E-1)", () => {
    // 05:00 UTC is 14:00 in Asia/Tokyo, whatever the test machine's zone.
    for (const locale of ["vi", "ja"] as const) {
      expect(renderSite(<BookingConfirmRoute />, { locale })).toMatch(/<button[^>]*>14:00<\/button>/);
    }
    expect(renderSite(<BookingConfirmRoute />, { locale: "ja" })).toContain("¥6,980");
  });

  it("speaks Japanese in ja, with no Vietnamese outside data", () => {
    const markup = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(markup).toContain("ステップ 2／2");
    expect(markup).toContain('<span class="site-ph">スタッフと</span><span class="site-ph">日時を選ぶ</span>');
    expect(markup).toContain("担当スタッフ");
    expect(markup).toContain("指名なし");
    expect(markup).toContain("ご希望日");
    expect(markup).toContain("お客様情報");
    expect(markup).toContain("ご要望・備考（任意）");
    expect(markup).toContain("この内容で予約する");
    expect(markup).toContain("ワンカラー（定額）");
    expect(markup).not.toMatch(VIETNAMESE);
  });

  it("asks for a service first when the query is missing, in both locales", () => {
    harness.query = new URLSearchParams();
    expect(renderSite(<BookingConfirmRoute />, { locale: "vi" })).toContain(
      "Vui lòng chọn dịch vụ trước khi tiếp tục.",
    );
    const ja = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(ja).toContain("先にメニューをお選びください。");
    expect(ja).toContain('href="/ja/booking/services"');
  });

  it("never prints a raw add-on group code", () => {
    harness.addons = {
      groups: [
        {
          code: "NAIL_REMOVAL",
          selectionMode: "SINGLE",
          required: true,
          minSelections: 1,
          maxSelections: 1,
          options: [
            { id: "none", serviceId: null, code: "NONE", name: "Không thêm", nameJa: "追加なし", price: 0, durationMinutes: 0, available: true },
          ],
        },
      ],
    };
    const vi = renderSite(<BookingConfirmRoute />, { locale: "vi" });
    expect(vi).not.toContain("NAIL_REMOVAL");
    expect(vi).toContain("Tùy chọn thêm");
    expect(vi).toContain("Không thêm");

    const ja = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(ja).not.toContain("NAIL_REMOVAL");
    expect(ja).toContain("追加オプション");
    expect(ja).toContain("追加なし");
    expect(ja).toContain("1つ以上お選びください。");
  });
});
