"use client";

import { Button, Card } from "@heroui/react";
import { ArrowDownTrayIcon, ArrowPathIcon, BanknotesIcon, ReceiptPercentIcon, WalletIcon } from "@heroicons/react/24/outline";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { AdminPagination } from "@/components/blocks/admin/AdminPagination";
import { AdminSearchField } from "@/components/blocks/admin/AdminSearchField";
import { AdminSelectField } from "@/components/blocks/admin/AdminSelectField";
import { formatMoney } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { SALON_TIME_ZONE, zonedIso } from "@/lib/salon-date";
import { adminService, useAdminBranch, useAdminBranchDetail, useAdminPayments, useAdminPermission, useAdminReportExport, type AdminReportExport } from "@/service";
import { exportFailureKey, exportLocaleOf } from "../AdminDashboard/overview/export-state";
import { exportStatusLabel } from "../AdminReports/data";
import { PaymentHistoryDetailModal } from "./PaymentHistoryDetailModal";
import { PaymentHistoryTable } from "./PaymentHistoryTable";
import { paymentMethodLabel } from "./data";

const PAGE_SIZE = 10;
function nextDate(date: string): string { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + 1); return value.toISOString().slice(0, 10); }

export function PaymentHistoryScreen() {
  const t = useTranslations("admin.payments.history");
  const tMethod = useTranslations("admin.paymentMethod");
  const { branchId } = useAdminBranch();
  const canRead = useAdminPermission("payment.read.branch");
  const branch = useAdminBranchDetail(branchId);
  const timeZone = branch.data?.timezone ?? SALON_TIME_ZONE;
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const query = useMemo(() => ({ q: search.trim() || undefined, method: method === "ALL" ? undefined : method, from: fromDate ? zonedIso(fromDate, "00:00", timeZone) : undefined, to: toDate ? zonedIso(nextDate(toDate), "00:00", timeZone) : undefined, limit: 100 }), [fromDate, method, search, timeZone, toDate]);
  const payments = useAdminPayments(canRead ? branchId : null, query);
  const items = useMemo(() => payments.data?.items ?? [], [payments.data?.items]);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totals = useMemo(() => ({ collected: items.reduce((sum, item) => sum + item.amount, 0), refunded: items.reduce((sum, item) => sum + item.refundedAmount, 0), net: items.reduce((sum, item) => sum + item.netAmount, 0) }), [items]);
  const setFilter = (change: () => void) => { change(); setPage(1); };
  const clear = () => { setSearch(""); setMethod("ALL"); setFromDate(""); setToDate(""); setPage(1); };
  // The Excel file holds every payment matching the list's filters (server-side, no 100-row cap).
  // A queued file belongs to the filters it was asked with: changing them hides it and stops polling.
  const tr = useTranslations("admin.reports");
  const tx = useTranslations("admin.dashboard.overview.export");
  const locale = useLocale();
  const explainApi = useApiErrorText();
  const exportFilters = useMemo(() => ({ branchId, q: query.q, method: query.method, from: query.from, to: query.to }), [branchId, query]);
  const filtersKey = JSON.stringify(exportFilters);
  const [exportJob, setExportJob] = useState<{ readonly key: string; readonly info: AdminReportExport } | null>(null);
  const exportInfo = exportJob?.key === filtersKey ? exportJob.info : null;
  const [exportBusy, setExportBusy] = useState(false);
  // An export error belongs to the filters it was raised under, like the job: changing them hides it.
  const [exportFailure, setExportFailure] = useState<{ readonly key: string; readonly message: string } | null>(null);
  const exportError = exportFailure?.key === filtersKey ? exportFailure.message : null;
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const exportStatus = useAdminReportExport(exportInfo?.exportId ?? null);
  const exportState = (exportStatus.data?.status as string | undefined) ?? exportInfo?.status;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const createExport = async () => {
    if (!branchId) return;
    const key = filtersKey;
    setExportBusy(true);
    setExportFailure(null);
    setDownloadUrl(null);
    try {
      const info = await adminService.createReportExport({ reportType: "PAYMENT_HISTORY", format: "XLSX", locale: exportLocaleOf(locale), filters: exportFilters });
      if (!mounted.current) return;
      notifySuccess(t("exportQueued"));
      setExportJob({ key, info });
    } catch (thrown) {
      if (mounted.current) setExportFailure({ key, message: explainApi(thrown) });
    } finally {
      if (mounted.current) setExportBusy(false);
    }
  };
  const fetchDownloadUrl = async () => {
    if (!exportInfo) return;
    const key = filtersKey;
    setExportFailure(null);
    try {
      const result = await adminService.reportExportDownloadUrl(exportInfo.exportId);
      if (mounted.current) setDownloadUrl(result.signedUrl);
    } catch (thrown) {
      if (mounted.current) setExportFailure({ key, message: explainApi(thrown) });
    }
  };
  const summaryReady = payments.data && !payments.isLoading && !payments.error;
  const summary = [[t("summaryTransactions"), String(items.length), ReceiptPercentIcon], [t("summaryCollected"), formatMoney(totals.collected), BanknotesIcon], [t("summaryRefunded"), formatMoney(totals.refunded), ArrowPathIcon], [t("summaryNet"), formatMoney(totals.net), WalletIcon]] as const;

  return <AdminPageLayout>
    <div className="mb-5"><h1 className="text-xl font-bold text-admin-ink">{t("title")}</h1><p className="mt-1 text-sm text-admin-muted">{t("description")}</p></div>
    {!canRead ? <p role="alert" className="rounded-xl border border-admin-border bg-admin-surface px-4 py-8 text-center text-sm text-admin-muted">{t("noPermission")}</p> : <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{summary.map(([label, value, Icon]) => <Card key={label} className="flex-row items-center gap-3 rounded-xl border-admin-border bg-admin-surface p-4 shadow-none"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-admin-soft text-admin-accent"><Icon className="size-5" /></span><div><p className="text-xs font-medium text-admin-muted">{label}</p><strong className="mt-1 block text-lg text-admin-ink">{summaryReady ? value : "\u2014"}</strong></div></Card>)}</div>
      <Card className="mb-4 gap-3 rounded-xl border-admin-border bg-admin-surface p-4 shadow-none"><div className="grid min-w-0 gap-3 md:grid-cols-2 2xl:grid-cols-[minmax(16rem,1fr)_12rem_10rem_10rem_auto_auto] 2xl:items-end">
        <AdminSearchField fullWidth label={t("searchLabel")} placeholder={t("searchPlaceholder")} value={search} onChange={(value) => setFilter(() => setSearch(value))} />
        <label className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">{t("methodLabel")}<AdminSelectField label={t("methodLabel")} value={method} onChange={(value) => setFilter(() => setMethod(value))} options={[{ value: "ALL", label: t("allMethods") }, ...["CASH", "PAYPAY", "VISA"].map((value) => ({ value, label: paymentMethodLabel(value, tMethod) }))]} /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">{t("fromDate")}<input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFilter(() => setFromDate(event.target.value))} className="h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-sm text-admin-ink outline-none focus:border-admin-accent" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">{t("toDate")}<input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setFilter(() => setToDate(event.target.value))} className="h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-sm text-admin-ink outline-none focus:border-admin-accent" /></label>
        <Button variant="secondary" className="rounded-lg" onPress={clear}>{t("clearFilters")}</Button>
        <Button variant="outline" className="rounded-lg" isDisabled={!branchId || exportBusy} onPress={() => void createExport()}><ArrowDownTrayIcon className="size-4" />{t("exportExcel")}</Button>
      </div>
      {exportInfo || exportError ? <div className="flex flex-wrap items-center gap-2">
        {exportInfo ? <span className="inline-flex items-center gap-2 rounded-full bg-admin-soft px-2.5 py-1 text-xs font-semibold text-admin-accent">{t("exportLine", { status: exportStatusLabel(exportState, tr) })}<button type="button" className="inline-flex items-center rounded underline outline-none focus-visible:ring-2 focus-visible:ring-admin-accent max-md:min-h-11" onClick={() => void exportStatus.mutate()}>{t("refresh")}</button></span> : null}
        {exportInfo && exportState === "FAILED" ? <span role="alert" className="text-xs text-admin-danger">{tx(exportFailureKey(exportStatus.data?.errorCode))}</span> : null}
        {exportInfo && downloadUrl ? <a href={downloadUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-admin-accent px-3 py-1.5 text-xs font-semibold text-admin-accent outline-none focus-visible:ring-2 focus-visible:ring-admin-accent focus-visible:ring-offset-2 max-md:min-h-11">{t("download")}</a> : exportInfo && exportState === "READY" ? <Button size="sm" variant="ghost" className="rounded-lg" onPress={() => void fetchDownloadUrl()}>{t("getLink")}</Button> : null}
        {exportError ? <p role="alert" className="text-xs text-admin-danger">{exportError}</p> : null}
      </div> : null}
      </Card>
      {payments.isLoading ? <p aria-busy="true" className="rounded-xl border border-admin-border bg-admin-surface px-4 py-12 text-center text-sm text-admin-muted">{t("loading")}</p> : payments.error ? <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-8 text-center text-sm text-danger"><p>{t("loadFailed")}</p><Button size="sm" variant="secondary" className="mt-3" onPress={() => void payments.mutate()}>{t("retry")}</Button></div> : <Card className="min-w-0 gap-0 overflow-hidden rounded-xl border-admin-border bg-admin-surface p-0 shadow-none"><PaymentHistoryTable items={visible} timeZone={timeZone} onSelect={setDetailId} /><Card.Footer className="flex flex-col gap-3 border-t border-admin-border px-4 py-3 text-xs text-admin-muted sm:flex-row sm:items-center sm:justify-between"><span>{t("showing", { shown: visible.length, total: items.length })}</span><AdminPagination page={currentPage} pageCount={pageCount} onPageChange={setPage} /></Card.Footer></Card>}
    </>}
    {branchId && detailId ? <PaymentHistoryDetailModal branchId={branchId} paymentId={detailId} timeZone={timeZone} onClose={() => setDetailId(null)} /> : null}
  </AdminPageLayout>;
}
