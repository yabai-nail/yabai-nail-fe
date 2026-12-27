"use client";

import { CheckIcon, LockClosedIcon, PencilSquareIcon, PlusIcon, TrashIcon, XMarkIcon, ArrowUturnLeftIcon } from "@heroicons/react/24/outline";
import { Button, Card, Modal } from "@heroui/react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { AdminPagination } from "@/components/blocks/admin/AdminPagination";
import { AdminSelectField } from "@/components/blocks/admin/AdminSelectField";
import { MonthPicker } from "@/components/blocks/admin/MonthPicker";
import { formatMoney } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { SALES_PAYMENT_METHODS, SALES_PLATFORMS } from "@/lib/sales-report-engine";
import { todayAtSalon } from "@/lib/salon-date";
import {
  adminService,
  useAdminBranch,
  useAdminBranchList,
  useAdminPermission,
  useAdminSalesReports,
  useAdminStaff,
  useAuth,
  type AdminSalesReport,
  type AdminSalesReportDecision,
} from "@/service";
import { REPORT_FETCH_LIMIT, REPORT_PAGE_SIZE, approvedSummary, currentMonth, decidableIds, formatReportDate, isMonth, isReportEditable, isStaleReportRefusal, listedCount, monthBounds, paginate, reportErrorKey, selfApprovalSkips } from "./data";
import { RejectModal } from "./RejectModal";
import { ReportModal } from "./ReportModal";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

interface TailPages {
  readonly key: string;
  readonly items: ReadonlyArray<AdminSalesReport>;
  readonly endCursor: string | null;
  readonly hasNextPage: boolean;
}

/**
 * The manager's view of a month of reports for the active branch: filter, read the money,
 * approve or reject one by one or in bulk, and edit or report on someone's behalf. Only
 * approved reports reach payroll, so "approve the whole day" is the button meant for the end
 * of a shift.
 */
