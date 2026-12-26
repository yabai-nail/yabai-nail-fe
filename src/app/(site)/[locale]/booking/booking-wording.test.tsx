import { beforeEach, describe, expect, it, vi } from "vitest";

import bookingText from "../../../../../messages/site/vi/booking.json";
import branchText from "../../../../../messages/site/vi/branches.json";
import commonText from "../../../../../messages/site/vi/common.json";
import { renderSite } from "@/components/site/test-utils";
import { ApiClientError, type BranchServiceAddonGroup } from "@/service";

/** GET /availability as the API returns it (booking.service.ts `availability`). */
const availabilityResponse = (branchTimeZone: string, slots: ReadonlyArray<Record<string, unknown>>) => ({
  branchId: "branch-a",
  branchTimeZone,
  staffMode: "ANY",
  serviceIds: ["service-a"],
  durationMinutes: 60,
  slots,
  generatedAt: "2026-11-29T00:00:00.000Z",
});
const openSlot = (startAt: string) => ({
  startAt,
  endAt: new Date(Date.parse(startAt) + 3_600_000).toISOString(),
  staffOptions: [{ staffId: "staff-a", displayName: "Mai" }],
  available: true,
  availabilityVersion: "v1",
});

const harness = vi.hoisted(() => ({
  query: new URLSearchParams(),
  branchState: {} as Record<string, unknown>,
  servicesState: {} as Record<string, unknown>,
  serviceState: {} as Record<string, unknown>,
  addonsError: undefined as unknown,
  addons: { groups: [] as ReadonlyArray<BranchServiceAddonGroup> },
  sale: null as null | Record<string, unknown>,
  availability: undefined as unknown,
  availabilityError: undefined as unknown,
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
  useBranches: () => ({ branches: [branch], ...harness.branchState }),
  useBranchServices: () => ({
    data: { items: [{ ...service, sale: harness.sale }] },
    isLoading: false,
    error: null,
    ...harness.servicesState,
  }),
  useBranch: () => ({ data: branch }),
  useBranchService: () => ({ data: { ...service, sale: harness.sale }, mutate: vi.fn(), ...harness.serviceState }),
  useBranchServiceAddons: () => ({ data: harness.addons, isLoading: false, error: harness.addonsError, mutate: vi.fn() }),
  useBranchEligibleStaff: () => ({ data: { items: [{ id: "staff-a", displayName: "Mai" }] } }),
  useAvailability: () => ({
    data: harness.availability,
    isLoading: false,
    error: harness.availabilityError,
    mutate: vi.fn(),
  }),
}));

import BookingConfirmRoute from "./booking-confirm-route";
import BookingServicesRoute from "./services/page";

/** Vietnamese diacritics (the i18n:check leak rule). Data in these fixtures is Japanese or Latin. */
const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

beforeEach(() => {
  harness.query = new URLSearchParams();
  harness.branchState = {};
  harness.servicesState = {};
  harness.serviceState = {};
  harness.addonsError = undefined;
  harness.addons = { groups: [] };
  harness.sale = null;
  harness.availability = availabilityResponse("Asia/Tokyo", [openSlot("2026-11-30T05:00:00.000Z")]);
  harness.availabilityError = undefined;
});

