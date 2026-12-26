import {
  ArrowRightStartOnRectangleIcon,
  Bars3Icon,
  MoonIcon,
  SunIcon,
} from "@heroicons/react/24/outline";
import { Link } from "@/i18n/site/navigation";
import type { RefObject } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { LanguageSwitcher } from "@/components/site";
import type { SiteBranch } from "@/components/site/data";
import { BookingLink } from "./BookingLink";
import { MobileMenu } from "./MobileMenu";

/** One destination shown in the primary navigation. */
export type ShellNavRoute = {
  readonly id: string;
  readonly href: string;
  readonly label: string;
  readonly isCurrent: boolean;
};

/**
 * Customer session state as the nav needs it. `restoring` is its own case so
 * the bar shows nothing rather than flashing "Đăng nhập" at somebody whose
 * stored refresh token is still in flight.
 */
export type ShellNavAccount =
  | { readonly status: "restoring" }
  | { readonly status: "anonymous" }
  | {
      readonly status: "authenticated";
      /** Display name when the backend gave one, else the phone. */
      readonly label: string;
      readonly phone: string;
      readonly isSigningOut: boolean;
    };

/** Fixed shell words, resolved from site.shell by the connected tier. */
export type ShellNavCopy = {
  readonly skipLink: string;
  readonly navLabel: string;
  /** The logo link's name, e.g. "YABAI — Trang chủ". */
  readonly homeLabel: string;
  readonly signIn: string;
  readonly signOut: string;
  readonly menuDialogLabel: string;
  readonly menuClose: string;
  readonly menuNavLabel: string;
};

/** Resolved copy and state drawn by the navigation shell. */
export type ShellNavData = {
  readonly copy: ShellNavCopy;
  readonly brand: string;
  readonly routes: ReadonlyArray<ShellNavRoute>;
  readonly bookingHref: string;
  readonly bookingLabel: string;
  readonly isBookingCurrent: boolean;
  readonly isDark: boolean;
  readonly isThemeReady: boolean;
  readonly themeLabel: string;
  readonly isMenuOpen: boolean;
  readonly menuLabel: string;
  readonly account: ShellNavAccount;
  /** Branches for the phone menu's foot. Empty while loading and on error: the foot is then left out. */
  readonly branches: ReadonlyArray<SiteBranch>;
};

/** Events reported by interactive navigation controls. */
export type ShellNavActions = {
  readonly toggleTheme: () => void;
  readonly toggleMenu: () => void;
  readonly closeMenu: () => void;
  readonly openLogin: () => void;
  readonly signOut: () => void;
};

export type ShellNavProps = {
  readonly props: ShellNavData;
  readonly on: ShellNavActions;
  /** The menu button, so the phone menu can hand focus back to it on close. */
  readonly menuButtonRef?: RefObject<HTMLButtonElement | null>;
};

/** The theme icon: the sun offers light while dark, the moon offers dark. */
export const ThemeIcon = ({ isDark }: { readonly isDark: boolean }) =>
  isDark ? <SunIcon aria-hidden="true" className="size-5" /> : <MoonIcon aria-hidden="true" className="size-5" />;

/**
 * Draw the customer header (design.md section 7.1, `nav-split`): the words on
 * the left, the logo in the middle, the actions on the right from 1024 px;
 * logo, "Đặt lịch" and the menu button from 640 px; logo and the menu button
 * below. Opaque, sticky, one hairline under it. The skip link comes first.
 */
export const _ShellNav = ({ props, on, menuButtonRef }: ShellNavProps) => {
  const { copy } = props;
  return (
    <>
      <a href="#main" className="site-skip">
        {copy.skipLink}
      </a>
      <header className="site-header">
        <div className="site-wrap site-header-row">
          <nav aria-label={copy.navLabel} className="site-header-nav">
            {props.routes.map((route) => (
              <Link
                key={route.id}
                href={route.href}
                aria-current={route.isCurrent ? "page" : undefined}
                className="site-navword"
              >
                <span className="site-navword-text">{route.label}</span>
              </Link>
            ))}
          </nav>

          <Link href="/" className="site-header-logo" aria-label={copy.homeLabel}>
            <BrandMark className="h-9 sm:h-10" />
          </Link>

          <div className="site-header-actions">
            {/* From 640 px (site-lang--header): before the theme toggle on desktop, beside the booking button below it. */}
            <LanguageSwitcher variant="header" />

            <button
              type="button"
              onClick={on.toggleTheme}
              aria-label={props.themeLabel}
              title={props.themeLabel}
              className="site-iconbtn site-desk"
            >
              <ThemeIcon isDark={props.isThemeReady && props.isDark} />
            </button>

            {props.account.status === "anonymous" ? (
              <button type="button" onClick={on.openLogin} className="site-navword site-desk">
                <span className="site-navword-text">{copy.signIn}</span>
              </button>
            ) : null}

            {props.account.status === "authenticated" ? (
              <span className="site-account site-desk">
                <span title={props.account.phone} className="site-account-name truncate">
                  {props.account.label}
                </span>
                <button
                  type="button"
                  onClick={on.signOut}
                  disabled={props.account.isSigningOut}
                  aria-label={copy.signOut}
                  title={copy.signOut}
                  className="site-iconbtn"
                >
                  <ArrowRightStartOnRectangleIcon aria-hidden="true" className="size-5" />
                </button>
              </span>
            ) : null}

            <BookingLink
              href={props.bookingHref}
              ariaCurrent={props.isBookingCurrent ? "page" : undefined}
              className="site-header-book"
            >
              {props.bookingLabel}
            </BookingLink>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={on.toggleMenu}
              aria-label={props.menuLabel}
              aria-expanded={props.isMenuOpen}
              aria-controls="site-menu"
              aria-haspopup="dialog"
              className="site-iconbtn site-iconbtn--outline site-header-menu"
            >
              <Bars3Icon aria-hidden="true" className="size-6" />
            </button>
          </div>
        </div>
      </header>

      <MobileMenu
        open={props.isMenuOpen}
        copy={copy}
        routes={props.routes}
        account={props.account}
        isDark={props.isThemeReady && props.isDark}
        themeLabel={props.themeLabel}
        branches={props.branches}
        returnFocusRef={menuButtonRef}
        on={on}
      />
    </>
  );
};

/** Source-level tier marker for the pure shell layout. */
export const meta = { world: "pure", domain: "shell" } as const;
