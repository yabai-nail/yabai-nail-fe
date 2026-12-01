import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { ButtonLink, Photo, TextLink } from "@/components/site";
import { renderSite } from "@/components/site/test-utils";
import proxy, { config } from "@/proxy";
import { Link } from "./navigation";
import { isSiteLocale, SITE_COOKIE_NAME, SITE_DEFAULT_LOCALE, SITE_LOCALES, siteRouting } from "./routing";

const ADMIN_COOKIE = ["NEXT", "LOCALE"].join("_");

const visit = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(new URL(path, "http://localhost:3101"), { headers }));

const matcher = new RegExp(`^${config.matcher[0]}$`);

describe("site routing", () => {
  it("serves ja and vi, both prefixed, with ja as the default", () => {
    expect(SITE_LOCALES).toEqual(["ja", "vi"]);
    expect(SITE_DEFAULT_LOCALE).toBe("ja");
    expect(siteRouting.localePrefix).toBe("always");
    expect(siteRouting.alternateLinks).toBe(false);
  });

  it("keeps its own cookie, never the admin console's", () => {
    expect(SITE_COOKIE_NAME).toBe("SITE_LOCALE");
    expect(siteRouting.localeCookie).toEqual({ name: "SITE_LOCALE", maxAge: 31_536_000, sameSite: "lax" });
  });

  it("recognises only the two site locales", () => {
    expect(isSiteLocale("ja")).toBe(true);
    expect(isSiteLocale("vi")).toBe(true);
    for (const value of ["en", "admin", "JA", "", null, undefined, 1]) expect(isSiteLocale(value)).toBe(false);
  });
});

describe("site proxy", () => {
  it("redirects unprefixed paths with 307 by cookie, then Accept-Language, then ja, keeping the query", () => {
    const cases: Array<[string, Record<string, string>, string]> = [
      ["/services", { "accept-language": "vi-VN,vi;q=0.9" }, "/vi/services"],
      ["/services", {}, "/ja/services"],
      ["/services", { "accept-language": "ja" }, "/ja/services"],
      ["/services", { "accept-language": "en-US,en;q=0.9" }, "/ja/services"],
      ["/services", { "accept-language": "ja", cookie: "SITE_LOCALE=vi" }, "/vi/services"],
      ["/services?branchId=x", {}, "/ja/services?branchId=x"],
      ["/", {}, "/ja"],
      ["/booking?branchId=b&serviceId=s", { "accept-language": "vi" }, "/vi/booking?branchId=b&serviceId=s"],
      ["/privacy", {}, "/ja/privacy"],
    ];
    for (const [path, headers, target] of cases) {
      const response = visit(path, headers);
      expect(response.status, path).toBe(307);
      const location = new URL(response.headers.get("location") ?? "");
      expect(`${location.pathname}${location.search}`, path).toBe(target);
    }
  });

  it("never writes the admin console's cookie", () => {
    for (const [path, headers] of [
      ["/services", { "accept-language": "vi" }],
      ["/vi/services", { "accept-language": "ja", "sec-fetch-dest": "document" }],
      ["/ja", { "accept-language": "vi", "sec-fetch-dest": "document" }],
    ] as const) {
      const cookies = visit(path, headers).headers.get("set-cookie") ?? "";
      expect(cookies).not.toContain(ADMIN_COOKIE);
    }
    expect(visit("/vi/services", { "accept-language": "ja", "sec-fetch-dest": "document" }).headers.get("set-cookie")).toContain(
      "SITE_LOCALE=vi",
    );
  });

  it("lets prefixed paths through", () => {
    expect(visit("/ja/services").headers.get("location")).toBeNull();
    expect(visit("/vi/designs/abc").headers.get("location")).toBeNull();
  });

  it("skips /admin, Next internals and files, but not /adminx", () => {
    for (const path of ["/admin", "/admin/", "/admin/settings", "/_next/static/x.js", "/favicon.ico", "/icon.png", "/apple-icon.png", "/sitemap.xml"]) {
      expect(matcher.test(path), path).toBe(false);
    }
    for (const path of ["/", "/services", "/ja/booking/services", "/adminx", "/designs/abc"]) {
      expect(matcher.test(path), path).toBe(true);
    }
  });
});

describe("site links", () => {
  it("prefix internal hrefs with the current locale", () => {
    expect(renderSite(<Link href="/services">x</Link>, { locale: "ja" })).toBe('<a href="/ja/services">x</a>');
    expect(renderSite(<Link href="/">x</Link>, { locale: "vi" })).toBe('<a href="/vi">x</a>');
    expect(renderSite(<ButtonLink href={{ pathname: "/booking", query: { branchId: "b" } }}>x</ButtonLink>, { locale: "ja" })).toContain(
      'href="/ja/booking?branchId=b"',
    );
    expect(renderSite(<Photo src="/p.webp" alt="" ratio="1/1" sizes="1px" href="/designs/d" />, { locale: "ja" })).toContain(
      'href="/ja/designs/d"',
    );
  });

  it("leave tel:, mailto:, https: and #hash hrefs unchanged", () => {
    for (const locale of SITE_LOCALES) {
      expect(renderSite(<TextLink href="tel:05068725942">x</TextLink>, { locale })).toContain('href="tel:05068725942"');
      expect(renderSite(<TextLink href="mailto:yabainail@gmail.com">x</TextLink>, { locale })).toContain('href="mailto:yabainail@gmail.com"');
      expect(renderSite(<TextLink href="https://www.google.com/maps" external>x</TextLink>, { locale })).toContain(
        'href="https://www.google.com/maps"',
      );
      expect(renderSite(<Link href="#main">x</Link>, { locale })).toBe('<a href="#main">x</a>');
    }
  });
});
