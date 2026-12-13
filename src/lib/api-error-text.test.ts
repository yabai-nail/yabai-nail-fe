import { describe, expect, it } from "vitest";

import vi from "../../messages/vi.json";
import ja from "../../messages/ja.json";
import en from "../../messages/en.json";
import { ApiClientError } from "@/service/api/contracts";
import { apiErrorCode, apiErrorText, LOCALIZED_API_ERROR_CODES } from "./api-error-text";

const t = (key: string, values?: Record<string, string>) => (values ? `${key}:${JSON.stringify(values)}` : key);

describe("apiErrorText (CLIENT-19)", () => {
  it("names a known API code from the catalogue instead of the API's unaccented Vietnamese", () => {
    const error = new ApiClientError({ message: "Khong the chuyen trang thai lich hen.", code: "INVALID_APPOINTMENT_TRANSITION", status: 409 });
    expect(apiErrorText(error, t, "fallback")).toBe("INVALID_APPOINTMENT_TRANSITION");
  });

  it("names an unlisted API code with the generic line, which carries the code and the API message", () => {
    const error = new ApiClientError({ message: "Ma khuyen mai da ton tai.", code: "PROMOTION_CODE_CONFLICT", status: 409 });
    expect(apiErrorText(error, t, "fallback")).toBe(`unknown:${JSON.stringify({ code: "PROMOTION_CODE_CONFLICT", message: "Ma khuyen mai da ton tai." })}`);
  });

  it("keeps a message the console wrote itself, which is already in the reader's language", () => {
    expect(apiErrorText(new Error("Chọn chi nhánh trước."), t, "fallback")).toBe("Chọn chi nhánh trước.");
  });

  it("falls back to the caller's line, then to the generic one, for anything else", () => {
    expect(apiErrorText("boom", t, "fallback")).toBe("fallback");
    expect(apiErrorText(undefined, t)).toBe("failed");
  });

  it("reads the code by shape, so a value from another module copy still counts", () => {
    expect(apiErrorCode(Object.assign(new Error("x"), { code: "SHIFT_OVERLAP" }))).toBe("SHIFT_OVERLAP");
    expect(apiErrorCode(new Error("x"))).toBeNull();
    expect(apiErrorCode({ code: "SHIFT_OVERLAP" })).toBeNull();
  });

  it.each([["vi", vi], ["ja", ja], ["en", en]] as const)("has a %s line for every listed code", (_locale, catalogue) => {
    const lines = (catalogue as { admin: { apiErrors: Record<string, string> } }).admin.apiErrors;
    for (const key of ["failed", "unknown", ...LOCALIZED_API_ERROR_CODES]) {
      expect(lines[key], key).toEqual(expect.any(String));
      expect(lines[key].length, key).toBeGreaterThan(0);
    }
  });
});

it.each(["POINT_BALANCE_INSUFFICIENT", "POINT_REDEMPTION_LIMIT_EXCEEDED", "POINT_REDEMPTION_INCREMENT_INVALID", "POINT_REDEMPTION_INVALID", "COUPON_NOT_APPLICABLE"])("E3-CO-3: localizes %s in all console languages", (code) => {
  for (const catalogue of [vi, ja, en]) {
    const lines = catalogue.admin.apiErrors as Record<string, string>;
    const error = new ApiClientError({ message: "raw server text", code, status: 409 });
    const text = apiErrorText(error, (key) => lines[key]);
    expect(text).toBeTruthy();
    expect(text).not.toContain("{code}");
    expect(text).toBe(lines[code]);
  }
});
it.each([["vi", vi], ["ja", ja], ["en", en]] as const)("localizes opening hours validation and refusals in %s", (_locale, catalogue) => {
  const lines = catalogue.admin.apiErrors as Record<string, string>;
  const error = new ApiClientError({ message: "Outside hours", code: "OUTSIDE_OPENING_HOURS", status: 422 });
  expect(apiErrorText(error, (key) => lines[key])).toBeTruthy();
  expect(apiErrorText(error, (key) => lines[key])).toBe(lines.OUTSIDE_OPENING_HOURS);
  const modal = catalogue.admin.branches.modal as Record<string, string>;
  for (const key of ["opensAt", "closesAt", "hoursInvalid", "hoursOrderInvalid"]) expect(modal[key]).toBeTruthy();
  expect((catalogue.admin.branches as unknown as Record<string, string>).openingHours).toBeTruthy();
  expect((catalogue.admin.appointments.booking as Record<string, string>).openingHours).toContain("{opensAt}");
  expect((catalogue.admin.appointments.booking as Record<string, string>).openingHours).toContain("{closesAt}");
});