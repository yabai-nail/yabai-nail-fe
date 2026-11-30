import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import type { SiteLocale } from "@/i18n/site/routing";
import { formatMoney } from "@/lib/admin-format";

/**
 * The site's formatters (plan section 5). Pure, one locale argument, always
 * in salon time (Asia/Tokyo). Unreadable input gives "" so nothing prints
 * "NaN" or "Invalid Date". vi output is exactly what the site printed before.
 */

const TIME_ZONE = DEFAULT_TIME_ZONE;

const readDate = (iso: string): Date | null => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

const jaNumber = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });

/**
 * A yen price: vi `¥10.980` (formatMoney, read-only use), ja `¥10,980` with a
 * half-width ¥. ja-JP currency style would print the full-width ￥.
 */
export function formatPrice(amount: number, locale: SiteLocale): string {
  if (!Number.isFinite(amount)) return "";
  if (locale === "vi") return formatMoney(amount);
  const digits = jaNumber.format(Math.abs(Math.round(amount)));
  return `${amount < 0 ? "-" : ""}¥${digits}`;
}

/** "180 phút" / "180分". Zero or unreadable gives "". */
export function formatDuration(minutes: number, locale: SiteLocale): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "";
  const whole = Math.round(minutes);
  return locale === "ja" ? `${whole}分` : `${whole} phút`; // i18n-check: allow the duration unit plan section 5 fixes in format.ts
}

const DATE: Record<SiteLocale, Intl.DateTimeFormat> = {
  vi: new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" }),
  ja: new Intl.DateTimeFormat("ja-JP", { timeZone: TIME_ZONE, year: "numeric", month: "long", day: "numeric" }),
};

/** "30/11/2026" / "2026年11月30日". */
export function formatDate(iso: string, locale: SiteLocale): string {
  const date = readDate(iso);
  return date ? DATE[locale].format(date) : "";
}

const SHORT_DATE: Record<SiteLocale, Intl.DateTimeFormat> = {
  vi: new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" }),
  ja: new Intl.DateTimeFormat("ja-JP", { timeZone: TIME_ZONE, month: "long", day: "numeric" }),
};

/** "30/11" / "11月30日" (a notice's end date). */
export function formatShortDate(iso: string, locale: SiteLocale): string {
  const date = readDate(iso);
  return date ? SHORT_DATE[locale].format(date) : "";
}

const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "14:00" in salon time, both locales (a booking slot). */
export function formatTime(iso: string): string {
  const date = readDate(iso);
  return date ? TIME.format(date) : "";
}

const VI_DATE_TIME = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const JA_DATE_WEEKDAY = new Intl.DateTimeFormat("ja-JP", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});

/** "14:00 Thứ Hai, 30/11/2026" / "2026年11月30日(月) 14:00", in salon time (the booking confirmation). */
export function formatDateTime(iso: string, locale: SiteLocale): string {
  const date = readDate(iso);
  if (!date) return "";
  return locale === "ja" ? `${JA_DATE_WEEKDAY.format(date)} ${TIME.format(date)}` : VI_DATE_TIME.format(date);
}

/** Opening hours from the API's "HH:mm" strings: "09:00–23:00" / "09:00〜23:00". */
export function formatHours(open: string, close: string, locale: SiteLocale): string {
  if (!open.trim() || !close.trim()) return "";
  return `${open.trim()}${locale === "ja" ? "〜" : "–"}${close.trim()}`;
}

/** "A, B và C" / "A、B、C" (Intl.ListFormat, conjunction). */
export function formatList(names: ReadonlyArray<string>, locale: SiteLocale): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
}
