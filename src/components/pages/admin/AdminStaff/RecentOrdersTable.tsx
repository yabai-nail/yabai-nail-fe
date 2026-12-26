"use client";

import type { Translator } from "@/i18n/config";
import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@heroui/react";
import { useMemo } from "react";
import { SALON_TIME_ZONE } from "@/lib/salon-date";
import { formatMoney } from "@/lib/admin-format";
import {
  useAdminAppointments,
  useAdminCustomers,
  useAdminServices,
  type AdminAppointment,
  type AdminCustomer,
  type AdminServiceItem,
} from "@/service";

const MISSING = "—";
const RECENT_LIMIT = 5;

// The appointment list is the only read model that carries a staff member's
// finished work. It has no commission field per appointment — that number only
// exists aggregated per period on the staff-performance read model — so this
// table does not show one. The branch endpoint also still ignores its query
// filters (BE-GAP-004), so `staffId` is applied client-side over the page the
// backend returns.
type OrderRow = {
  readonly id: string;
  readonly time: string;
  readonly customer: string;
  readonly service: string;
  readonly total: number;
  readonly status: string;
};

/** Reads the shared appointment-status branch, so this table names a state the same
 *  way the dashboard, the operations panel and the appointments screen do. */
function statusLabel(status: string, tStatus: Translator): string {
  const code = status.toUpperCase();
  return tStatus.has(code) ? tStatus(code) : status;
}

function statusColor(status: string): "success" | "warning" | "default" {
  const upper = status.toUpperCase();
  if (upper === "COMPLETED") return "success";
  if (upper === "CANCELLED" || upper === "NO_SHOW") return "default";
  return "warning";
}

function formatClock(iso: string, locale: string, timeZone: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return MISSING;
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
}

function resolveServiceLabel(
  t: Translator,
  serviceIds: ReadonlyArray<string>,
  byId: ReadonlyMap<string, AdminServiceItem>,
): string {
  if (serviceIds.length === 0) return MISSING;
  if (serviceIds.length > 1) return t("orders.multipleServices", { count: serviceIds.length });
  const service = byId.get(serviceIds[0]);
  return service?.name ?? t("orders.unnamedService");
}

function toOrderRow(
  t: Translator,
  appointment: AdminAppointment,
  customers: ReadonlyMap<string, AdminCustomer>,
  services: ReadonlyMap<string, AdminServiceItem>,
  locale: string,
  timeZone: string,
): OrderRow {
  const customer = customers.get(appointment.customerId);
  return {
    id: appointment.id,
    time: formatClock(appointment.startsAt, locale, appointment.branchTimeZone ?? timeZone),
    customer:
      customer?.displayName
      ?? customer?.name
      ?? t("orders.unnamedCustomer"),
    service: resolveServiceLabel(t, appointment.serviceIds, services),
    total: appointment.total,
    status: appointment.status,
  };
}

export function RecentOrdersTable({
  branchId,
  staffId,
  staffName,
  timeZone = SALON_TIME_ZONE,
}: Readonly<{ branchId: string; staffId: string; staffName: string; timeZone?: string }>) {
  const locale = useLocale();
  const t = useTranslations("admin.staff");
  const tStatus = useTranslations("admin.appointmentStatus");
  const appointments = useAdminAppointments(branchId);
  const { data: customersData } = useAdminCustomers(branchId);
  const { data: servicesData } = useAdminServices();

  const rows = useMemo<ReadonlyArray<OrderRow>>(() => {
    const customers = new Map((customersData?.items ?? []).map((item) => [item.id, item] as const));
    const services = new Map((servicesData?.items ?? []).map((item) => [item.id, item] as const));
    return (appointments.data?.items ?? [])
      .filter((appointment) => appointment.staffId === staffId)
      .slice()
      .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
      .slice(0, RECENT_LIMIT)
      .map((appointment) => toOrderRow(t, appointment, customers, services, locale, timeZone));
  }, [appointments.data, customersData, servicesData, staffId, t, locale, timeZone]);

  return (
    <section className="min-w-0">
      <div>
        <h3 className="wrap-anywhere font-bold text-admin-ink">{t("orders.heading", { name: staffName })}</h3>
      </div>
      <div className="min-w-0 overflow-x-auto overscroll-x-contain pt-2">
        {appointments.isLoading ? (
          <p className="px-4 pb-4 text-xs text-admin-muted">{t("orders.loading")}</p>
        ) : appointments.error ? (
          <p role="alert" className="mx-4 mb-4 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {t("orders.loadFailed")}
          </p>
        ) : rows.length === 0 ? (
          <p className="px-4 pb-4 text-xs text-admin-muted">{t("orders.empty")}</p>
        ) : (
          <table className="w-full min-w-[640px] table-fixed text-left text-sm">
            <caption className="sr-only">{t("orders.heading", { name: staffName })}</caption>
            <thead className="border-b border-admin-border text-xs text-admin-muted">
              <tr>
                <th scope="col" className="w-28 px-3 py-3">{t("orders.time")}</th>
                <th scope="col" className="px-3 py-3 wrap-anywhere">{t("orders.customer")}</th>
                <th scope="col" className="px-3 py-3 wrap-anywhere">{t("orders.service")}</th>
                <th scope="col" className="w-28 px-3 py-3 text-right">{t("orders.total")}</th>
                <th scope="col" className="w-36 px-3 py-3">{t("orders.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-border">
              {rows.map((order) => (
                <tr key={order.id} className="align-top hover:bg-admin-soft">
                  <td className="px-3 py-3 tabular-nums">{order.time}</td>
                  <td className="px-3 py-3 wrap-anywhere font-semibold">{order.customer}</td>
                  <td className="px-3 py-3 wrap-anywhere">{order.service}</td>
                  <td className="px-3 py-3 text-right wrap-anywhere tabular-nums">
                    {typeof order.total === "number" ? formatMoney(order.total) : MISSING}
                  </td>
                  <td className="px-3 py-3">
                    <Chip size="sm" variant="soft" color={statusColor(order.status)} className="h-auto min-h-6 max-w-full py-1">
                      <Chip.Label className="whitespace-normal wrap-anywhere">{statusLabel(order.status, tStatus)}</Chip.Label>
                    </Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
