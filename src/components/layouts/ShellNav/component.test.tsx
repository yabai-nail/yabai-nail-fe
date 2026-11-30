import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { _ActionBar, isBookingPath } from "./ActionBar";
import { _ShellNav, type ShellNavData } from "./component";

const on = {
  toggleTheme: vi.fn(),
  toggleMenu: vi.fn(),
  closeMenu: vi.fn(),
  openLogin: vi.fn(),
  signOut: vi.fn(),
};

const base: ShellNavData = {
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

const render = (props: Partial<ShellNavData> = {}) => renderToStaticMarkup(<_ShellNav props={{ ...base, ...props }} on={on} />);

describe("customer header", () => {
  it("starts with the skip link to #main", () => {
    const markup = render();
    expect(markup.indexOf('<a href="#main" class="site-skip">Bỏ qua đến nội dung</a>')).toBe(0);
  });

  it("shows the three nav words with the current page marked, and no Trang chủ word", () => {
    const markup = render();
    expect(markup).toContain('<a aria-current="page" class="site-navword" href="/services">');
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
    expect(markup).toContain('aria-current="page" class="site-btn site-btn--primary site-header-book" href="/booking/services">Đặt lịch</a>');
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

describe("phone action bar", () => {
  it("is one full-width Đặt lịch", () => {
    expect(renderToStaticMarkup(<_ActionBar />)).toBe(
      '<nav aria-label="Đặt lịch nhanh" class="site-actionbar"><a class="site-btn site-btn--primary site-btn--block" href="/booking/services">Đặt lịch</a></nav>',
    );
  });

  it("is hidden on the booking flow only", () => {
    expect(isBookingPath("/booking")).toBe(true);
    expect(isBookingPath("/booking/services")).toBe(true);
    expect(isBookingPath("/bookings-guide")).toBe(false);
    expect(isBookingPath("/services")).toBe(false);
  });
});
