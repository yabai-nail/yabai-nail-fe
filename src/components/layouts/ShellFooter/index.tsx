"use client";

import { usePathname } from "@/i18n/site/navigation";
import { isBookingPath } from "@/components/layouts/ShellNav/ActionBar";
import { SITE_CITY, useSiteBranches } from "@/components/site/data";
import { _ShellFooter, type ShellFooterBranches, type ShellFooterLink } from "./component";

const BOOKING_HREF = "/booking/services";

const PAGES: ReadonlyArray<ShellFooterLink> = [
  { id: "services", href: "/services", label: "Dịch vụ" },
  { id: "designs", href: "/designs", label: "Mẫu nail" },
  { id: "branches", href: "/branches", label: "Chi nhánh" },
  { id: "booking", href: BOOKING_HREF, label: "Đặt lịch" },
];

const INFO: ReadonlyArray<ShellFooterLink> = [
  { id: "privacy", href: "/privacy", label: "Chính sách quyền riêng tư" },
  { id: "account-deletion", href: "/account-deletion", label: "Yêu cầu xóa tài khoản" },
];

/** Resolve the route and the branch directory for the global footer. */
export const ShellFooter = () => {
  const pathname = usePathname();
  const { branches, isLoading, error } = useSiteBranches();

  const directory: ShellFooterBranches = isLoading
    ? { status: "loading" }
    : error || branches.length === 0
      ? { status: "hidden" }
      : { status: "ready", branches };

  return (
    <_ShellFooter
      props={{
        brand: "YABAI",
        showClose: !isBookingPath(pathname),
        closeTitle: "Đặt lịch làm nail tại YABAI",
        closeLine: "Chọn dịch vụ, chi nhánh và giờ hẹn. Không cần tạo tài khoản.",
        bookingHref: BOOKING_HREF,
        bookingLabel: "Đặt lịch",
        description: `Tiệm nail tại ${SITE_CITY}. Đặt lịch trực tuyến.`,
        pagesLabel: "Trang",
        pages: PAGES,
        branchesLabel: "Chi nhánh",
        branches: directory,
        infoLabel: "Thông tin",
        info: INFO,
        copyright: `© ${new Date().getFullYear()} YABAI Nail Studio`,
      }}
    />
  );
};

export const meta = { world: "connected", domain: "shell" } as const;
