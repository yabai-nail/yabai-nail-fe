import { describe, expect, it } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import type { SiteLocale } from "@/i18n/site/routing";
import { AccountDeletionDocumentVi } from "./account-deletion-document-vi";
import AccountDeletionRoute, { generateMetadata } from "./page";

const params = (locale: SiteLocale) =>
  ({ params: Promise.resolve({ locale }) }) as PageProps<"/[locale]/account-deletion">;

const NOTICE =
  "このページは、現在ベトナム語でのみご案内しています。アカウント削除のご依頼やご不明な点は、yabainail@gmail.com までご連絡ください。";

describe("/[locale]/account-deletion", () => {
  it("renders exactly the Vietnamese document in vi, with no notice", async () => {
    const markup = renderSite(await AccountDeletionRoute(params("vi")), { locale: "vi" });
    const documentOnly = renderSite(<AccountDeletionDocumentVi />, { locale: "vi" });
    expect(markup).toBe(`<main id="main" class="flex-1">${documentOnly}</main>`);
    expect(markup).not.toContain("role=\"note\"");
  });

  it("puts the Japanese notice above the Vietnamese document in ja", async () => {
    const markup = renderSite(await AccountDeletionRoute(params("ja")), { locale: "ja" });
    expect(markup).toContain(NOTICE);
    expect(markup.indexOf(NOTICE)).toBeLessThan(markup.indexOf("lang=\"vi\""));
    expect(markup).toContain("<div lang=\"vi\">");
    expect(markup).toContain("Yêu cầu xóa tài khoản");
    expect(markup).toContain("href=\"/ja/privacy\"");
  });

  it("keeps the vi title and points the ja canonical at /vi/account-deletion", async () => {
    const vi = await generateMetadata(params("vi"));
    expect(vi.title).toEqual({ absolute: "Yêu cầu xóa tài khoản — Yabai Nail" });
    expect(vi.description).toBe("Cách yêu cầu xóa tài khoản Yabai Nail và dữ liệu liên quan của bạn.");
    expect(vi.alternates).toEqual({ canonical: "/vi/account-deletion" });

    const ja = await generateMetadata(params("ja"));
    expect(ja.title).toEqual({ absolute: "アカウント削除のご依頼｜Yabai Nail" });
    expect(ja.alternates).toEqual({ canonical: "/vi/account-deletion" });
  });
});
