"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "@/i18n/site/navigation";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { CustomerLoginDialog } from "@/components/overlays/auth/CustomerLoginDialog";
import { useSiteBranches } from "@/components/site/data";
import { useCustomerAuth } from "@/service";
import {
  _ShellNav,
  type ShellNavAccount,
  type ShellNavRoute,
} from "./component";

export { ActionBar } from "./ActionBar";

// The logo goes home; "Trang chủ" is no longer a nav word (design.md section 7.1).
// Labels come from site.shell.nav.*, one literal key per id.
const ROUTES = [
  { id: "services", href: "/services" },
  { id: "designs", href: "/designs" },
  { id: "branches", href: "/branches" },
] as const;

const BOOKING_HREF = "/booking/services";
const BRAND = "YABAI";

const subscribeToHydration = () => () => undefined;
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

/** Keep a parent navigation item active while visiting one of its nested routes. */
const isCurrentPath = (pathname: string, href: string) =>
  href === "/"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

/** Resolve browser-owned navigation and theme state for the pure shell. */
export const ShellNav = () => {
  const pathname = usePathname();
  const t = useTranslations("site.shell");
  const { resolvedTheme, setTheme } = useTheme();
  const { customer, status, logout } = useCustomerAuth();
  const { branches } = useSiteBranches();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const isThemeReady = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot,
  );

  const isDark = isThemeReady && resolvedTheme === "dark";
  const labels: Record<(typeof ROUTES)[number]["id"], string> = {
    services: t("nav.services"),
    designs: t("nav.designs"),
    branches: t("nav.branches"),
  };
  const routes: ReadonlyArray<ShellNavRoute> = ROUTES.map((route) => ({
    ...route,
    label: labels[route.id],
    isCurrent: isCurrentPath(pathname, route.href),
  }));

  const toggleTheme = useCallback(() => {
    setTheme(isDark ? "light" : "dark");
  }, [isDark, setTheme]);

  const toggleMenu = useCallback(() => {
    setIsMenuOpen((current) => !current);
  }, []);

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
  }, []);

  const openLogin = useCallback(() => {
    setIsLoginOpen(true);
  }, []);

  const signOut = useCallback(() => {
    setIsSigningOut(true);
    // `logout` revokes server-side then clears the local store; it resolves
    // even when the revoke fails, so the flag always comes back down.
    void logout().finally(() => setIsSigningOut(false));
  }, [logout]);

  // The nav renders on the server too, where `status` is always `restoring`;
  // keeping that its own case means no sign-in button is painted before the
  // stored refresh token has had its chance.
  const account: ShellNavAccount =
    status === "authenticated"
      ? {
          status: "authenticated",
          label: customer?.displayName?.trim() || customer?.phone || t("account.fallbackName"),
          phone: customer?.phone ?? "",
          isSigningOut,
        }
      : { status: status === "anonymous" ? "anonymous" : "restoring" };

  return (
    <>
      <_ShellNav
        props={{
          copy: {
            skipLink: t("skipLink"),
            navLabel: t("nav.label"),
            homeLabel: t("brandHome", { brand: BRAND }),
            signIn: t("account.signIn"),
            signOut: t("account.signOut"),
            menuDialogLabel: t("menu.dialogLabel"),
            menuClose: t("menu.close"),
            menuNavLabel: t("menu.navLabel"),
          },
          brand: BRAND,
          routes,
          bookingHref: BOOKING_HREF,
          bookingLabel: t("booking"),
          isBookingCurrent: isCurrentPath(pathname, "/booking"),
          isDark,
          isThemeReady,
          themeLabel: isDark ? t("theme.toLight") : t("theme.toDark"),
          isMenuOpen,
          menuLabel: isMenuOpen ? t("menu.close") : t("menu.open"),
          account,
          branches,
        }}
        on={{ toggleTheme, toggleMenu, closeMenu, openLogin, signOut }}
        menuButtonRef={menuButtonRef}
      />
      <CustomerLoginDialog isOpen={isLoginOpen} onOpenChange={setIsLoginOpen} />
    </>
  );
};

/** Source-level tier marker for the connected shell layout. */
export const meta = { world: "connected", domain: "shell" } as const;
