import createMiddleware from "next-intl/middleware";
import { siteRouting } from "@/i18n/site/routing";

/**
 * Customer site locale negotiation (site-i18n plan section 2.2). An
 * unprefixed path is redirected (307) to /<locale>/…, keeping the query:
 * the SITE_LOCALE cookie first, then Accept-Language, then ja.
 */
export default createMiddleware(siteRouting);

export const config = {
  // /admin and everything under it never pass through the site proxy (a path
  // such as /adminx does), nor do Next internals and files with an extension
  // (favicon.ico, icon.png, apple-icon.png, sitemap.xml, images).
  matcher: ["/((?!admin(?:/|$)|_next|_vercel|.*\\..*).*)"],
};
