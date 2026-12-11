"use client";

import { Button, Card } from "@heroui/react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { AdminDateField } from "@/components/blocks/admin/AdminDateField";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { useApiErrorText } from "@/lib/api-error-text";
import { todayAtSalon } from "@/lib/salon-date";
import { AdminPagination } from "@/components/blocks/admin/AdminPagination";
import { notifySuccess } from "@/lib/app-toast";
import { paginate } from "@/lib/admin-pagination";
import {
  adminService,
  useAdminPermission,
  useAdminAccounts,
  useAdminBranchList,
  useAdminBranchesReport,
  useAdminCustomersReport,
  useAdminReportExport,
  useAdminServices,
  useAdminStaff,
  useAdminStaffPerformanceReport,
  useRevenueReport,
  type AdminReportExport,
} from "@/service";
import {
  exportKindOf,
  exportStatusLabel,
  formatReportValue,
  labelForKey,
  metricCards,
  resolveReportIdentifiers,
  tableColumns,
  type ReportKind,
  defaultReportRange,
  shiftDateKey,
} from "./data";
import { exportFailureKey, exportLocaleOf } from "../AdminDashboard/overview/export-state";

const kinds: ReadonlyArray<ReportKind> = ["revenue", "branches", "customers", "staff"];

export function AdminReportsComponent() {
  const t = useTranslations("admin.reports");
  const tc = useTranslations("admin.common");
  const tx = useTranslations("admin.dashboard.overview.export");
  const locale = useLocale();
  const explain = useApiErrorText();
  const canReadRevenue = useAdminPermission("report.revenue.read.all");
  const canReadCustomers = useAdminPermission("report.customer.read.all");
  const canReadStaff = useAdminPermission("report.staff.read.all");
  const canExport = useAdminPermission("report.export.all");
  const visibleKinds = useMemo<ReadonlyArray<ReportKind>>(
    () => kinds.filter((value) => {
      if (value === "customers") return canReadCustomers;
      if (value === "staff") return canReadStaff;
      return canReadRevenue;
    }),
    [canReadCustomers, canReadRevenue, canReadStaff],
  );
  const [requestedKind, setRequestedKind] = useState<ReportKind>(() => visibleKinds[0] ?? "revenue");
  const [page, setPage] = useState(1);
  const kind = visibleKinds.includes(requestedKind) ? requestedKind : visibleKinds[0] ?? "revenue";
  // The range every tab reads (CLIENT-44). It used to be the API's fixed last 30 days. Inclusive
  // days at the salon; the API takes a date-only `from` and an exclusive end on the salon's days.
  const [range, setRange] = useState(() => defaultReportRange(todayAtSalon()));
  const reportPeriod = { from: range.from, toExclusive: shiftDateKey(range.to, 1) };
  const revenue = useRevenueReport(reportPeriod.from, reportPeriod.toExclusive, canReadRevenue);
  const branches = useAdminBranchesReport(reportPeriod, canReadRevenue);
  const customers = useAdminCustomersReport(reportPeriod, canReadCustomers);
  const staff = useAdminStaffPerformanceReport(reportPeriod, canReadStaff);
  const needsBranchLookup = kind === "branches";
  const needsCustomerLookup = kind === "customers";
  const needsStaffLookup = kind === "staff";
  const needsServiceLookup = kind === "revenue";
  const branchesList = useAdminBranchList(undefined, needsBranchLookup);
  const accountsList = useAdminAccounts(undefined, needsCustomerLookup);
  const servicesList = useAdminServices(undefined, needsServiceLookup);
  const staffList = useAdminStaff(undefined, needsStaffLookup);

  const [exportInfo, setExportInfo] = useState<AdminReportExport | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  // Live status of the created export, by id — a build can still be running when
  // the create call returns, so the row reflects the freshest read.
  const exportStatus = useAdminReportExport(exportInfo?.exportId ?? null);

  const reportByKind = { revenue, branches, customers, staff } as const;
  const active = reportByKind[kind];
  const exportPeriod = active.data?.from && active.data?.toExclusive
    ? { from: active.data.from, toExclusive: active.data.toExclusive }
    : null;

  const cards = useMemo(() => metricCards(revenue.data, t), [revenue.data, t]);

  const rawRows = useMemo<ReadonlyArray<Record<string, unknown>>>(() => {
    if (kind === "revenue") {
      return (revenue.data?.rows ?? []) as ReadonlyArray<Record<string, unknown>>;
    }
    return (active.data?.rows ?? []) as ReadonlyArray<Record<string, unknown>>;
  }, [kind, revenue.data, active.data]);

  const rows = useMemo(() => resolveReportIdentifiers(rawRows, {
    branches: new Map((branchesList.data?.items ?? []).map((item) => [item.id, item.name] as const)),
    customers: new Map((accountsList.data?.items ?? []).map((item) => [item.id, item.displayName ?? t("unnamedCustomer")] as const)),
    services: new Map((servicesList.data?.items ?? []).map((item) => [item.id, item.name] as const)),
    staff: new Map((staffList.data?.items ?? []).map((item) => [item.id, item.displayName ?? t("unnamedStaff")] as const)),
  }, t), [rawRows, branchesList.data, accountsList.data, servicesList.data, staffList.data, t]);

  const columns = useMemo(() => tableColumns(rows), [rows]);
  const { items: pagedRows, page: currentPage, pageCount } = paginate(rows, page, 12);

  const changeKind = (next: ReportKind) => {
    setRequestedKind(next);
    setPage(1);
    setExportInfo(null);
    setDownloadUrl(null);
    setExportError(null);
  };

  // A new range is a new report: start from its first page, with no export of the old one.
  const changeRange = (next: { from: string; to: string }) => {
    setRange(next);
    setPage(1);
    setExportInfo(null);
    setDownloadUrl(null);
    setExportError(null);
  };

  const createExport = async () => {
    if (!exportPeriod) return;
    setExportBusy(true);
    setExportError(null);
    setDownloadUrl(null);
    try {
      const info = await adminService.createReportExport({
        reportType: exportKindOf[kind],
        locale: exportLocaleOf(locale),
        filters: exportPeriod,
      });
      notifySuccess(tc("reportExportCreated"));
      setExportInfo(info);
    } catch (err) {
      setExportError(explain(err, t("createFailed")));
    } finally {
      setExportBusy(false);
    }
  };

  const fetchDownloadUrl = async () => {
    if (!exportInfo) return;
    setExportError(null);
    try {
      const res = await adminService.reportExportDownloadUrl(exportInfo.exportId);
      setDownloadUrl(res.signedUrl);
    } catch (err) {
      setExportError(explain(err, t("linkFailed")));
    }
  };

  return (
    <AdminPageLayout>
      <div className="mb-4 flex min-w-0 flex-col gap-3 border-b border-admin-border pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1">
          {visibleKinds.map((value) => (
            <Button
              key={value}
              size="sm"
              variant={kind === value ? "outline" : "ghost"}
              className={kind === value ? "rounded-lg border-admin-accent text-admin-accent" : "rounded-lg"}
              onPress={() => changeKind(value)}
            >
              {t(`kind.${value}`)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AdminDateField
            id="report-from"
            ariaLabel={t("range.from")}
            className="w-40"
            value={range.from}
            onChange={(from) => changeRange({ from, to: from > range.to ? from : range.to })}
          />
          <span aria-hidden className="text-xs text-admin-muted">–</span>
          <AdminDateField
            id="report-to"
            ariaLabel={t("range.to")}
            className="w-40"
            value={range.to}
            onChange={(to) => changeRange({ from: to < range.from ? to : range.from, to })}
          />
          {canExport && exportInfo ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-admin-soft px-2.5 py-1 text-xs font-semibold text-admin-accent">
              {t("exportLine", { status: exportStatusLabel((exportStatus.data?.status as string | undefined) ?? exportInfo.status, t) })}
              <button type="button" className="underline" onClick={() => void exportStatus.mutate()}>{t("refresh")}</button>
            </span>
          ) : null}
          {/* A failed build names its cause, as the overview's export does (CLIENT-41). */}
          {canExport && exportInfo && exportStatus.data?.status === "FAILED" ? (
            <span role="alert" className="text-xs text-admin-danger">{tx(exportFailureKey(exportStatus.data.errorCode))}</span>
          ) : null}
          {canExport && downloadUrl ? (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-9 rounded-lg border border-admin-accent px-3 py-1.5 text-xs font-semibold text-admin-accent"
            >
              {t("download")}
            </a>
          ) : exportInfo && !downloadUrl ? (
            <Button size="sm" variant="ghost" className="rounded-lg" onPress={() => void fetchDownloadUrl()}>
              {t("getLink")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="primary"
            className="rounded-lg"
            isDisabled={!canExport || exportBusy || !exportPeriod}
            onPress={() => void createExport()}
          >
            {exportBusy ? t("creating") : t("createExport")}
          </Button>
        </div>
      </div>

      {exportError ? <p className="mb-3 text-xs text-admin-danger" role="alert">{exportError}</p> : null}
      {active.error ? (
        <p className="mb-3 text-xs text-admin-danger">{explain(active.error, t("loadFailed"))}</p>
      ) : active.isLoading ? (
        <p className="mb-3 text-xs text-admin-muted">{t("loading")}</p>
      ) : null}

      {kind === "revenue" && cards.length > 0 ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map((card) => (
            <Card key={card.key} className="gap-1 rounded-lg border-admin-border bg-admin-surface p-4 shadow-none">
              <span className="text-xs font-semibold uppercase tracking-wide text-admin-muted">{card.label}</span>
              <span className="text-xl font-bold text-admin-ink">{card.display}</span>
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
        <Card.Content className="min-w-0 overflow-x-auto p-0">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-admin-border text-left text-xs font-semibold uppercase tracking-wide text-admin-muted">
                {columns.map((column) => (
                  <th key={column} className="px-4 py-3">{labelForKey(column, t)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="px-4 py-10 text-center text-sm text-admin-muted">
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row, index) => (
                  <tr key={index} className="border-b border-admin-border last:border-0">
                    {columns.map((column) => (
                      <td key={column} className="px-4 py-3 text-admin-ink">
                        {formatReportValue(column, row[column])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card.Content>
      </Card>
      <div className="mt-3 flex justify-end">
        <AdminPagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
      </div>
    </AdminPageLayout>
  );
}

export const meta = { world: "connected", domain: "admin-reports" } as const;
