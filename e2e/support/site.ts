import type { Page, Request } from "@playwright/test";

import { expect, siteText } from "./fixtures";

export type SiteLocale = "vi" | "ja";

/** A yen amount as the site prints it: vi `¥6.600`, ja `¥6,600`. */
export function yen(amount: number, locale: SiteLocale): string {
  const digits = String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, locale === "vi" ? "." : ",");
  return `¥${digits}`;
}

/** The salon's display code for a booking (public-booking-submit.ts appointmentCode). */
export function displayCode(appointmentId: string): string {
  return `YN-${appointmentId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export const step2 = (locale: SiteLocale, key: string) => siteText(locale, "booking", `stepTwo.${key}`);

export function bookingUrl(locale: SiteLocale, branchId: string, serviceId: string): string {
  return `/${locale}/booking?branchId=${branchId}&serviceId=${serviceId}`;
}

/** Signs in through the site's own login dialog: phone, then the development OTP. */
export async function signInOnSite(page: Page, locale: SiteLocale, phone: string): Promise<void> {
  const login = (key: string) => siteText(locale, "shell", `login.${key}`);
  await page.getByRole("button", { name: siteText(locale, "shell", "account.signIn") }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(login("phoneLabel")).fill(phone);
  await dialog.getByRole("button", { name: login("send") }).click();
  await dialog.getByLabel(login("codeLabel")).fill("123456");
  await dialog.getByRole("button", { name: login("verify"), exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: siteText(locale, "shell", "account.signIn") })).toHaveCount(0);
}

export function staffRegion(page: Page, locale: SiteLocale) {
  return page.getByRole("region", { name: step2(locale, "staffLabel") });
}

export function timeRegion(page: Page, locale: SiteLocale) {
  return page.getByRole("region", { name: step2(locale, "timeLabel") });
}

/** The slot chips as the customer sees them, in order. */
export async function slotLabels(page: Page, locale: SiteLocale): Promise<string[]> {
  const chips = timeRegion(page, locale).getByRole("listitem").getByRole("button");
  await expect(chips.first()).toBeVisible();
  return (await chips.allInnerTexts()).map((text) => text.trim());
}

export function slotButton(page: Page, locale: SiteLocale, label: string) {
  return timeRegion(page, locale).getByRole("button", { name: label, exact: true });
}

export async function pickDate(page: Page, locale: SiteLocale, date: string): Promise<void> {
  await page.getByLabel(step2(locale, "date")).fill(date);
}

export async function fillContact(page: Page, locale: SiteLocale, name: string, phone: string): Promise<void> {
  await page.getByPlaceholder(step2(locale, "namePlaceholder")).fill(name);
  await page.getByPlaceholder(step2(locale, "phonePlaceholder")).fill(phone);
}

export function submitButton(page: Page, locale: SiteLocale) {
  return page.getByRole("button", { name: step2(locale, "submit") });
}

/** The create request the page sends, observed (never altered). */
export function waitForCreate(page: Page): Promise<Request> {
  return page.waitForRequest((request) => request.method() === "POST" && /\/api\/v1\/appointments$/.test(request.url()));
}
