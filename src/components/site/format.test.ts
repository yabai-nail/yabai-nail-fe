import { describe, expect, it } from "vitest";

import { formatMoney } from "@/lib/admin-format";
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatHours,
  formatList,
  formatPrice,
  formatShortDate,
  formatTime,
} from "./format";

// 2026-11-30 14:00 in Tokyo is 05:00 UTC; 23:30 UTC on the 29th is the 30th in Tokyo.
const AT = "2026-11-30T05:00:00.000Z";
const LATE = "2026-11-29T23:30:00.000Z";

describe("site formatters (plan section 5)", () => {
  it("prints yen with a half-width ¥: vi exactly as formatMoney, ja with ja-JP grouping", () => {
    expect(formatPrice(10_980, "vi")).toBe("¥10.980");
    expect(formatPrice(10_980, "vi")).toBe(formatMoney(10_980));
    expect(formatPrice(10_980, "ja")).toBe("¥10,980");
    expect(formatPrice(10_980, "ja").charCodeAt(0)).toBe(0x00a5);
    expect(formatPrice(10_980, "ja")).not.toContain("￥");
    expect(formatPrice(200, "ja")).toBe("¥200");
    expect(formatPrice(0, "ja")).toBe("¥0");
    expect(formatPrice(Number.NaN, "ja")).toBe("");
  });

  it("prints durations, and nothing for zero or unreadable", () => {
    expect(formatDuration(180, "vi")).toBe("180 phút");
    expect(formatDuration(180, "ja")).toBe("180分");
    for (const locale of ["vi", "ja"] as const) {
      expect(formatDuration(0, locale)).toBe("");
      expect(formatDuration(Number.NaN, locale)).toBe("");
    }
  });

  it("prints dates in Asia/Tokyo", () => {
    expect(formatDate(LATE, "vi")).toBe("30/11/2026");
    expect(formatDate(LATE, "ja")).toBe("2026年11月30日");
    expect(formatShortDate(LATE, "vi")).toBe("30/11");
    expect(formatShortDate(LATE, "ja")).toBe("11月30日");
    expect(formatDate("not a date", "ja")).toBe("");
    expect(formatShortDate("", "vi")).toBe("");
  });

  it("prints the booking date and time in salon time, not device time", () => {
    expect(formatDateTime(AT, "vi")).toBe("14:00 Thứ Hai, 30/11/2026");
    expect(formatDateTime(AT, "ja")).toBe("2026年11月30日(月) 14:00");
    expect(formatTime(AT)).toBe("14:00");
    expect(formatTime("2026-11-30T15:05:00.000Z")).toBe("00:05");
    expect(formatDateTime("nope", "vi")).toBe("");
    expect(formatTime("nope")).toBe("");
  });

  it("prints a booking time in the branch's zone when the API names one (QUESTION-CLIENT-13)", () => {
    // 05:00 UTC is 14:00 in Tokyo but 12:00 in Ho Chi Minh City (the seed branch).
    expect(formatTime(AT, "Asia/Ho_Chi_Minh")).toBe("12:00");
    expect(formatDateTime(AT, "ja", "Asia/Ho_Chi_Minh")).toBe("2026年11月30日(月) 12:00");
    expect(formatDateTime(AT, "vi", "Asia/Ho_Chi_Minh")).toBe("12:00 Thứ Hai, 30/11/2026");
    expect(formatTime(AT, "Asia/Tokyo")).toBe("14:00");
    // No zone, or one the runtime does not know, stays in salon time instead of throwing.
    expect(formatTime(AT, null)).toBe("14:00");
    expect(formatTime(AT, "Not/AZone")).toBe("14:00");
  });

  it("joins API opening hours with an en dash in vi and a wave dash in ja", () => {
    expect(formatHours("09:00", "23:00", "vi")).toBe("09:00–23:00");
    expect(formatHours("09:00", "23:00", "ja")).toBe("09:00〜23:00");
    expect(formatHours("09:00", "", "ja")).toBe("");
  });

  it("lists names the locale's way", () => {
    expect(formatList(["博多店", "天神店"], "vi")).toBe("博多店 và 天神店");
    expect(formatList(["A", "B", "C"], "vi")).toBe("A, B và C");
    expect(formatList(["博多店", "天神店"], "ja")).toBe("博多店、天神店");
    expect(formatList([], "ja")).toBe("");
  });
});
