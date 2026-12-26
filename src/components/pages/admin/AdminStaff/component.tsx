"use client";

import { useTranslations } from "next-intl";
import { BanknotesIcon, BuildingStorefrontIcon, PlusIcon, UserGroupIcon, WalletIcon } from "@heroicons/react/24/outline";
import { Button, Card, Modal, Tabs } from "@heroui/react";
import { useMemo, useState } from "react";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { AdminPagination } from "@/components/blocks/admin/AdminPagination";
import { AdminSearchField } from "@/components/blocks/admin/AdminSearchField";
import { AdminSelectField } from "@/components/blocks/admin/AdminSelectField";
import type { AdminTableSort } from "@/lib/admin-table-sort";
import { AdminTabLabel } from "@/components/blocks/admin/AdminTabLabel";
import { formatMoney } from "@/lib/admin-format";
import { notifySuccess } from "@/lib/app-toast";
import {
  averageCommissionRate,
  currentMonthPeriod,
  indexStaffPerformance,
  staffSalonShare,
  type StaffPerformanceRow,
} from "@/lib/admin-staff-performance";
import {
  adminService,
  useAdminBranch,
  useAdminBranchList,
  useAdminStaff,
  useAdminStaffMember,
  useAdminStaffPerformance,
  useAdminPermission,
  useAuth,
  type AdminStaffMember as ServerStaff,
} from "@/service";
import { StaffCreateModal } from "./StaffCreateModal";
import { StaffDeleteModal } from "./StaffDeleteModal";
import { StaffDetailDrawer } from "./StaffDetailDrawer";
import { StaffEditModal } from "./StaffEditModal";
import { StaffTable } from "./StaffTable";
import { paginate, searchStaff, sortStaff, staffPhone, type StaffSortKey } from "./data";
import type { StaffMember, StaffStatus } from "./data";

type StaffFilter = "all" | StaffStatus;

const MISSING = "—";

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatOptionalMoney(value: number | null): string {
  return typeof value === "number" ? formatMoney(value) : MISSING;
}

/**
 * Roster record + that member's period row. Revenue, order count and
 * commission live only on the staff-performance read model; the roster call
 * carries identity and the active flag. A member with no row for the period
 * keeps `null` money fields so the table can say so.
 */
function toStaffMember(server: ServerStaff, performance: StaffPerformanceRow | undefined, unnamed: string, branchName: string | null): StaffMember {
  const name = server.displayName || unnamed;
  return {
    id: server.id,
    name,
    initials: deriveInitials(name),
    phone: staffPhone(server),
    avatarUrl: server.avatarUrl ?? null,
    status: server.active ? "working" : "leave",
    revenue: performance?.revenue ?? null,
    refundTotal: performance?.refundTotal ?? null,
    commissionRate: performance?.commissionRate ?? null,
    commissionAmount: performance?.commissionAmount ?? null,
    orders: performance?.orderCount ?? null,
    version: server.version,
    branchId: server.branchId,
    branchName,
  };
}

