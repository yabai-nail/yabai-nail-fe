"use client";

import { ArrowRightStartOnRectangleIcon, MoonIcon, SunIcon, UserIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Link } from "@/i18n/site/navigation";
import { useEffect, useRef, type RefObject } from "react";
import { BrandMark } from "@/components/brand/BrandMark";
import { BranchFacts, LanguageSwitcher } from "@/components/site";
import type { SiteBranch } from "@/components/site/data";
import type { ShellNavAccount, ShellNavActions, ShellNavCopy, ShellNavRoute } from "./component";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Menus are for widths without the full header (below 1024 px). */
const DESKTOP = "(min-width: 1024px)";

export type MobileMenuProps = {
  readonly open: boolean;
  readonly copy: ShellNavCopy;
  readonly routes: ReadonlyArray<ShellNavRoute>;
  readonly account: ShellNavAccount;
  readonly isDark: boolean;
  readonly themeLabel: string;
  readonly branches: ReadonlyArray<SiteBranch>;
  readonly returnFocusRef?: RefObject<HTMLButtonElement | null>;
  readonly on: ShellNavActions;
};

/**
 * The phone menu: a full-screen modal sheet (design.md section 7.1).
 * Focus moves to the first link and is trapped while open; Esc, any link and
 * the close button close it; body scroll is locked; focus returns to the menu
 * button. It also closes when the window grows to the desktop header.
 */
export function MobileMenu({
  open,
  copy,
  routes,
  account,
  isDark,
  themeLabel,
  branches,
  returnFocusRef,
  on,
}: MobileMenuProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const { closeMenu } = on;

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    const focusables = () =>
      sheet ? Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null) : [];

    const firstLink = sheet?.querySelector<HTMLElement>("nav a[href]") ?? focusables()[0];
    firstLink?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !sheet?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !sheet?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    const desktop = window.matchMedia(DESKTOP);
    const onWiden = () => {
      if (desktop.matches) closeMenu();
    };
    desktop.addEventListener("change", onWiden);

    const returnTo = returnFocusRef?.current;
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onWiden);
      document.body.style.overflow = overflow;
      // The button is hidden on desktop; only hand focus back where it can land.
      if (returnTo && returnTo.offsetParent !== null) returnTo.focus();
    };
  }, [open, closeMenu, returnFocusRef]);

  if (!open) return null;

  return (
    <div
      ref={sheetRef}
      id="site-menu"
      role="dialog"
      aria-modal="true"
      aria-label={copy.menuDialogLabel}
      className="site-menu"
    >
      <div className="site-menu-top">
        <div className="site-wrap site-menu-top-row">
          <Link href="/" onNavigate={closeMenu} className="site-header-logo" aria-label={copy.homeLabel}>
            <BrandMark className="h-9 sm:h-10" />
          </Link>
          <button
            type="button"
            onClick={closeMenu}
            aria-label={copy.menuClose}
            className="site-iconbtn site-iconbtn--outline"
          >
            <XMarkIcon aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>

      <div className="site-wrap site-menu-body">
        <nav aria-label={copy.menuNavLabel}>
          <ul className="site-menu-list">
            {routes.map((route) => (
              <li key={route.id}>
                <Link
                  href={route.href}
                  aria-current={route.isCurrent ? "page" : undefined}
                  onNavigate={closeMenu}
                  className="site-menu-row site-navword"
                >
                  <span className="site-navword-text">{route.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <ul className="site-menu-list">
          {account.status === "anonymous" ? (
            <li>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  on.openLogin();
                }}
                className="site-menu-row site-menu-action"
              >
                <UserIcon aria-hidden="true" className="size-5" />
                {copy.signIn}
              </button>
            </li>
          ) : null}

          {account.status === "authenticated" ? (
            <li className="site-menu-row site-menu-account">
              <span className="site-menu-account-name">
                <UserIcon aria-hidden="true" className="size-5 shrink-0" />
                <span className="truncate">{account.label}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  on.signOut();
                }}
                disabled={account.isSigningOut}
                className="site-menu-action"
              >
                <ArrowRightStartOnRectangleIcon aria-hidden="true" className="size-5" />
                {copy.signOut}
              </button>
            </li>
          ) : null}

          <li>
            <LanguageSwitcher variant="menu" onNavigate={closeMenu} />
          </li>

          <li>
            <button type="button" onClick={on.toggleTheme} className="site-menu-row site-menu-action">
              {isDark ? (
                <SunIcon aria-hidden="true" className="size-5" />
              ) : (
                <MoonIcon aria-hidden="true" className="size-5" />
              )}
              {themeLabel}
            </button>
          </li>
        </ul>

        {branches.length ? (
          <div className="site-menu-foot">
            {branches.map((branch) => (
              <BranchFacts key={branch.id} branch={branch} variant="compact" />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
