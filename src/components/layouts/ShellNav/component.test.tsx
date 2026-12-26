import { renderSite } from "@/components/site/test-utils";
import { createSiteTranslator } from "@/i18n/site/translator";
import { describe, expect, it, vi } from "vitest";

import { _ActionBar, isBookingPath } from "./ActionBar";
import { _ShellNav, type ShellNavData } from "./component";

const route = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", async (load) => ({
  ...(await load<object>()),
  useSearchParams: () => new URLSearchParams(route.search),
}));

const on = {
  toggleTheme: vi.fn(),
  toggleMenu: vi.fn(),
  closeMenu: vi.fn(),
  openLogin: vi.fn(),
  signOut: vi.fn(),
};

const base: ShellNavData = {
  copy: {
    skipLink: "Bỏ qua đến nội dung",
    navLabel: "Điều hướng chính",
    homeLabel: "YABAI — Trang chủ",
    signIn: "Đăng nhập",
    signOut: "Đăng xuất",
    menuDialogLabel: "Menu",
    menuClose: "Đóng menu",
    menuNavLabel: "Điều hướng trên thiết bị di động",
  },
  brand: "YABAI",
  routes: [
    { id: "services", href: "/services", label: "Dịch vụ", isCurrent: true },
    { id: "designs", href: "/designs", label: "Mẫu nail", isCurrent: false },
    { id: "branches", href: "/branches", label: "Chi nhánh", isCurrent: false },
  ],
  bookingHref: "/booking/services",
  bookingLabel: "Đặt lịch",
  isBookingCurrent: false,
  isDark: false,
  isThemeReady: true,
  themeLabel: "Chuyển sang giao diện tối",
  isMenuOpen: false,
  menuLabel: "Mở menu",
  account: { status: "anonymous" },
  branches: [],
};

const render = (props: Partial<ShellNavData> = {}) => renderSite(<_ShellNav props={{ ...base, ...props }} on={on} />);

describe("customer header", () => {
  it("starts with the skip link to #main", () => {
    const markup = render();
    expect(markup.indexOf('<a href="#main" class="site-skip">Bỏ qua đến nội dung</a>')).toBe(0);
  });

  it("shows the three nav words with the current page marked, and no Trang chủ word", () => {
    const markup = render();
    expect(markup).toContain('<a aria-current="page" class="site-navword" href="/vi/services">');
    expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toContain("Mẫu nail");
    expect(markup).not.toContain(">Trang chủ<");
    expect(markup).toContain('aria-label="YABAI — Trang chủ"');
  });

  it("is opaque: no blur or transparency classes", () => {
    // Built from parts so the plan's banned-class guard (a git grep) does not match this test.
    const banned = new RegExp([["backdrop", "blur"].join("-"), "bg-background/", ["upper", "case"].join("")].join("|"));
    expect(render()).not.toMatch(banned);
  });

  it("offers the booking button and a menu button controlling the dialog", () => {
    const markup = render({ isBookingCurrent: true });
    expect(markup).toContain('aria-current="page" class="site-btn site-btn--primary site-header-book" href="/vi/booking/services">Đặt lịch</a>');
    expect(markup).toContain('aria-expanded="false" aria-controls="site-menu" aria-haspopup="dialog"');
  });

  it("shows nothing for the account while the session restores", () => {
    const markup = render({ account: { status: "restoring" } });
    expect(markup).not.toContain("Đăng nhập");
    expect(markup).not.toContain("Đăng xuất");
  });

  it("shows Đăng nhập when anonymous and the name with sign-out when signed in", () => {
    expect(render()).toContain("Đăng nhập");
    const signedIn = render({
      account: { status: "authenticated", label: "Lan", phone: "0901", isSigningOut: true },
    });
    expect(signedIn).toContain('<span title="0901" class="site-account-name truncate">Lan</span>');
    expect(signedIn).toMatch(/disabled="" aria-label="Đăng xuất"/);
    expect(signedIn).not.toContain("Đăng nhập");
  });

  it("renders no dialog while the menu is closed", () => {
    expect(render()).not.toContain('role="dialog"');
  });

  it("renders the open menu as a modal sheet with rows, theme toggle and branch facts", () => {
    const markup = render({
      isMenuOpen: true,
      branches: [
        {
          id: "b1",
          name: "博多店",
          address: "福岡県福岡市博多区博多駅南1-10-18-4F",
          timezone: "Asia/Tokyo",
          phone: "050-6872-5942",
          accessNote: null,
          imageUrl: null,
        },
      ],
    });
    expect(markup).toContain('id="site-menu" role="dialog" aria-modal="true" aria-label="Menu"');
    expect(markup).toContain('aria-label="Đóng menu"');
    expect(markup.match(/site-menu-row site-navword/g)).toHaveLength(3);
    expect(markup).toContain("Chuyển sang giao diện tối");
    expect(markup).toContain('<p lang="ja" class="t-body site-facts-name font-medium">博多店</p>');
    expect(markup).toContain('href="tel:05068725942"');
  });

  it("leaves the menu foot out while branches are loading or failed", () => {
    expect(render({ isMenuOpen: true })).not.toContain("site-menu-foot");
  });
});

