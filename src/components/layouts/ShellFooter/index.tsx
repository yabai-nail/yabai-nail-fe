"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/site/navigation";
import { isBookingPath } from "@/components/layouts/ShellNav/ActionBar";
import { SITE_RICH_TAGS } from "@/components/site";
import { useSiteBranches } from "@/components/site/data";
import { _ShellFooter, type ShellFooterBranches, type ShellFooterLink } from "./component";

const BOOKING_HREF = "/booking/services";

/** Resolve the route and the branch directory for the global footer. */
export const ShellFooter = () => {
  const pathname = usePathname();
  const common = useTranslations("site.common");
  const t = useTranslations("site.shell");
  const { branches, isLoading, error } = useSiteBranches();

  const pages: ReadonlyArray<ShellFooterLink> = [
    { id: "services", href: "/services", label: t("nav.services") },
    { id: "designs", href: "/designs", label: t("nav.designs") },
    { id: "branches", href: "/branches", label: t("nav.branches") },
    { id: "booking", href: BOOKING_HREF, label: t("booking") },
  ];

  const info: ReadonlyArray<ShellFooterLink> = [
    { id: "privacy", href: "/privacy", label: t("footer.privacy") },
    { id: "account-deletion", href: "/account-deletion", label: t("footer.accountDeletion") },
  ];

  const directory: ShellFooterBranches = isLoading
    ? { status: "loading" }
    : error || branches.length === 0
      ? { status: "hidden" }
      : { status: "ready", branches };

  return (
    <_ShellFooter
      props={{
        brand: "YABAI",
        homeLabel: t("brandHome", { brand: "YABAI" }),
        showClose: !isBookingPath(pathname),
        closeTitle: t.rich("footer.closeTitle", SITE_RICH_TAGS),
        closeLine: t("footer.closeLine"),
        bookingHref: BOOKING_HREF,
        bookingLabel: t("booking"),
        description: t("footer.description", { city: common("city") }),
        pagesLabel: t("footer.pagesLabel"),
        pages,
        branchesLabel: t("footer.branchesLabel"),
        branches: directory,
        infoLabel: t("footer.infoLabel"),
        info,
        // A string, not a number: ICU would group 2026 as "2.026" in vi.
        copyright: t("footer.copyright", { year: String(new Date().getFullYear()) }),
      }}
    />
  );
};

export const meta = { world: "connected", domain: "shell" } as const;
