import { describe, expect, it } from "vitest";

import { EmptyState } from "@/components/site";
import { renderSite } from "@/components/site/test-utils";
import SiteNotFound from "@/app/(site)/[locale]/not-found";
import { siteMetadata, localizedPath } from "./metadata";
import { getSiteMessages, SITE_NAMESPACES } from "./messages";
import { SITE_LOCALES } from "./routing";
import { siteOrigin } from "./site-url";
import { createSiteTranslator, getSiteTranslator } from "./translator";

const keysOf = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

describe("site catalogues", () => {
  it("load as { site: { …8 namespaces } } for both locales", () => {
    for (const locale of SITE_LOCALES) {
      const messages = getSiteMessages(locale);
      expect(Object.keys(messages)).toEqual(["site"]);
      expect(Object.keys(messages.site)).toEqual([...SITE_NAMESPACES]);
      expect(SITE_NAMESPACES).toEqual(["common", "shell", "home", "services", "designs", "branches", "booking", "legal"]);
    }
  });

  it("carry the same common keys in ja and vi, none empty", () => {
    const vi = keysOf(getSiteMessages("vi").site.common).sort();
    const ja = keysOf(getSiteMessages("ja").site.common).sort();
    expect(ja).toEqual(vi);
    const t = { vi: createSiteTranslator("vi", "site.common"), ja: createSiteTranslator("ja", "site.common") };
    for (const key of vi) for (const locale of SITE_LOCALES) expect(t[locale].raw(key), `${locale} ${key}`).toMatch(/\S/);
  });

  it("label every amenity and payment code the API sends, in both locales", () => {
    const amenities = ["WIFI", "REFRESHMENTS", "PHONE_CHARGING", "LUGGAGE_STORAGE"];
    const payments = ["CASH", "PAYPAY", "VISA", "MASTERCARD", "JCB", "AMEX"];
    for (const locale of SITE_LOCALES) {
      const t = createSiteTranslator(locale, "site.common");
      for (const code of amenities) expect(t.has(`amenity.${code}`), `${locale} ${code}`).toBe(true);
      for (const code of payments) expect(t.has(`payment.${code}`), `${locale} ${code}`).toBe(true);
    }
    expect(createSiteTranslator("ja", "site.common")("payment.CASH")).toBe("現金");
    expect(createSiteTranslator("vi", "site.common")("payment.CASH")).toBe("Tiền mặt");
  });

  it("format ICU arguments and rich tags in both locales", async () => {
    const vi = await getSiteTranslator("vi", "site.common");
    const ja = await getSiteTranslator("ja", "site.common");
    expect(vi("design.numbered", { number: "29" })).toBe("Mẫu 29");
    expect(ja("design.numbered", { number: "29" })).toBe("デザイン No.29");
    expect(vi.markup("price.from", { price: "¥7.980", prefix: (chunks) => `[${chunks}]`, amount: (chunks) => `<${chunks}>` })).toBe(
      "[từ ]<¥7.980>",
    );
    expect(ja.markup("price.from", { price: "¥7,980", prefix: (chunks) => `[${chunks}]`, amount: (chunks) => `<${chunks}>` })).toBe(
      "<¥7,980>[〜]",
    );
  });

  // Owner ruling (2026-11-30): booking needs no registration, but POST /appointments
  // needs a customer sign-in, which confirms the phone by an SMS code. So any line
  // that says "no account needed" must also say the SMS confirmation.
  it("never claims booking needs no account without the SMS phone confirmation", () => {
    const NO_ACCOUNT = /không cần (tạo |đăng ký )?tài khoản|アカウント登録(は不要|不要|なし)|登録不要/i;
    const valuesOf = (value: unknown, path = ""): Array<[string, string]> =>
      value && typeof value === "object"
        ? Object.entries(value).flatMap(([key, child]) => valuesOf(child, path ? `${path}.${key}` : key))
        : [[path, String(value)]];
    const claims = SITE_LOCALES.flatMap((locale) =>
      valuesOf(getSiteMessages(locale).site).filter(([, text]) => NO_ACCOUNT.test(text)).map(([key, text]) => ({ locale, key, text })),
    );
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) expect(claim, `${claim.locale} ${claim.key}`).toMatchObject({ text: expect.stringContaining("SMS") });
  });
});