describe("booking step 1", () => {
  it("distinguishes loading, failed and empty branch lists and offers a retry", () => {
    harness.branchState = { branches: [], isLoading: true };
    expect(renderSite(<BookingServicesRoute />)).toContain(bookingText.stepOne.waitingBranches);
    for (const error of [new Error(), undefined]) {
      harness.branchState = { branches: [], isLoading: false, error };
      const markup = renderSite(<BookingServicesRoute />);
      expect(markup).toContain(error ? branchText.states.error : branchText.states.empty);
      expect(markup).not.toContain(bookingText.stepOne.waitingBranches);
      expect(markup).toContain(commonText.states.retry);
    }
  });

  it("offers a retry when the service list fails", () => {
    harness.servicesState = { error: new Error(), data: undefined };
    const markup = renderSite(<BookingServicesRoute />);
    expect(markup).toContain(bookingText.stepOne.loadError);
    expect(markup).toContain(commonText.states.retry);
  });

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

  it("shows the sale price the menu shows, with the list price struck (CLIENT-8)", () => {
    harness.sale = { saleId: "sale-1", name: "Winter", price: 5980, endsAt: "2026-12-31T00:00:00.000Z" };
    const markup = renderSite(<BookingServicesRoute />, { locale: "ja" });
    expect(markup).toContain('<span class="site-price-amount">¥5,980</span>');
    expect(markup).toMatch(/<s class="site-price-was">.*¥6,980<\/s>/);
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

  it("shows the service loading state and a retry on failure before accepting a booking", () => {
    harness.serviceState = { data: undefined, isLoading: true };
    expect(renderSite(<BookingConfirmRoute />)).toContain(bookingText.stepOne.loading);
    harness.serviceState = { data: undefined, error: new Error() };
    const markup = renderSite(<BookingConfirmRoute />);
    expect(markup).toContain(bookingText.stepOne.loadError);
    expect(markup).toContain(commonText.states.retry);
    expect(markup).not.toContain(bookingText.stepTwo.submit);
  });

  it("offers a retry when the service options fail", () => {
    harness.addonsError = new Error();
    const markup = renderSite(<BookingConfirmRoute />);
    expect(markup).toContain(bookingText.stepTwo.addonsError);
    expect(markup).toContain(commonText.states.retry);
  });

  it("shows slots in salon time and prices per locale (E-1)", () => {
    // 05:00 UTC is 14:00 in Asia/Tokyo, whatever the test machine's zone.
    for (const locale of ["vi", "ja"] as const) {
      expect(renderSite(<BookingConfirmRoute />, { locale })).toMatch(/<button[^>]*>14:00<\/button>/);
    }
    expect(renderSite(<BookingConfirmRoute />, { locale: "ja" })).toContain("¥6,980");
  });

  it("labels slots from startAt and disables only the ones the API marks unavailable (CLIENT-4)", () => {
    harness.availability = availabilityResponse("Asia/Tokyo", [
      openSlot("2026-11-30T05:00:00.000Z"),
      { ...openSlot("2026-11-30T05:30:00.000Z"), staffOptions: [], available: false },
    ]);
    const markup = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(markup).toMatch(/<button type="button" aria-pressed="false" class="[^"]*">14:00<\/button>/);
    expect(markup).toMatch(/<button type="button" disabled="" aria-pressed="false" class="[^"]*line-through[^"]*">14:30<\/button>/);
    expect(markup).not.toMatch(/<button[^>]*><\/button>/);
  });

  it("shows slot times in the branch's zone the API names (QUESTION-CLIENT-13)", () => {
    // 05:00 UTC is 12:00 in Ho Chi Minh City, the seed branch's zone.
    harness.availability = availabilityResponse("Asia/Ho_Chi_Minh", [openSlot("2026-11-30T05:00:00.000Z")]);
    expect(renderSite(<BookingConfirmRoute />, { locale: "ja" })).toMatch(/<button[^>]*>12:00<\/button>/);
  });

  it("explains a failed availability read and offers a retry, instead of 'no free times' (CLIENT-54)", () => {
    harness.availability = undefined;
    harness.availabilityError = new ApiClientError({ code: "OUTSIDE_BOOKING_WINDOW", status: 422, message: "Ngoai cua so" });
    const ja = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(ja).toContain("この日時はご予約いただける期間外です。別の日時をお選びください。");
    expect(ja).toContain("もう一度読み込む");
    expect(ja).not.toContain("この日に空き時間はありません。");

    harness.availabilityError = new ApiClientError({ code: "INTERNAL_ERROR", status: 500, message: "Loi" });
    const vi = renderSite(<BookingConfirmRoute />, { locale: "vi" });
    expect(vi).toContain("Không tải được khung giờ. Vui lòng thử lại.");
    expect(vi).toContain("Tải lại");
  });

  it("shows the sale price at step 2 too, add-ons on top (CLIENT-8)", () => {
    harness.sale = { saleId: "sale-1", name: "Winter", price: 5980, endsAt: null };
    const markup = renderSite(<BookingConfirmRoute />, { locale: "ja" });
    expect(markup).toContain('<span class="site-price-amount">¥5,980</span>');
    expect(markup).toMatch(/<s class="site-price-was">.*¥6,980<\/s>/);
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
