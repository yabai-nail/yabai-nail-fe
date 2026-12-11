"use client";

import { useTranslations } from "next-intl";
import { Avatar, Button, Card, Chip } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { todayAtSalon } from "@/lib/salon-date";
import { useAdminBranch, useAdminStaffPerformance, useAdminStaffShifts } from "@/service";
import { buildStaffCards, currentMonthPeriod, workingStaffIds } from "./adapters";

/** The API's largest page; its default of 20 cut the panel off without saying so (CLIENT-43). */
const STAFF_PANEL_LIMIT = 100;

export function StaffPanel() {
  const t = useTranslations("admin.dashboard");
  const router = useRouter();
  const { branchId } = useAdminBranch();
  const period = useMemo(() => currentMonthPeriod(new Date()), []);
  const { data, error, isLoading } = useAdminStaffPerformance(branchId, { period, limit: STAFF_PANEL_LIMIT });
  // The chip reads today's roster in the branch's own zone, not the profile's active flag.
  const today = todayAtSalon(data?.branchTimeZone);
  const shifts = useAdminStaffShifts(branchId, { from: today, to: today });
  const workingToday = useMemo(() => (shifts.data ? workingStaffIds(shifts.data.items, today) : null), [shifts.data, today]);

  const members = useMemo(() => buildStaffCards(data?.rows, t, workingToday), [data, t, workingToday]);

  return (
    <Card className="flex h-full flex-col gap-0 rounded-xl border-admin-border bg-admin-surface p-0 shadow-none xl:col-span-12">
      <Card.Header className="flex flex-row items-center justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <h2 className="text-sm font-bold text-admin-ink">
          {t("staff.heading", { period })}
        </h2>
        <Button size="sm" variant="ghost" className="rounded-lg text-xs text-admin-accent" onPress={() => router.push("/admin/staff")}>
          {t("staff.viewAll")}
        </Button>
      </Card.Header>
      <Card.Content className="px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
        {error ? (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-3 text-center text-xs text-danger">
            {t("staff.loadFailed")}
          </p>
        ) : !branchId || isLoading ? (
          <p className="py-3 text-center text-xs text-admin-muted">{t("staff.loading")}</p>
        ) : members.length === 0 ? (
          <p className="py-3 text-center text-xs text-admin-muted">{t("staff.empty", { period })}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {members.map((member) => {
              const isWorking = member.status === "working";

              return (
                <article key={member.id} className="rounded-xl border border-admin-border p-3">
                  <div className="flex items-center gap-3">
                    <Avatar size="sm" color={isWorking ? "accent" : "default"}>
                      <Avatar.Fallback>{member.initials}</Avatar.Fallback>
                    </Avatar>
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-semibold text-admin-ink">{member.name}</h3>
                      {member.status === "unknown" ? null : (
                        <Chip size="sm" variant="soft" color={isWorking ? "accent" : "default"} className="mt-1">
                          <Chip.Label>{t(`staff.${member.status}`)}</Chip.Label>
                        </Chip>
                      )}
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-admin-muted">{t("staff.revenue")}</dt>
                      <dd className="font-semibold text-admin-ink">{member.revenue}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-admin-muted">{t("staff.expectedPayout")}</dt>
                      <dd className="font-semibold text-admin-ink">{member.payout}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        )}
      </Card.Content>
    </Card>
  );
}