export function AdminStaffComponent({
  initialBranchId = "",
  initialSelectedId = "",
}: Readonly<{ initialBranchId?: string; initialSelectedId?: string }>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const { branchId, branchIds } = useAdminBranch();
  const canWriteStaff = useAdminPermission("staff.write.branch");
  // The API allows the hard delete to the owner alone, so only the owner sees the button.
  const canDeleteStaff = useAuth().user?.role === "OWNER";
  const [filter, setFilter] = useState<StaffFilter>("all");
  // The roster opens on every branch this admin may see and narrows from there. Asking for
  // the header's branch by default made a transfer look like a deletion — the member dropped
  // out of the list the moment they were moved — and the API already scopes an unfiltered
  // read by role (an owner sees every branch, a manager only their own), so "all" is safe.
  const [branchFilter, setBranchFilter] = useState<string>(initialBranchId);
  const [page, setPage] = useState(1);
  // The roster is small per branch, so fetch a generous page and paginate in memory (same as
  // the accounts list) rather than juggle cursors for a page-numbered control.
  const { data, isLoading, error, mutate: mutateStaff } = useAdminStaff({
    branchId: branchFilter || undefined,
    status: filter === "all" ? undefined : filter === "working" ? "ACTIVE" : "INACTIVE",
    limit: 100,
  });
  // The period figures are per branch, so they follow the filter and otherwise the header.
  const kpiBranchId = branchFilter || branchId;
  const branches = useAdminBranchList();
  const timeZone = branches.data?.items.find((branch) => branch.id === kpiBranchId)?.timezone;
  const period = currentMonthPeriod(new Date(), timeZone);
  const performance = useAdminStaffPerformance(kpiBranchId, { period });
  // The roster is org-level, so a row needs to say which salon it belongs to.
  // The roster carries only `branchId`; the names come from the branch list the
  // header selector already reads.
  const branchNameById = useMemo(
    () => new Map((branches.data?.items ?? []).map((branch) => [branch.id, branch.name] as const)),
    [branches.data],
  );
  const branchFilterOptions = useMemo(
    () => [
      { value: "", label: t("branchFilter.all") },
      ...branchIds.map((id) => ({ value: id, label: branchNameById.get(id) ?? t("unnamed") })),
    ],
    [branchIds, branchNameById, t],
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // The member awaiting a deactivate confirmation (reactivation is applied without a prompt).
  const [confirmDeactivate, setConfirmDeactivate] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  const performanceById = useMemo(
    () => indexStaffPerformance(performance.data?.rows),
    [performance.data],
  );
  const source = useMemo<ReadonlyArray<StaffMember>>(
    () => (data?.items ?? []).map((member) => toStaffMember(member, performanceById.get(member.id), t("unnamed"), branchNameById.get(member.branchId) ?? null)),
    [data, performanceById, t, branchNameById],
  );
  const editing = source.find((member) => member.id === editingId) ?? null;

  const [selectedId, setSelectedId] = useState<string>(initialSelectedId);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<AdminTableSort<StaffSortKey> | null>(null);
  // Searched and sorted before paging, so both run across the whole roster, not one page.
  const visibleStaff = useMemo(
    () => sortStaff(searchStaff(source.filter((member) => filter === "all" || member.status === filter), query), sort),
    [source, filter, query, sort],
  );
  const selectedIndex = visibleStaff.findIndex((member) => member.id === selectedId);
  const selected = visibleStaff[selectedIndex] ?? null;
  const selectedPage = selected ? Math.floor(selectedIndex / 10) + 1 : null;
  // Keep a deep link or a re-sorted selection visible behind the drawer. Adjust local state
  // before rendering children so navigation never commits a table showing the wrong page.
  if (selectedPage !== null && page !== selectedPage) setPage(selectedPage);
  // A loaded roster can invalidate an open selection after an edit or filter change.
  // Forget it permanently; an initial deep link must survive the first loading state.
  if (selectedId && data && !isLoading && !selected) setSelectedId("");
  const { items: pagedStaff, page: currentPage, pageCount } = paginate(visibleStaff, selectedPage ?? page, 10);
  const staffDetail = useAdminStaffMember(selected?.id ?? null);
  const detailedStaff = selected && staffDetail.data?.id === selected.id
    ? toStaffMember(staffDetail.data, performanceById.get(staffDetail.data.id), t("unnamed"), branchNameById.get(staffDetail.data.branchId) ?? null)
    : selected;

  // Soft delete: staff have appointment/payroll history, so "remove" is a status flip. Deactivating
  // asks first; reactivating applies straight away. Failures (e.g. open appointments) surface via
  // the global mutation-error toast.
  async function runToggleActive(member: StaffMember, nextActive: boolean) {
    setBusyId(member.id);
    try {
      await adminService.updateStaff(member.id, { status: nextActive ? "ACTIVE" : "INACTIVE" }, member.version);
      notifySuccess(tc("staffUpdated"));
      setConfirmDeactivate(null);
      void mutateStaff();
      void staffDetail.mutate();
    } catch {
      // Message already shown by the global toast.
    } finally {
      setBusyId(null);
    }
  }
  function handleToggleActive(member: StaffMember) {
    if (member.status === "working") setConfirmDeactivate(member);
    else void runToggleActive(member, true);
  }

  const kpi = performance.data?.kpi;
  const revenue = kpi?.revenue ?? null;
  const commission = kpi?.commissionAmount ?? null;
  const salonShare = staffSalonShare(kpi);
  const averageRate = averageCommissionRate(source.map((member) => member.commissionRate));
  const workingCount = source.filter((member) => member.status === "working").length;
  const metrics = [
    {
      id: "revenue",
      label: t("metrics.periodRevenue", { period }),
      value: formatOptionalMoney(revenue),
      detail: typeof kpi?.orderCount === "number" ? t("metrics.orderCount", { count: kpi.orderCount }) : t("metrics.noOrders"),
      icon: BanknotesIcon,
      tone: "text-admin-accent bg-admin-soft",
    },
    {
      id: "commission",
      label: t("metrics.commissionDue"),
      value: formatOptionalMoney(commission),
      detail: averageRate === null ? t("metrics.noRate") : t("metrics.rateDetail", { rate: averageRate }),
      icon: WalletIcon,
      tone: "text-admin-success bg-admin-success/10",
    },
    {
      id: "shop",
      label: t("metrics.salonShare"),
      value: formatOptionalMoney(salonShare),
      detail: t("metrics.period", { period }),
      icon: BuildingStorefrontIcon,
      tone: "text-admin-info bg-admin-info/10",
    },
    {
      id: "working",
      label: t("metrics.working"),
      value: source.length === 0 ? MISSING : `${workingCount} / ${source.length}`,
      detail: t("metrics.offCount", { count: source.length - workingCount }),
      icon: UserGroupIcon,
      tone: "text-admin-violet bg-admin-violet/10",
    },
  ] as const;

  return (
    <AdminPageLayout>
      <section aria-label={t("overviewRegion")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ id, label, value, detail, icon: Icon, tone }) => (
          <Card key={id} className="gap-0 rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
            <Card.Content className="flex flex-row items-start gap-3 p-4">
              <span className={`grid size-11 place-items-center rounded-lg ${tone}`}><Icon className="size-6" /></span>
              <div><p className="text-xs font-semibold">{label}</p><p className="mt-1 text-xl font-bold">{value}</p><p className="mt-2 text-xs text-admin-muted">{detail}</p></div>
            </Card.Content>
          </Card>
        ))}
      </section>
      <div className="mt-4 flex min-w-0 flex-col gap-3 border-b border-admin-border pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <Tabs selectedKey={filter} onSelectionChange={(key) => { setFilter(String(key) as StaffFilter); setPage(1); }} variant="secondary">
          <Tabs.ListContainer className="max-w-full overflow-x-auto">
            <Tabs.List aria-label={t("tabsLabel")}>
              <Tabs.Tab id="all">
                <AdminTabLabel>{t("tabs.all")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="working">
                <AdminTabLabel>{t("tabs.working")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="leave">
                <AdminTabLabel>{t("tabs.off")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
        {branchIds.length > 1 ? (
          <AdminSelectField
            label={t("branchFilter.label")}
            value={branchFilter}
            onChange={(value) => { setBranchFilter(value); setPage(1); }}
            options={branchFilterOptions}
          />
        ) : null}
        <AdminSearchField
          label={t("searchLabel")}
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(value) => { setQuery(value); setPage(1); }}
          className="min-h-11 w-full rounded-lg sm:w-72 lg:w-80"
        />
        </div>
        <Button
          variant="primary"
          className="rounded-lg"
          isDisabled={!(branchFilter || branchId) || !canWriteStaff}
          onPress={() => setIsCreateOpen(true)}
        >
          <PlusIcon className="size-4" />{t("add")}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {t("loadingFailed")}
        </p>
      ) : performance.error ? (
        <p role="alert" className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {t("performance.periodLoadFailed", { period, missing: MISSING })}
        </p>
      ) : null}
      <div className="mt-4 min-w-0">
        {isLoading ? (
          <p className="py-6 text-center text-xs text-admin-muted">{t("loading")}</p>
        ) : source.length === 0 ? (
          <Card className="rounded-lg border-admin-border bg-admin-surface shadow-none">
            <Card.Content className="p-12 text-center">
              <h2 className="font-bold">{t("emptyHeading")}</h2>
              <p className="mt-2 text-sm text-admin-muted">
                {error ? t("retry") : t("firstStaff")}
              </p>
            </Card.Content>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
              <Card.Content className="min-w-0 p-0"><StaffTable
                staff={pagedStaff}
                selectedId={selected?.id ?? null}
                onSelect={setSelectedId}
                canWrite={canWriteStaff}
                busyId={busyId}
                onEdit={(member) => setSelectedId(member.id)}
                onToggleActive={handleToggleActive}
                onDelete={canDeleteStaff ? setDeleting : undefined}
                sort={sort}
                onSortChange={(next) => { setSort(next); setPage(1); }}
              /></Card.Content>
            </Card>
            <div className="flex justify-end">
              <AdminPagination page={currentPage} pageCount={pageCount} onPageChange={setPage} />
            </div>
          </div>
        )}
      </div>
      {detailedStaff ? (
        <StaffDetailDrawer
          member={detailedStaff}
          branchId={detailedStaff.branchId}
          timeZone={branches.data?.items.find((branch) => branch.id === detailedStaff.branchId)?.timezone}
          period={period}
          members={visibleStaff}
          onSelect={setSelectedId}
          onClose={() => setSelectedId("")}
          onEdit={canWriteStaff ? () => setEditingId(detailedStaff.id) : undefined}
          onSkillsSaved={() => { void mutateStaff(); void staffDetail.mutate(); }}
        />
      ) : null}
      {canWriteStaff && isCreateOpen && (branchFilter || branchId) ? (
        <StaffCreateModal
          branchId={branchFilter || branchId!}
          branches={branches.data?.items ?? []}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => void mutateStaff()}
        />
      ) : null}
      {canWriteStaff && editing ? (
        <StaffEditModal
          member={editing}
          branches={branches.data?.items ?? []}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            // The roster carries the branch the table prints, and the member read is what the
            // detail panel renders. A transfer changes both, so both have to be refetched.
            void mutateStaff();
            void staffDetail.mutate();
          }}
        />
      ) : null}
      {deleting ? (
        <StaffDeleteModal
          member={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            if (selectedId === deleting.id) setSelectedId("");
            void mutateStaff();
          }}
          // Refused for history: hand over to the existing deactivate confirmation.
          onDeactivate={() => {
            setConfirmDeactivate(deleting);
            setDeleting(null);
          }}
        />
      ) : null}
      {confirmDeactivate ? (
        <Modal isOpen onOpenChange={(open) => { if (!open && busyId === null) setConfirmDeactivate(null); }}>
          <Modal.Backdrop>
            <Modal.Container size="sm" placement="center">
              <Modal.Dialog className="rounded-xl border border-admin-border bg-admin-surface">
                <Modal.Header className="border-b border-admin-border px-5 py-4">
                  <Modal.Heading className="text-base font-bold text-admin-ink">{t("actionDeactivate")}</Modal.Heading>
                </Modal.Header>
                <Modal.Body className="px-5 py-4 text-sm text-admin-ink">
                  {t("deactivateConfirm", { name: confirmDeactivate.name })}
                </Modal.Body>
                <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
                  <Button variant="ghost" className="rounded-lg" isDisabled={busyId !== null} onPress={() => setConfirmDeactivate(null)}>{t("create.cancel")}</Button>
                  <Button
                    variant="ghost"
                    className="rounded-lg bg-admin-danger text-white hover:bg-admin-danger/90"
                    isDisabled={busyId !== null}
                    onPress={() => void runToggleActive(confirmDeactivate, false)}
                  >
                    {busyId !== null ? t("compensation.saving") : t("actionDeactivate")}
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

export const meta = { world: "connected", domain: "admin-staff" } as const;
