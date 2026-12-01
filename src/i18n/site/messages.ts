import jaBooking from "../../../messages/site/ja/booking.json";
import jaBranches from "../../../messages/site/ja/branches.json";
import jaCommon from "../../../messages/site/ja/common.json";
import jaDesigns from "../../../messages/site/ja/designs.json";
import jaHome from "../../../messages/site/ja/home.json";
import jaLegal from "../../../messages/site/ja/legal.json";
import jaServices from "../../../messages/site/ja/services.json";
import jaShell from "../../../messages/site/ja/shell.json";
import viBooking from "../../../messages/site/vi/booking.json";
import viBranches from "../../../messages/site/vi/branches.json";
import viCommon from "../../../messages/site/vi/common.json";
import viDesigns from "../../../messages/site/vi/designs.json";
import viHome from "../../../messages/site/vi/home.json";
import viLegal from "../../../messages/site/vi/legal.json";
import viServices from "../../../messages/site/vi/services.json";
import viShell from "../../../messages/site/vi/shell.json";
import type { SiteLocale } from "./routing";

/** The eight site namespaces, one catalogue file per owner (plan section 3.1). */
export const SITE_NAMESPACES = ["common", "shell", "home", "services", "designs", "branches", "booking", "legal"] as const;
export type SiteNamespace = (typeof SITE_NAMESPACES)[number];

type Catalogue = Record<string, unknown>;
export type SiteMessages = { site: Record<SiteNamespace, Catalogue> };

/**
 * An explicit map, never a computed path: a missing file then fails the
 * build, not a request. Each file holds its namespace's body.
 */
const CATALOGUES: Record<SiteLocale, Record<SiteNamespace, Catalogue>> = {
  ja: {
    common: jaCommon,
    shell: jaShell,
    home: jaHome,
    services: jaServices,
    designs: jaDesigns,
    branches: jaBranches,
    booking: jaBooking,
    legal: jaLegal,
  },
  vi: {
    common: viCommon,
    shell: viShell,
    home: viHome,
    services: viServices,
    designs: viDesigns,
    branches: viBranches,
    booking: viBooking,
    legal: viLegal,
  },
};

/**
 * The site catalogue for one locale as `{ site: { common, shell, … } }`.
 * Only the customer site loads it; the admin catalogues never reach the site,
 * nor these the admin.
 */
export function getSiteMessages(locale: SiteLocale): SiteMessages {
  return { site: CATALOGUES[locale] };
}
