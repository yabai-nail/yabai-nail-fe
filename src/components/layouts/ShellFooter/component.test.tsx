import { SITE_RICH_TAGS } from "@/components/site";
import { renderSite } from "@/components/site/test-utils";
import { createSiteTranslator } from "@/i18n/site/translator";
import { describe, expect, it } from "vitest";

import { _ShellFooter, type ShellFooterData } from "./component";

const base: ShellFooterData = {
  brand: "YABAI",
  homeLabel: "YABAI — Trang chủ",
  showClose: true,
  closeTitle: "Đặt lịch làm nail tại YABAI",
  closeLine: "Chọn dịch vụ, chi nhánh và giờ hẹn. Không cần đăng ký tài khoản — chỉ cần xác nhận số điện thoại bằng mã SMS khi đặt lịch.",
  bookingHref: "/booking/services",
  bookingLabel: "Đặt lịch",
  description: "Tiệm nail tại Fukuoka. Đặt lịch trực tuyến.",
  pagesLabel: "Trang",
  pages: [
    { id: "services", href: "/services", label: "Dịch vụ" },
    { id: "designs", href: "/designs", label: "Mẫu nail" },
    { id: "branches", href: "/branches", label: "Chi nhánh" },
    { id: "booking", href: "/booking/services", label: "Đặt lịch" },
  ],
  branchesLabel: "Chi nhánh",
  branches: {
    status: "ready",
    branches: [
      {
        id: "b1",
        name: "博多店",
        address: "福岡県福岡市博多区博多駅南1-10-18-4F",
        timezone: "Asia/Tokyo",
        phone: "050-6872-5942",
        accessNote: "博多駅から徒歩3分",
        imageUrl: null,
      },
    ],
  },
  infoLabel: "Thông tin",
  info: [
    { id: "privacy", href: "/privacy", label: "Chính sách quyền riêng tư" },
    { id: "account-deletion", href: "/account-deletion", label: "Yêu cầu xóa tài khoản" },
  ],
  copyright: "© 2026 YABAI Nail Studio",
};

const render = (props: Partial<ShellFooterData> = {}) => renderSite(<_ShellFooter props={{ ...base, ...props }} />);

