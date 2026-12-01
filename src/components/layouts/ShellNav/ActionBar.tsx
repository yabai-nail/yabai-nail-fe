"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/site/navigation";
import { ButtonLink } from "@/components/site";

const BOOKING_HREF = "/booking/services";

/** The booking flow has its own confirm button; two filled buttons would compete. */
export const isBookingPath = (pathname: string) => pathname === "/booking" || pathname.startsWith("/booking/");

/** Pure bar: one full-width "Đặt lịch" fixed at the bottom, under 640 px only (design.md section 7.1). */
export const _ActionBar = ({ label, bookingLabel }: { readonly label: string; readonly bookingLabel: string }) => (
  <nav aria-label={label} className="site-actionbar">
    <ButtonLink href={BOOKING_HREF} block>
      {bookingLabel}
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
  const t = useTranslations("site.shell");
  return isBookingPath(pathname) ? null : <_ActionBar label={t("actionBar.label")} bookingLabel={t("booking")} />;
};

export const meta = { world: "connected", domain: "shell" } as const;