describe("site 404", () => {
  it("reads common.notFound in each locale and links home with the prefix", () => {
    const ja = renderSite(<SiteNotFound />, { locale: "ja" });
    expect(ja).toContain("ページが見つかりません。");
    expect(ja).toContain('href="/ja"');
    expect(ja).not.toMatch(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i);
    const vi = renderSite(<SiteNotFound />, { locale: "vi" });
    expect(vi).toBe(renderSite(<main id="main" className="flex-1"><section className="site-section"><div className="site-wrap wrap"><EmptyState title="Không tìm thấy trang này." action={{ href: "/", label: "Về trang chủ" }} /></div></section></main>));
  });
});

describe("siteMetadata", () => {
  it("gives a per-locale canonical, the hreflang pair with x-default, and OG locales", () => {
    const meta = siteMetadata({ locale: "ja", path: "/services", title: "メニュー・料金｜YABAI Nail Studio", description: "d" });
    expect(meta.title).toEqual({ absolute: "メニュー・料金｜YABAI Nail Studio" });
    expect(meta.alternates).toEqual({
      canonical: "/ja/services",
      languages: { ja: "/ja/services", vi: "/vi/services", "x-default": "/services" },
    });
    expect(meta.openGraph).toEqual({
      type: "website",
      siteName: "YABAI Nail Studio",
      locale: "ja_JP",
      alternateLocale: ["vi_VN"],
      title: "メニュー・料金｜YABAI Nail Studio",
      description: "d",
      url: "/ja/services",
    });
    expect(meta.twitter).toEqual({ card: "summary", title: "メニュー・料金｜YABAI Nail Studio", description: "d" });
    expect(siteMetadata({ locale: "vi", path: "/services", title: "t" }).openGraph).toMatchObject({ locale: "vi_VN", alternateLocale: ["ja_JP"] });
  });

  it("maps the home path to /ja and /vi, with / as x-default", () => {
    expect(siteMetadata({ locale: "vi", path: "/", title: "YABAI Nail Studio" }).alternates).toEqual({
      canonical: "/vi",
      languages: { ja: "/ja", vi: "/vi", "x-default": "/" },
    });
    expect(localizedPath("ja", "/")).toBe("/ja");
    expect(localizedPath("vi", "designs")).toBe("/vi/designs");
  });

  it("points a ja legal page at its Vietnamese canonical, without an hreflang pair", () => {
    expect(siteMetadata({ locale: "ja", path: "/privacy", title: "プライバシーポリシー｜Yabai Nail", canonicalLocale: "vi" }).alternates).toEqual({
      canonical: "/vi/privacy",
    });
    expect(siteMetadata({ locale: "vi", path: "/privacy", title: "t", canonicalLocale: "vi" }).alternates).toEqual({
      canonical: "/vi/privacy",
    });
  });
});

describe("siteOrigin", () => {
  it("prefers NEXT_PUBLIC_SITE_URL, then the Vercel production host, then localhost", () => {
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "https://yabai.example/path", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }).href).toBe(
      "https://yabai.example/",
    );
    expect(siteOrigin({ VERCEL_PROJECT_PRODUCTION_URL: "yabai-nail-fe-zeta.vercel.app" }).href).toBe("https://yabai-nail-fe-zeta.vercel.app/");
    expect(siteOrigin({ NEXT_PUBLIC_SITE_URL: "not a url" }).href).toBe("http://localhost:3000/");
    expect(siteOrigin({}).href).toBe("http://localhost:3000/");
  });
});
