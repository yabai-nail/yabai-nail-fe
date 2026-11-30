import { describe, expect, it } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import type { SiteLocale } from "@/i18n/site/routing";
import PrivacyRoute, { generateMetadata } from "./page";
import { PrivacyDocumentVi } from "./privacy-document-vi";

const params = (locale: SiteLocale) => ({ params: Promise.resolve({ locale }) }) as PageProps<"/[locale]/privacy">;

const NOTICE =
  "このプライバシーポリシーは、現在ベトナム語版のみを掲載しています。日本語版は内容を確認したうえで掲載いたします。ご不明な点は yabainail@gmail.com までお問い合わせください。";

describe("/[locale]/privacy", () => {
  it("renders exactly the Vietnamese document in vi, with no notice", async () => {
    const markup = renderSite(await PrivacyRoute(params("vi")), { locale: "vi" });
    const documentOnly = renderSite(<PrivacyDocumentVi />, { locale: "vi" });
    expect(markup).toBe(`<main id="main" class="flex-1">${documentOnly}</main>`);
    expect(markup).not.toContain("role=\"note\"");
  });

  it("puts the Japanese notice above the Vietnamese document in ja", async () => {
    const markup = renderSite(await PrivacyRoute(params("ja")), { locale: "ja" });
    expect(markup).toContain(NOTICE);
    expect(markup.indexOf(NOTICE)).toBeLessThan(markup.indexOf("lang=\"vi\""));
    expect(markup).toContain("<div lang=\"vi\">");
    expect(markup).toContain("Chính sách quyền riêng tư");
    expect(markup).toContain("href=\"/ja/account-deletion\"");
  });

  it("keeps the vi title and points the ja canonical at /vi/privacy", async () => {
    const vi = await generateMetadata(params("vi"));
    expect(vi.title).toEqual({ absolute: "Chính sách quyền riêng tư — Yabai Nail" });
    expect(vi.description).toBe("Cách ứng dụng Yabai Nail thu thập, sử dụng và bảo vệ thông tin của bạn.");
    expect(vi.alternates).toEqual({ canonical: "/vi/privacy" });

    const ja = await generateMetadata(params("ja"));
    expect(ja.title).toEqual({ absolute: "プライバシーポリシー｜Yabai Nail" });
    expect(ja.alternates).toEqual({ canonical: "/vi/privacy" });
  });
});
