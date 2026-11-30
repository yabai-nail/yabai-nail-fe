"use client";

import { createNavigation } from "next-intl/navigation";
import { siteRouting } from "./routing";

/**
 * Locale-aware navigation for the customer site (site-i18n plan section 2.2).
 *
 * - `Link` prefixes every internal href with the current locale (`/services`
 *   becomes `/ja/services`); `tel:`, `mailto:`, `https:` and `#hash` hrefs
 *   pass through unchanged.
 * - `usePathname` returns the path without the locale prefix.
 *
 * This module is a client module on purpose. next-intl's react-server build
 * reads the locale from its request config, which needs the next-intl plugin;
 * the site does not install it (nothing may reach admin). As a client module,
 * `Link` always reads the locale from the NextIntlClientProvider that the
 * site root layout mounts, also when a Server Component renders it.
 */
export const { Link, usePathname, useRouter, getPathname } = createNavigation(siteRouting);
