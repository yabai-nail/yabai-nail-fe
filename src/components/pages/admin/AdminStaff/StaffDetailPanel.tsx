import { useTranslations } from "next-intl";
import { PhoneIcon } from "@heroicons/react/24/outline";
import { formatMoney } from "@/lib/admin-format";
import { staffSalonShare } from "@/lib/admin-staff-performance";
import type { StaffMember } from "./data";

const MISSING = "—";

function formatOptionalMoney(value: number | null): string {
  return typeof value === "number" ? formatMoney(value) : MISSING;
}

/** The overview tab, on the same surface as the rest of the drawer. */
export function StaffDetailPanel({ member, period }: Readonly<{ member: StaffMember; period: string }>) {
  const t = useTranslations("admin.staff");
  const salonShare = staffSalonShare(member);

  return (
    <section aria-label={t("drawer.tabs.overview")} className="space-y-4">
      <dl className="space-y-2 text-sm">
        <div className="flex gap-2">
          <PhoneIcon className="size-4 text-admin-muted" />
          <dt className="sr-only">{t("detail.phone")}</dt>
          <dd>{member.phone || MISSING}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt>{t("detail.commissionRate")}</dt>
          <dd className="font-bold">
            {typeof member.commissionRate === "number" ? `${member.commissionRate}%` : MISSING}
          </dd>
        </div>
      </dl>
      <div className="border-t border-admin-border pt-4">
        <h3 className="font-bold">{t("detail.periodRevenue", { period })}</h3>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-admin-muted">{t("detail.totalRevenue")}</dt><dd className="font-semibold">{formatOptionalMoney(member.revenue)}</dd></div>
          <div className="flex justify-between"><dt className="text-admin-muted">{t("compensation.commission")}</dt><dd className="font-semibold text-admin-accent">{formatOptionalMoney(member.commissionAmount)}</dd></div>
          <div className="flex justify-between"><dt className="text-admin-muted">{t("metrics.salonShare")}</dt><dd className="font-semibold">{formatOptionalMoney(salonShare)}</dd></div>
          <div className="flex justify-between"><dt className="text-admin-muted">{t("detail.completedOrders")}</dt><dd className="font-semibold">{member.orders ?? MISSING}</dd></div>
        </dl>
        <div className="mt-4 flex items-center justify-between rounded-lg bg-admin-soft p-3">
          <span className="font-semibold text-admin-accent">{t("detail.payout")}</span>
          <strong className="text-xl text-admin-accent">{formatOptionalMoney(member.commissionAmount)}</strong>
        </div>
      </div>
    </section>
  );
}