export function AdminSalesReportsComponent({ initialStatus }: Readonly<{ initialStatus?: string }> = {}) {
  const locale = useLocale();
  const t = useTranslations("admin.salesReports");
  const explainApi = useApiErrorText();
  const canApprove = useAdminPermission("sales.report.approve.branch");
  const canWrite = useAdminPermission("sales.report.write.branch");
  const { branchId } = useAdminBranch();
  const branches = useAdminBranchList();
  const branch = branches.data?.items.find((item) => item.id === branchId);
  const timeZone = branch?.timezone;

  const [chosenPeriod, setPeriod] = useState<string | null>(null);
  const period = chosenPeriod ?? currentMonth(timeZone);
  const [staffId, setStaffId] = useState("all");
  const [platform, setPlatform] = useState("all");
  // The overview's pending tile opens the page already filtered to pending (CLIENT-42).
  const [status, setStatus] = useState<string>(() => STATUSES.find((code) => code === initialStatus) ?? "all");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [pages, setPages] = useState<TailPages | null>(null);
  const [editing, setEditing] = useState<AdminSalesReport | null>(null);
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<ReadonlyArray<AdminSalesReport> | null>(null);
  // A pending, unlocked report the manager asked to delete (awaiting confirmation).
  const [deleting, setDeleting] = useState<AdminSalesReport | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [chosenDay, setDayToApprove] = useState<string | null>(null);
  const [confirmDay, setConfirmDay] = useState<{ branchId: string; date: string } | null>(null);

  const staff = useAdminStaff(branchId ? { branchId, limit: 100 } : undefined, Boolean(branchId));
  const staffOptions = useMemo(
    () => (staff.data?.items ?? []).map((member) => ({ id: member.id, name: member.displayName })),
    [staff.data],
  );
  // "Me" is offered only to a manager who has a technician profile of their own.
  const { user } = useAuth();
  const hasOwnProfile = Boolean(user && (staff.data?.items ?? []).some((member) => member.accountId === user.id));
  const staffName = (id: string) => staffOptions.find((option) => option.id === id)?.name ?? t("unknownStaff");

  const bounds = isMonth(period) ? monthBounds(period) : null;
  const today = todayAtSalon(timeZone);
  const dayToApprove = chosenDay ?? (today.startsWith(period) ? today : bounds?.from ?? "");
  const validDay = bounds && dayToApprove >= bounds.from && dayToApprove <= bounds.to;
  const query = branchId && bounds
    ? {
        branchId,
        from: bounds.from,
        to: bounds.to,
        staffId: staffId === "all" ? undefined : staffId,
        platform: platform === "all" ? undefined : platform,
        status: status === "all" ? undefined : status,
        paymentMethod: paymentMethod === "all" ? undefined : paymentMethod,
        limit: REPORT_FETCH_LIMIT,
      }
    : undefined;
  const queryKey = JSON.stringify(query ?? {});
  const { data: reports, isLoading, error, mutate } = useAdminSalesReports(query, Boolean(query));

  // The API pages by cursor and caps a page at 100; the first page comes from SWR, further
  // pages are appended here under the same filter key and dropped the moment a filter changes.
  const data = isLoading || error ? undefined : reports;
  const tail = pages && pages.key === queryKey ? pages : null;
  const items = useMemo(() => data ? [...data.items, ...(tail?.items ?? [])] : [], [data, tail]);
  const hasNextPage = data && (tail ? tail.hasNextPage : Boolean(data.pageInfo?.hasNextPage));
  const endCursor = tail ? tail.endCursor : data?.pageInfo?.endCursor ?? null;

  const refresh = () => {
    setPages(null);
    setSelected(new Set());
    void mutate();
  };

  const explain = (thrown: unknown): string => {
    const key = reportErrorKey(thrown);
    if (key) return t(`errors.${key}`);
    return explainApi(thrown, t("actionFailed"));
  };

  const loadMore = async () => {
    if (!query || !endCursor) return;
    setBusy("more");
    try {
      const next = await adminService.salesReports({ ...query, cursor: endCursor });
      setPages({ key: queryKey, items: [...(tail?.items ?? []), ...next.items], endCursor: next.pageInfo?.endCursor ?? null, hasNextPage: Boolean(next.pageInfo?.hasNextPage) });
    } catch (thrown) {
      setActionError(explain(thrown));
    } finally {
      setBusy(null);
    }
  };

  const decideOne = async (row: AdminSalesReport, decision: AdminSalesReportDecision, reason?: string) => {
    setBusy(row.id);
    setActionError(null);
    try {
      await adminService.decideSalesReport(row.id, { decision, reason }, row.version);
      notifySuccess(t(`decided.${decision}`));
      refresh();
    } catch (thrown) {
      setActionError(explain(thrown));
    } finally {
      setBusy(null);
    }
  };

  const removeReport = async (row: AdminSalesReport) => {
    setBusy(row.id);
    setActionError(null);
    try {
      await adminService.deleteSalesReport(row.id, row.version);
      notifySuccess(t("deleted"));
      setDeleting(null);
      refresh();
    } catch (thrown) {
      setActionError(explain(thrown));
      if (isStaleReportRefusal(thrown)) {
        // Decided or changed elsewhere since the list loaded: show it as it is now.
        setDeleting(null);
        refresh();
      }
    } finally {
      setBusy(null);
    }
  };

  const decideMany = async (input: { readonly decision: AdminSalesReportDecision; readonly reason?: string; readonly reportIds?: ReadonlyArray<string>; readonly date?: string }) => {
    if (!branchId) return;
    setBusy("batch");
    setActionError(null);
    try {
      const result = await adminService.decideSalesReports({ ...input, ...(input.reportIds ? {} : { branchId }) });
      notifySuccess(result.skipped.length ? t("batchPartial", { decided: result.decided, skipped: result.skipped.length }) : t("batchDone", { decided: result.decided }));
      // A manager's own reports stay pending for someone else to decide (Q4): say so where it stays.
      const own = selfApprovalSkips(result.skipped);
      if (own) setActionError(t("selfApprovalSkipped", { count: own }));
      refresh();
    } catch (thrown) {
      setActionError(explain(thrown));
    } finally {
      setBusy(null);
    }
  };

  const selectedDecidable = decidableIds(items, selected);
  const { items: visible, page: currentPage, pageCount } = paginate(items, page, REPORT_PAGE_SIZE);
  const summary = data ? approvedSummary(items, data.totals) : null;
  const reportCount = data ? listedCount(items, data.totals) : "\u2014";
  const selectable = visible.filter((row) => !row.locked && !row.refundOfReportId && row.status === "PENDING");
  const allVisibleSelected = selectable.length > 0 && selectable.every((row) => selected.has(row.id));
  const toggleVisible = () => {
    const next = new Set(selected);
    if (allVisibleSelected) selectable.forEach((row) => next.delete(row.id));
    else selectable.forEach((row) => next.add(row.id));
    setSelected(next);
  };
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const statusClass = (code: string) =>
    code === "APPROVED" ? "bg-admin-soft text-admin-accent" : code === "REJECTED" ? "bg-admin-soft text-admin-danger" : "bg-admin-soft text-admin-muted";

  return (
    <AdminPageLayout>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">
          <span>{t("filters.month")}</span>
          <MonthPicker
            value={period}
            ariaLabel={t("filters.month")}
            onChange={(next) => { setPeriod(next); setDayToApprove(null); setPage(1); setSelected(new Set()); }}
          />
        </div>
        <div className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">
          {t("filters.staff")}
          <AdminSelectField label={t("filters.staff")} value={staffId} onChange={(value) => { setStaffId(value); setPage(1); }} fullWidth options={[{ value: "all", label: t("filters.allStaff") }, ...staffOptions.map((option) => ({ value: option.id, label: option.name }))]} />
        </div>
        <div className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">
          {t("filters.platform")}
          <AdminSelectField label={t("filters.platform")} value={platform} onChange={(value) => { setPlatform(value); setPage(1); }} fullWidth options={[{ value: "all", label: t("filters.allPlatforms") }, ...SALES_PLATFORMS.map((code) => ({ value: code, label: t(`platform.${code}`) }))]} />
        </div>
        <div className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">
          {t("filters.status")}
          <AdminSelectField label={t("filters.status")} value={status} onChange={(value) => { setStatus(value); setPage(1); }} fullWidth options={[{ value: "all", label: t("filters.allStatuses") }, ...STATUSES.map((code) => ({ value: code, label: t(`status.${code}`) }))]} />
        </div>
        <div className="flex flex-col gap-1 text-xs font-semibold text-admin-muted">
          {t("filters.paymentMethod")}
          <AdminSelectField label={t("filters.paymentMethod")} value={paymentMethod} onChange={(value) => { setPaymentMethod(value); setPage(1); }} fullWidth options={[{ value: "all", label: t("filters.allPaymentMethods") }, ...SALES_PAYMENT_METHODS.map((code) => ({ value: code, label: t(`paymentMethod.${code}`) }))]} />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        {canWrite ? (
          <Button variant="primary" className="rounded-lg" isDisabled={!branchId} onPress={() => setCreating(true)}>
            <PlusIcon className="size-4" />{t("actions.add")}
          </Button>
        ) : null}
        {canApprove ? (
          <>
            <Button variant="outline" className="rounded-lg" isDisabled={selectedDecidable.length === 0 || busy !== null} onPress={() => void decideMany({ decision: "APPROVE", reportIds: selectedDecidable })}>
              <CheckIcon className="size-4" />{t("actions.approveSelected", { count: selectedDecidable.length })}
            </Button>
            <Button variant="outline" className="rounded-lg" isDisabled={selectedDecidable.length === 0 || busy !== null} onPress={() => setRejecting(items.filter((row) => selectedDecidable.includes(row.id)))}>
              <XMarkIcon className="size-4" />{t("actions.rejectSelected", { count: selectedDecidable.length })}
            </Button>
            <label className="ml-auto flex items-end gap-2 text-xs font-semibold text-admin-muted">
              <span className="flex flex-col gap-1">
                {t("actions.dayLabel")}
                <input type="date" min={bounds?.from} max={bounds?.to} value={dayToApprove} onChange={(event) => setDayToApprove(event.target.value)} className="min-h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-sm text-admin-ink" />
              </span>
              <Button variant="outline" className="rounded-lg" isDisabled={!branchId || !data || busy !== null || !validDay} onPress={() => {
                if (branchId && validDay) setConfirmDay({ branchId, date: dayToApprove });
              }}>
                {t("actions.approveDay")}
              </Button>
            </label>
          </>
        ) : null}
      </div>

      {actionError ? <p role="alert" className="mb-3 rounded-lg bg-admin-soft px-3 py-2 text-sm text-admin-danger">{actionError}</p> : null}
      {isLoading ? <p className="mb-3 text-xs text-admin-muted">{t("loading")}</p> : error ? <p className="mb-3 text-xs text-admin-danger">{t("loadFailed")}</p> : null}

      <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
        <Card.Header className="flex flex-row flex-wrap items-center gap-x-4 gap-y-1 border-b border-admin-border px-4 py-3 text-xs text-admin-muted">
          <span>{t("summary.count", { count: reportCount })}</span>
          <span>{t("summary.approvedBasis", { count: summary?.count ?? "\u2014" })}</span>
          <span>{t("summary.gross")}: <strong className="text-admin-ink">{summary ? formatMoney(summary.grossTotal) : "\u2014"}</strong></span>
          <span>{t("summary.fee")}: <strong className="text-admin-ink">{summary ? formatMoney(summary.feeTotal) : "\u2014"}</strong></span>
          <span>{t("summary.staff")}: <strong className="text-admin-accent">{summary ? formatMoney(summary.staffTotal) : "\u2014"}</strong></span>
          <span>{t("summary.salon")}: <strong className="text-admin-ink">{summary ? formatMoney(summary.salonTotal) : "\u2014"}</strong></span>
        </Card.Header>
        <Card.Content className="min-w-0 overflow-x-auto p-0">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-admin-border text-left text-xs font-semibold uppercase tracking-wide text-admin-muted">
                <th className="px-3 py-3">
                  <input type="checkbox" className="accent-admin-accent" aria-label={t("columns.selectAll")} checked={allVisibleSelected} onChange={toggleVisible} />
                </th>
                <th className="px-3 py-3">{t("columns.date")}</th>
                <th className="px-3 py-3">{t("columns.staff")}</th>
                <th className="px-3 py-3">{t("columns.platform")}</th>
                <th className="px-3 py-3 text-right">{t("columns.gross")}</th>
                <th className="px-3 py-3 text-right">{t("columns.fee")}</th>
                <th className="px-3 py-3 text-right">{t("columns.staffAmount")}</th>
                <th className="px-3 py-3 text-right">{t("columns.salonAmount")}</th>
                <th className="px-3 py-3">{t("columns.paymentMethod")}</th>
                <th className="px-3 py-3">{t("columns.status")}</th>
                <th className="px-3 py-3 text-right">{t("columns.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {!data ? null : visible.length === 0 ? (
                <tr><td colSpan={11} className="px-4 py-10 text-center text-sm text-admin-muted">{t("empty")}</td></tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id} className="border-b border-admin-border last:border-0">
                    <td className="px-3 py-3">
                      <input type="checkbox" className="accent-admin-accent" aria-label={t("columns.select")} disabled={row.locked || Boolean(row.refundOfReportId) || row.status !== "PENDING"} checked={selected.has(row.id)} onChange={() => toggleOne(row.id)} />
                    </td>
                    <td className="px-3 py-3 text-admin-ink">
                      <div>{formatReportDate(row.reportDate, locale)}</div>
                      {row.servedAt ? <div className="text-xs text-admin-muted">{row.servedAt}</div> : null}
                    </td>
                    <td className="px-3 py-3 text-admin-ink">{staffName(row.staffId)}</td>
                    <td className="px-3 py-3 text-admin-muted">
                      <div>{t(`platform.${row.platform}`)}</div>
                      {row.refundOfReportId ? <div className="text-xs text-admin-danger" title={row.refundOfReportId}>{t("refundAdjustment")}</div> : row.paymentId ? <div className="text-xs">{t("automaticReport")}</div> : null}
                      <div className="text-xs">{row.staffRatePercent}%</div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-admin-ink">{formatMoney(row.grossAmount)}</td>
                    <td className="px-3 py-3 text-right text-admin-muted">{formatMoney(row.platformFee)}</td>
                    <td className={`px-3 py-3 text-right font-semibold ${row.staffAmount < 0 ? "text-admin-danger" : "text-admin-accent"}`}>{formatMoney(row.staffAmount)}</td>
                    <td className="px-3 py-3 text-right text-admin-ink">{formatMoney(row.salonAmount)}</td>
                    <td className="px-3 py-3 text-admin-muted">{t(`paymentMethod.${row.paymentMethod}`)}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(row.status)}`}>
                        {row.locked ? <LockClosedIcon aria-label={t("locked")} className="size-3" /> : null}
                        {t(`status.${row.status}`)}
                      </span>
                      {row.rejectionReason ? <div className="mt-1 max-w-[16rem] truncate text-xs text-admin-muted" title={row.rejectionReason}>{row.rejectionReason}</div> : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        {canApprove && !row.refundOfReportId && row.status !== "APPROVED" ? (
                          <Button isIconOnly size="sm" variant="ghost" aria-label={t("actions.approve")} isDisabled={row.locked || busy !== null} onPress={() => void decideOne(row, "APPROVE")}><CheckIcon className="size-4" /></Button>
                        ) : null}
                        {canApprove && !row.refundOfReportId && row.status !== "REJECTED" ? (
                          <Button isIconOnly size="sm" variant="ghost" aria-label={t("actions.reject")} isDisabled={row.locked || busy !== null} onPress={() => setRejecting([row])}><XMarkIcon className="size-4" /></Button>
                        ) : null}
                        {canApprove && !row.refundOfReportId && row.status !== "PENDING" ? (
                          <Button isIconOnly size="sm" variant="ghost" aria-label={t("actions.reopen")} isDisabled={row.locked || busy !== null} onPress={() => void decideOne(row, "PENDING")}><ArrowUturnLeftIcon className="size-4" /></Button>
                        ) : null}
                        {canWrite && isReportEditable(row) ? (
                          <Button isIconOnly size="sm" variant="ghost" aria-label={t("actions.edit")} isDisabled={row.locked || busy !== null} onPress={() => setEditing(row)}><PencilSquareIcon className="size-4" /></Button>
                        ) : null}
                        {canWrite && row.status === "PENDING" && isReportEditable(row) ? (
                          <Button isIconOnly size="sm" variant="ghost" className="text-admin-danger" aria-label={t("actionDelete")} isDisabled={busy !== null} onPress={() => setDeleting(row)}><TrashIcon className="size-4" /></Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card.Content>
        <Card.Footer className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-border px-4 py-3 text-xs text-admin-muted">
          <span>{data ? t("pagination", { shown: visible.length, total: items.length }) : "\u2014"}</span>
          <div className="flex items-center gap-3">
            {hasNextPage ? (
              <Button size="sm" variant="outline" className="rounded-lg" isDisabled={busy !== null} onPress={() => void loadMore()}>{t("actions.loadMore")}</Button>
            ) : null}
            <AdminPagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
          </div>
        </Card.Footer>
      </Card>

      {creating ? <ReportModal report={null} staffOptions={staffOptions} canReportForSelf={hasOwnProfile} timeZone={timeZone} onClose={() => setCreating(false)} onSaved={refresh} /> : null}
      {editing ? <ReportModal report={editing} staffOptions={staffOptions} timeZone={timeZone} onClose={() => setEditing(null)} onSaved={refresh} /> : null}
      {rejecting ? (
        <RejectModal
          count={rejecting.length}
          busy={busy !== null}
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => {
            const targets = rejecting;
            setRejecting(null);
            if (targets.length === 1) void decideOne(targets[0], "REJECT", reason);
            else void decideMany({ decision: "REJECT", reason, reportIds: targets.map((row) => row.id) });
          }}
        />
      ) : null}
      {canApprove && confirmDay && confirmDay.branchId === branchId && confirmDay.date === dayToApprove ? (
        <Modal isOpen onOpenChange={(open) => { if (!open) setConfirmDay(null); }}>
          <Modal.Backdrop>
            <Modal.Container size="sm" placement="center">
              <Modal.Dialog className="rounded-xl border border-admin-border bg-admin-surface">
                <Modal.Header className="border-b border-admin-border px-5 py-4">
                  <Modal.Heading className="text-base font-bold text-admin-ink">{t("actions.approveDay")}</Modal.Heading>
                </Modal.Header>
                <Modal.Body className="px-5 py-4 text-sm text-admin-ink">
                  <p>{branch?.name || branchId}</p>
                  <p>{formatReportDate(confirmDay.date, locale)}</p>
                  <strong>{t("filters.allStaff")}</strong>
                </Modal.Body>
                <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
                  <Button variant="ghost" className="rounded-lg" onPress={() => setConfirmDay(null)}>{t("modal.cancel")}</Button>
                  <Button variant="primary" className="rounded-lg" isDisabled={!data || busy !== null || !validDay} onPress={() => {
                    setConfirmDay(null);
                    void decideMany({ decision: "APPROVE", date: confirmDay.date });
                  }}>{t("actions.approve")}</Button>
                </Modal.Footer>
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>
      ) : null}
      {deleting ? (
        <Modal isOpen onOpenChange={(open) => { if (!open && busy === null) setDeleting(null); }}>
          <Modal.Backdrop>
            <Modal.Container size="sm" placement="center">
              <Modal.Dialog className="rounded-xl border border-admin-border bg-admin-surface">
                <Modal.Header className="border-b border-admin-border px-5 py-4">
                  <Modal.Heading className="text-base font-bold text-admin-ink">{t("confirmDeleteTitle")}</Modal.Heading>
                </Modal.Header>
                <Modal.Body className="px-5 py-4 text-sm text-admin-ink">
                  {t("confirmDeleteBody", { date: formatReportDate(deleting.reportDate, locale), amount: formatMoney(deleting.grossAmount) })}
                </Modal.Body>
                <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
                  <Button variant="ghost" className="rounded-lg" isDisabled={busy !== null} onPress={() => setDeleting(null)}>{t("modal.cancel")}</Button>
                  <Button
                    variant="ghost"
                    className="rounded-lg bg-admin-danger text-white hover:bg-admin-danger/90"
                    isDisabled={busy !== null}
                    onPress={() => { const row = deleting; void removeReport(row); }}
                  >
                    {t("actionDelete")}
                  </Button>
                </Modal.Footer>
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>
      ) : null}
    </AdminPageLayout>
  );
}
