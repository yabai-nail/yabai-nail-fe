"use client";

import { usePathname } from "@/i18n/site/navigation";
import { ButtonLink } from "@/components/site";

const BOOKING_HREF = "/booking/services";

/** The booking flow has its own confirm button; two filled buttons would compete. */
export const isBookingPath = (pathname: string) => pathname === "/booking" || pathname.startsWith("/booking/");

/** Pure bar: one full-width "Đặt lịch" fixed at the bottom, under 640 px only (design.md section 7.1). */
export const _ActionBar = () => (
  <nav aria-label="Đặt lịch nhanh" className="site-actionbar">
    <ButtonLink href={BOOKING_HREF} block>
      Đặt lịch
    </ButtonLink>
  </nav>
);

/**
 * The phone action bar. Hidden on /booking/*. While it is in the page,
 * `.site-shell:has(.site-actionbar)` sets --site-bar, which the section and
 * footer bottom paddings add, so the bar never covers content.
 */
export const ActionBar = () => {
  const pathname = usePathname();
  return isBookingPath(pathname) ? null : <_ActionBar />;
};

export const meta = { world: "connected", domain: "shell" } as const;
