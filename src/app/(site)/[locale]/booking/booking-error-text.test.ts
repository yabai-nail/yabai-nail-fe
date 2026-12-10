import { describe, expect, it } from "vitest";

import { createSiteTranslator } from "@/i18n/site/translator";
import { getSiteMessages } from "@/i18n/site/messages";
import { SITE_LOCALES } from "@/i18n/site/routing";
import { ApiClientError } from "@/service";

import {
  BOOKING_ERROR_CODES,
  BOOKING_ERROR_KEYS,
  availabilityErrorText,
  bookingErrorKey,
  bookingErrorText,
} from "./booking-error-text";

const apiError = (code: string) => new ApiClientError({ code, message: "Khung gio vua duoc nguoi khac chon." });

describe("bookingErrorText (E-2)", () => {
  it("has a line for every key in both locales", () => {
    for (const locale of SITE_LOCALES) {
      const errors = (getSiteMessages(locale) as unknown as { site: { booking: { errors: Record<string, string> } } })
        .site.booking.errors;
      expect(Object.keys(errors).sort()).toEqual([...BOOKING_ERROR_KEYS].sort());
    }
    for (const key of Object.values(BOOKING_ERROR_CODES)) expect(BOOKING_ERROR_KEYS).toContain(key);
  });

  it("maps known API codes and never prints the API message", () => {
    const ja = createSiteTranslator("ja", "site.booking");
    const vi = createSiteTranslator("vi", "site.booking");
    expect(bookingErrorText(apiError("SLOT_NO_LONGER_AVAILABLE"), ja)).toBe(
      "この時間は、ほかのお客様のご予約が入りました。別の時間をお選びください。",
    );
    expect(bookingErrorText(apiError("SLOT_NO_LONGER_AVAILABLE"), vi)).toBe(
      "Khung giờ vừa được người khác chọn. Vui lòng chọn giờ khác.",
    );
    expect(bookingErrorKey(apiError("UNAUTHENTICATED"))).toBe("signIn");
    expect(bookingErrorKey(apiError("ADD_ON_UNAVAILABLE"))).toBe("serviceUnavailable");
    expect(bookingErrorKey(new ApiClientError({ message: "offline" }))).toBe("network");
  });

  it("gives the generic line for unknown codes and non-API errors", () => {
    const ja = createSiteTranslator("ja", "site.booking");
    expect(bookingErrorKey(apiError("FORBIDDEN"))).toBe("generic");
    expect(bookingErrorKey(apiError("toString"))).toBe("generic");
    expect(bookingErrorKey(new Error("Boom"))).toBe("generic");
    expect(bookingErrorKey("nope")).toBe("generic");
    expect(bookingErrorText(new Error("Boom"), ja)).toBe("ご予約を完了できませんでした。もう一度お試しください。");
  });

  it("explains a refused DTO, a changed price and an expired hold (CLIENT-5, CLIENT-7, Q9)", () => {
    expect(bookingErrorKey(apiError("REQUEST_FAILED"))).toBe("invalid");
    expect(bookingErrorKey(apiError("QUOTE_EXPIRED"))).toBe("priceChanged");
    expect(bookingErrorKey(apiError("CONFIRMATION_EXPIRED"))).toBe("holdExpired");
  });

  it("says why free times could not be read instead of 'no free times' (CLIENT-54)", () => {
    const ja = createSiteTranslator("ja", "site.booking");
    const vi = createSiteTranslator("vi", "site.booking");
    expect(availabilityErrorText(apiError("OUTSIDE_BOOKING_WINDOW"), ja)).toBe(
      "この日時はご予約いただける期間外です。別の日時をお選びください。",
    );
    expect(availabilityErrorText(apiError("STAFF_UNAVAILABLE"), vi)).toBe(
      "Kỹ thuật viên không nhận được lịch này. Vui lòng chọn kỹ thuật viên hoặc giờ khác.",
    );
    expect(availabilityErrorText(new ApiClientError({ message: "offline" }), ja)).toBe(
      "接続できませんでした。通信環境をご確認のうえ、もう一度お試しください。",
    );
    expect(availabilityErrorText(apiError("INTERNAL_ERROR"), ja)).toBe(
      "空き時間を読み込めませんでした。もう一度お試しください。",
    );
    expect(availabilityErrorText(apiError("INTERNAL_ERROR"), vi)).toBe(
      "Không tải được khung giờ. Vui lòng thử lại.",
    );
  });
});