describe("customer footer", () => {
  // Critique item 14: one brand (no second wordmark), a centred close band, one button on phones.
  it("is the checker's closing footer with a centred booking close band and no name moment", () => {
    const markup = render();
    expect(markup).toMatch(/^<footer class="closing site-closing" data-close="">/);
    expect(markup).toContain(
      '<div class="site-close"><div class="site-wrap wrap site-close-wrap"><h2 class="t-h1 site-close-title">Đặt lịch làm nail tại YABAI</h2>',
    );
    expect(markup).toContain('<p class="t-lead site-close-line">Chọn dịch vụ, chi nhánh và giờ hẹn. Không cần đăng ký tài khoản — chỉ cần xác nhận số điện thoại bằng mã SMS khi đặt lịch.</p>');
    expect(markup).toContain(
      'class="site-btn site-btn--primary site-btn--lg site-close-book max-sm:hidden" href="/vi/booking/services">Đặt lịch</a>',
    );
    expect(markup).not.toContain("t-moment");
    expect(markup).not.toContain("close-word");
  });

  it("leaves the close out on the booking flow", () => {
    const markup = render({ showClose: false });
    expect(markup).toMatch(/^<footer class="closing site-closing">/);
    expect(markup).not.toContain("site-close");
    expect(markup).toContain("© 2026 YABAI Nail Studio");
  });

  it("lists real branch facts, the pages and the legal pages", () => {
    const markup = render();
    expect(markup).toContain('<p lang="ja" class="t-body site-facts-name font-medium">博多店</p>');
    expect(markup).toContain('href="tel:05068725942"');
    for (const href of ["/vi/services", "/vi/designs", "/vi/branches", "/vi/privacy", "/vi/account-deletion"]) {
      expect(markup).toContain(`href="${href}"`);
    }
    expect(markup).toContain("Tiệm nail tại Fukuoka. Đặt lịch trực tuyến.");
  });

  it("shows two skeletons while the branches load and drops the column when hidden", () => {
    const loading = render({ branches: { status: "loading" } });
    expect(loading).toContain('aria-busy="true"');
    expect(loading.match(/site-skel-lines/g)).toHaveLength(2);
    const hidden = render({ branches: { status: "hidden" } });
    expect(hidden).not.toContain("site-dir-branches");
    expect(hidden).toContain("Thông tin");
  });

  it("speaks Japanese on ja pages, links under /ja and holds no Vietnamese", () => {
    // The props the connected tier resolves, from the same catalogue keys.
    const t = createSiteTranslator("ja", "site.shell");
    const common = createSiteTranslator("ja", "site.common");
    const markup = renderSite(
      <_ShellFooter
        props={{
          ...base,
          homeLabel: t("brandHome", { brand: "YABAI" }),
          closeTitle: t.rich("footer.closeTitle", SITE_RICH_TAGS),
          closeLine: t("footer.closeLine"),
          bookingLabel: t("booking"),
          description: t("footer.description", { city: common("city") }),
          pagesLabel: t("footer.pagesLabel"),
          pages: [
            { id: "services", href: "/services", label: t("nav.services") },
            { id: "designs", href: "/designs", label: t("nav.designs") },
            { id: "branches", href: "/branches", label: t("nav.branches") },
            { id: "booking", href: "/booking/services", label: t("booking") },
          ],
          branchesLabel: t("footer.branchesLabel"),
          infoLabel: t("footer.infoLabel"),
          info: [
            { id: "privacy", href: "/privacy", label: t("footer.privacy") },
            { id: "account-deletion", href: "/account-deletion", label: t("footer.accountDeletion") },
          ],
          copyright: t("footer.copyright", { year: "2026" }),
        }}
      />,
      { locale: "ja" },
    );
    // Phrase spans, so iOS Safari (no auto-phrase) breaks only between phrases.
    expect(markup).toContain(
      '<h2 class="t-h1 site-close-title"><span class="site-ph">YABAIで</span><span class="site-ph">ネイルのご予約を</span></h2>',
    );
    // No registration, but the phone is confirmed by SMS: never "no sign-in needed".
    expect(markup).toContain("メニュー・店舗・日時をお選びください。アカウント登録は不要です。ご予約の際にSMSで電話番号を確認します。");
    expect(markup).toContain("福岡のネイルサロンです。オンラインでご予約いただけます。");
    expect(markup).toContain('aria-label="YABAI トップページ"');
    expect(markup).toContain('aria-label="ご案内"');
    expect(markup).toContain(">プライバシーポリシー<");
    expect(markup).toContain(">アカウント削除のご依頼<");
    expect(markup).toContain("© 2026 YABAI Nail Studio");
    for (const href of ["/ja/services", "/ja/designs", "/ja/branches", "/ja/booking/services", "/ja/privacy", "/ja/account-deletion"]) {
      expect(markup).toContain(`href="${href}"`);
    }
    // The switcher's "Tiếng Việt" is the one Vietnamese word a ja page shows, tagged lang="vi".
    expect(markup.replace(/<span lang="vi"[^>]*>[^<]*<\/span>/g, "")).not.toMatch(
      /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i,
    );
  });

  it("lists both languages after the legal links, the current one marked", () => {
    const markup = render();
    const info = markup.slice(markup.indexOf('class="site-dir-info"'));
    expect(info.indexOf('class="site-lang-list t-small"')).toBeGreaterThan(info.indexOf('href="/vi/account-deletion"'));
    expect(info).toContain(
      '<a hrefLang="ja" class="site-navword site-lang" href="/ja"><span class="sr-only">Ngôn ngữ: </span><span lang="ja" class="site-navword-text">日本語</span></a>',
    );
    expect(info).toContain('<a hrefLang="vi" aria-current="true" class="site-navword site-lang" href="/vi">');
  });

  it("carries none of the old invented facts", () => {
    const markup = render();
    expect(markup).not.toMatch(/Thảo Điền|Hồ Chí Minh|All rights reserved|Sài Gòn/);
  });
});