describe("customer header in Japanese", () => {
  const VI_DIACRITICS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  // The switcher's "Tiếng Việt" is the one Vietnamese word a ja page shows, tagged lang="vi".
  const withoutViLabels = (markup: string) => markup.replace(/<span lang="vi"[^>]*>[^<]*<\/span>/g, "");
  // The props the connected tier resolves, from the same catalogue keys.
  const t = createSiteTranslator("ja", "site.shell");
  const ja: ShellNavData = {
    ...base,
    copy: {
      skipLink: t("skipLink"),
      navLabel: t("nav.label"),
      homeLabel: t("brandHome", { brand: "YABAI" }),
      signIn: t("account.signIn"),
      signOut: t("account.signOut"),
      menuDialogLabel: t("menu.dialogLabel"),
      menuClose: t("menu.close"),
      menuNavLabel: t("menu.navLabel"),
    },
    routes: [
      { id: "services", href: "/services", label: t("nav.services"), isCurrent: true },
      { id: "designs", href: "/designs", label: t("nav.designs"), isCurrent: false },
      { id: "branches", href: "/branches", label: t("nav.branches"), isCurrent: false },
    ],
    bookingLabel: t("booking"),
    themeLabel: t("theme.toDark"),
    menuLabel: t("menu.open"),
  };
  const renderJa = (props: Partial<ShellNavData> = {}) =>
    renderSite(<_ShellNav props={{ ...ja, ...props }} on={on} />, { locale: "ja" });

  it("speaks Japanese, links under /ja and holds no Vietnamese", () => {
    const markup = renderJa();
    expect(markup.indexOf('<a href="#main" class="site-skip">本文へスキップ</a>')).toBe(0);
    expect(markup).toContain('aria-label="メインナビゲーション"');
    expect(markup).toContain('<a aria-current="page" class="site-navword" href="/ja/services"><span class="site-navword-text">メニュー</span></a>');
    expect(markup).toContain(">ネイルデザイン<");
    expect(markup).toContain(">店舗<");
    expect(markup).toContain('aria-label="YABAI トップページ"');
    expect(markup).toContain('href="/ja/booking/services">予約する</a>');
    expect(markup).toContain('aria-label="ナビゲーションを開く"');
    expect(markup).toContain(">ログイン<");
    expect(withoutViLabels(markup)).not.toMatch(VI_DIACRITICS);
    expect(markup).not.toMatch(/href="\/(?!ja|vi|#)/);
  });

  it("puts the header switcher first in the actions, before the theme toggle, named in Vietnamese", () => {
    const markup = renderJa();
    expect(markup).toContain(
      '<div class="site-header-actions"><a hrefLang="vi" class="site-navword site-lang site-lang--header" href="/vi">' +
        '<span class="sr-only">言語： </span><span lang="vi" class="site-navword-text">Tiếng Việt</span></a><button type="button" aria-label="ダークモードに切り替える"',
    );
    expect(markup.match(/hrefLang=/g)).toHaveLength(1);
  });

  it("adds a phone-menu switcher row after the account row and before the theme row", () => {
    const markup = renderJa({ isMenuOpen: true, menuLabel: t("menu.close") });
    const menu = markup.slice(markup.indexOf('id="site-menu"'));
    const account = menu.indexOf(">ログイン");
    const lang = menu.indexOf('class="site-menu-row site-menu-action site-lang"');
    const theme = menu.indexOf("ダークモードに切り替える");
    expect(account).toBeGreaterThan(-1);
    expect(lang).toBeGreaterThan(account);
    expect(theme).toBeGreaterThan(lang);
    expect(menu).toContain('hrefLang="vi" class="site-menu-row site-menu-action site-lang" href="/vi">');
  });

  it("labels the open phone menu as navigation, not as the service menu", () => {
    const markup = renderJa({ isMenuOpen: true, menuLabel: t("menu.close") });
    expect(markup).toContain('role="dialog" aria-modal="true" aria-label="ナビゲーション"');
    expect(markup).toContain('aria-label="ナビゲーションを閉じる"');
    expect(markup).toContain('aria-label="モバイル用ナビゲーション"');
    expect(markup).toContain("ダークモードに切り替える");
    expect(markup).not.toContain("メニューを開く");
    expect(withoutViLabels(markup)).not.toMatch(VI_DIACRITICS);
  });

  it("shows ログアウト when signed in", () => {
    const markup = renderJa({ account: { status: "authenticated", label: "Lan", phone: "0901", isSigningOut: false } });
    expect(markup).toContain('aria-label="ログアウト" title="ログアウト"');
  });

  it("has a Japanese phone action bar", () => {
    expect(renderSite(<_ActionBar label={t("actionBar.label")} bookingLabel={t("booking")} />, { locale: "ja" })).toBe(
      '<nav aria-label="クイック予約" class="site-actionbar"><a class="site-btn site-btn--primary site-btn--block" href="/ja/booking/services">予約する</a></nav>',
    );
  });
});

describe("phone action bar", () => {
  it("keeps only the selected branch in both booking links", () => {
    route.search = "branchId=branch-b&serviceId=old";
    try {
      const href = 'href="/vi/booking/services?branchId=branch-b"';
      expect(render()).toContain(href);
      expect(renderSite(<_ActionBar label="Quick" bookingLabel="Book" />)).toContain(href);
    } finally {
      route.search = "";
    }
  });

  it("is one full-width Đặt lịch, with no language switcher", () => {
    expect(renderSite(<_ActionBar label="Đặt lịch nhanh" bookingLabel="Đặt lịch" />)).toBe(
      '<nav aria-label="Đặt lịch nhanh" class="site-actionbar"><a class="site-btn site-btn--primary site-btn--block" href="/vi/booking/services">Đặt lịch</a></nav>',
    );
  });

  it("is hidden on the booking flow only", () => {
    expect(isBookingPath("/booking")).toBe(true);
    expect(isBookingPath("/booking/services")).toBe(true);
    expect(isBookingPath("/bookings-guide")).toBe(false);
    expect(isBookingPath("/services")).toBe(false);
  });
});
