import { describe, expect, it, vi } from "vitest";

import { renderSite } from "./test-utils";
import { LanguageSwitcher } from "./LanguageSwitcher";

const route = vi.hoisted(() => ({ pathname: "/ja/services", search: "branchId=x" }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
}));

describe("LanguageSwitcher", () => {
  it("links a ja page to the same vi page and query, named in Vietnamese", () => {
    route.pathname = "/ja/services";
    route.search = "branchId=x";
    const markup = renderSite(<LanguageSwitcher variant="header" />, { locale: "ja" });
    expect(markup).toBe(
      '<a hrefLang="vi" class="site-navword site-lang site-lang--header" href="/vi/services?branchId=x">' +
        '<span class="sr-only">言語： </span><span lang="vi" class="site-navword-text">Tiếng Việt</span></a>',
    );
  });

  it("links a vi page to the same ja page, named 日本語, with a Vietnamese sr-only prefix", () => {
    route.pathname = "/vi/designs/abc";
    route.search = "";
    const markup = renderSite(<LanguageSwitcher variant="header" />, { locale: "vi" });
    expect(markup).toContain('href="/ja/designs/abc"');
    expect(markup).toContain('hrefLang="ja"');
    expect(markup).toContain('<span lang="ja" class="site-navword-text">日本語</span>');
    expect(markup).toContain('<span class="sr-only">Ngôn ngữ: </span>');
  });

  it("keeps home on the locale root", () => {
    route.pathname = "/ja";
    route.search = "";
    expect(renderSite(<LanguageSwitcher variant="header" />, { locale: "ja" })).toContain('href="/vi"');
  });

  it("renders the phone menu row as a 56 px link", () => {
    route.pathname = "/ja/booking/services";
    route.search = "branchId=b";
    const markup = renderSite(<LanguageSwitcher variant="menu" />, { locale: "ja" });
    expect(markup).toMatch(/^<a hrefLang="vi" class="site-menu-row site-menu-action site-lang" href="\/vi\/booking\/services\?branchId=b">/);
    expect(markup).toContain('<span lang="vi">Tiếng Việt</span>');
  });

  it("lists both languages in the footer, the current one marked", () => {
    route.pathname = "/vi/privacy";
    route.search = "";
    const markup = renderSite(<LanguageSwitcher variant="footer" />, { locale: "vi" });
    expect(markup).toContain('<a hrefLang="ja" class="site-navword site-lang" href="/ja/privacy">');
    expect(markup).toContain('<a hrefLang="vi" aria-current="true" class="site-navword site-lang" href="/vi/privacy">');
    expect(markup.match(/aria-current/g)).toHaveLength(1);
    expect(markup).toContain(">日本語<");
    expect(markup).toContain(">Tiếng Việt<");
  });

  it("is links only, in every variant", () => {
    for (const variant of ["header", "menu", "footer"] as const) {
      for (const locale of ["ja", "vi"] as const) {
        const markup = renderSite(<LanguageSwitcher variant={variant} />, { locale });
        expect(markup).not.toContain("<button");
        expect(markup).toContain("<a ");
      }
    }
  });
});
