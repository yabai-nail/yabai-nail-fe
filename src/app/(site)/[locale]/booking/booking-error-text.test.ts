import { describe, expect, it } from "vitest";

import { createSiteTranslator } from "@/i18n/site/translator";
import { getSiteMessages } from "@/i18n/site/messages";
import { SITE_LOCALES } from "@/i18n/site/routing";
import { ApiClientError } from "@/service";

import { BOOKING_ERROR_CODES, BOOKING_ERROR_KEYS, bookingErrorKey, bookingErrorText } from "./booking-error-text";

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
});
