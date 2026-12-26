"use client";

import { useTranslations } from "next-intl";
import { PlusIcon } from "@heroicons/react/24/outline";
import { Button, Card, Tabs } from "@heroui/react";
import { useMemo, useState } from "react";
import { AdminPagination } from "@/components/blocks/admin/AdminPagination";
import { AdminEmptySelection } from "@/components/blocks/admin/AdminEmptySelection";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { AdminSearchField } from "@/components/blocks/admin/AdminSearchField";
import { AdminSplitLayout } from "@/components/blocks/admin/AdminSplitLayout";
import { AdminTemporaryPasswordModal } from "@/components/blocks/admin/AdminTemporaryPasswordModal";
import { AdminTabLabel } from "@/components/blocks/admin/AdminTabLabel";
import { resolveSelection } from "@/lib/admin-selection";
import { notifySuccess } from "@/lib/app-toast";
import { adminService, useAdminBranch, useAdminBranchDetail, useAdminCustomer, useAdminCustomers, useAdminPermission, type AdminCustomer } from "@/service";
import { CustomerCreateModal } from "./CustomerCreateModal";
import { CustomerDetailPanel } from "./CustomerDetailPanel";
import { CustomerEditModal } from "./CustomerEditModal";
import { CustomerTable } from "./CustomerTable";
import { customerSegmentFilter, type Customer, type CustomerSegment } from "./data";

type CustomerFilter = "all" | CustomerSegment;

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

/**
 * Server row → the shape this screen renders. The API only exposes a small
 * typed head (`id`, `displayName`, `phone`, `status`, …); the richer display
 * fields (spend, points, birthday) are read best-effort through the
 * `[field: string]: unknown` escape and fall back to blank rather than to an
 * invented value.
 */
// The fallback name is threaded in: this runs inside a useMemo, outside the component.
export function toCustomerRow(
  server: AdminCustomer,
  unnamed: string,
  fallback?: Customer,
): Customer {
  const name = server.displayName ?? server.name ?? unnamed;
  const record = server as unknown as Record<string, unknown>;
  const readNumber = (key: string, fallbackValue = 0): number => {
    const value = record[key];
    return typeof value === "number" ? value : fallbackValue;
  };
  const readString = (key: string, fallbackValue = ""): string => {
    const value = record[key];
    return typeof value === "string" ? value : fallbackValue;
  };
  const rawSegment = readString("segment").toUpperCase();
  const rawRank = readString("membershipTier").toUpperCase();
  return {
    id: server.id,
    name,
    initials: deriveInitials(name),
    phone: server.phone ?? fallback?.phone ?? "",
    phoneVerified: server.phoneVerified,
    birthday: readString("birthday", fallback?.birthday),
    handle: readString("handle", fallback?.handle),
    preference: readString("preferenceSummary", fallback?.preference),
    lastVisit: readString("lastVisitAt", fallback?.lastVisit),
    totalSpend: readNumber("totalSpend", fallback?.totalSpend),
    points: readNumber("pointBalance", fallback?.points),
    visits: readNumber("visitCount", fallback?.visits),
    segment:
      rawSegment === "NEW"
        ? "new"
        : rawSegment === "LOYAL"
          ? "loyal"
          : rawSegment
            ? "regular"
            : fallback?.segment ?? "regular",
    rank: rawRank ? rawRank.toLowerCase() : fallback?.rank ?? "none",
    note: readString("note", fallback?.note),
    version: server.version,
    locale: server.locale ?? fallback?.locale,
    status: server.status ?? fallback?.status,
  };
}

const pageSize = 8;

export function AdminCustomersComponent() {
  const t = useTranslations("admin.customers");
  const tc = useTranslations("admin.common");
  const { branchId } = useAdminBranch();
  const canReadBranch = useAdminPermission("branch.read.branch", "branch.read.all");
  const branch = useAdminBranchDetail(canReadBranch ? branchId : null);
  const canWriteCustomer = useAdminPermission("customer.update.branch");
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [query, setQuery] = useState("");
  const { data, isLoading, error, mutate: mutateCustomers } = useAdminCustomers(branchId, {
    q: query.trim() || undefined,
    segment: customerSegmentFilter(filter),
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // The customer as they were when the form opened: the save goes to them, whatever the list does.
  const [editing, setEditing] = useState<Customer | null>(null);
  const [resetting, setResetting] = useState<Customer | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  // No fixture fallback: with no branch, an in-flight request or a failed one
  // the list stays empty and the screen says so. A sample roster that looks
  // exactly like a real one is worse than an error message.
  const source = useMemo<ReadonlyArray<Customer>>(
    () => (data?.items ?? []).map((row) => toCustomerRow(row, t("unnamed"))),
    [data, t],
  );

  const [opened, setOpened] = useState<{ readonly branchId: string | null; readonly customer: Customer } | null>(null);
  const [page, setPage] = useState(1);
  const filteredCustomers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    return source.filter((customer) => (filter === "all" || customer.segment === filter) && (!normalizedQuery || `${customer.name} ${customer.phone}`.toLocaleLowerCase("vi").includes(normalizedQuery)));
  }, [source, filter, query]);
  // The footer used to print `pageInfo.limit` as if it were the customer count
  // and render three hardcoded page buttons with no handler, so a branch with
  // two customers advertised twenty across three dead pages.
  const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleCustomers = filteredCustomers.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstShown = filteredCustomers.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const hasActiveFilter = query.trim() !== "" || filter !== "all";
  const selectedCustomer = resolveSelection(source, opened?.branchId === branchId ? opened.customer : null);
  const customerDetail = useAdminCustomer(branchId, selectedCustomer?.id ?? null);
  // The detail endpoint intentionally returns only account fields, while the list
  // carries segment/visit/spend summaries. Preserve those summaries instead of
  // turning every selected customer into the default "regular" segment.
  const detailedCustomer = customerDetail.data
    ? toCustomerRow(customerDetail.data, t("unnamed"), selectedCustomer ?? undefined)
    : selectedCustomer;

  return (
    <AdminPageLayout>
      <div className="mb-4 flex min-w-0 flex-col gap-3 border-b border-admin-border pb-3 xl:flex-row xl:items-end xl:justify-between">
        {/*
          min-w-0 is what makes the tabs' own overflow-x-auto work. Without it
          the tab strip is a flex item at min-width:auto, so it claims its full
          585px and never scrolls; the row then needs 1029px of the 973px it
          has, and the 56px it is short come off the right-hand end — the
          "Thêm khách hàng" button, cut in half, with the whole page scrolling
          sideways behind it.
        */}
        <Tabs className="min-w-0" selectedKey={filter} onSelectionChange={(key) => setFilter(String(key) as CustomerFilter)} variant="secondary">
          <Tabs.ListContainer className="max-w-full overflow-x-auto">
            <Tabs.List aria-label={t("tabsLabel")}>
              <Tabs.Tab id="all">
                <AdminTabLabel count={source.length}>{t("segment.all")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="loyal">
                <AdminTabLabel count={source.filter((c) => c.segment === "loyal").length}>{t("segment.loyal")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="new">
                <AdminTabLabel count={source.filter((c) => c.segment === "new").length}>{t("segment.new")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="regular">
                <AdminTabLabel>{t("segment.longTerm")}</AdminTabLabel>
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
        {/* shrink-0: when the row runs short the tabs give way, not the search
            box and the button. A tab strip that scrolls still works; a button
            sliced down the middle does not. */}
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          {/* "Bộ lọc" was a button with no handler. The tabs above already filter by
              segment and the search box filters by name and phone; there was no third
              dimension for it to open, so it only ever looked like a control. */}
          <AdminSearchField label={t("searchLabel")} placeholder={t("searchPlaceholder")} value={query} onChange={setQuery} />
          <Button
            variant="primary"
            className="rounded-lg"
            isDisabled={!branchId || !canWriteCustomer}
            onPress={() => setIsCreateOpen(true)}
          >
            <PlusIcon className="size-4" />{t("add")}
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {t("loadFailed")}
        </p>
      ) : null}
      {isLoading ? (
        <p className="py-6 text-center text-xs text-admin-muted">{t("loading")}</p>
      ) : source.length === 0 ? (
        <Card className="rounded-lg border-admin-border bg-admin-surface shadow-none">
          <Card.Content className="p-12 text-center">
            <h2 className="font-bold">{t(hasActiveFilter ? "noSelectionTitle" : "emptyHeading")}</h2>
            <p className="mt-2 text-sm text-admin-muted">
              {error
                ? t("retry")
                : hasActiveFilter
                  ? t("noSelectionDescription")
                  : branchId
                  ? t("firstCustomer")
                  : t("pickBranch")}
            </p>
          </Card.Content>
        </Card>
      ) : (
        <AdminSplitLayout
          aside={
            detailedCustomer ? (
              // Keyed so a half-written note or point adjustment never carries over to the next customer.
              <CustomerDetailPanel
                key={detailedCustomer.id}
                customer={detailedCustomer}
                branchId={branchId}
                onEdit={
                  canWriteCustomer && branchId && detailedCustomer.version !== undefined
                    ? () => {
                        setEditError(null);
                        setEditing(detailedCustomer);
                      }
                    : undefined
                }
                onResetPassword={canWriteCustomer && branchId ? () => setResetting(detailedCustomer) : undefined}
              />
            ) : (
              <AdminEmptySelection
                title={t("pickTitle")}
                description={t("pickDescription")}
              />
            )
          }
        >
          <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
            <Card.Content className="min-w-0 p-0"><CustomerTable
              customers={visibleCustomers}
              timeZone={branch.data?.timezone}
              selectedId={selectedCustomer?.id ?? null}
              onSelect={(id) => {
                const customer = source.find((row) => row.id === id);
                if (customer) setOpened({ branchId, customer });
              }}
            /></Card.Content>
            <Card.Footer className="flex items-center justify-between border-t border-admin-border px-4 py-3 text-xs text-admin-muted"><span>{t("pagination", { first: firstShown, last: firstShown === 0 ? 0 : firstShown + visibleCustomers.length - 1, total: filteredCustomers.length })}</span><AdminPagination page={currentPage} pageCount={pageCount} onPageChange={setPage} /></Card.Footer>
          </Card>
        </AdminSplitLayout>
      )}
      {canWriteCustomer && isCreateOpen && branchId ? (
        <CustomerCreateModal
          branchId={branchId}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => void mutateCustomers()}
        />
      ) : null}
      {canWriteCustomer && resetting && branchId ? (
        <AdminTemporaryPasswordModal
          name={resetting.name}
          issue={(input) => adminService.resetCustomerPassword(branchId, resetting.id, input)}
          onClose={() => { setResetting(null); void customerDetail.mutate(); void mutateCustomers(); }}
        />
      ) : null}
      {canWriteCustomer && editing && branchId ? (
        <CustomerEditModal
          customer={editing}
          submitting={editSubmitting}
          error={editError}
          onClose={() => setEditing(null)}
          onConfirm={async (patch) => {
            setEditSubmitting(true);
            setEditError(null);
            try {
              const updated = await adminService.updateCustomer(
                branchId,
                editing.id,
                patch,
                editing.version,
              );
              await customerDetail.mutate(updated, { revalidate: false });
              notifySuccess(tc("customerUpdated"));
              setEditing(null);
              void mutateCustomers();
            } catch (thrown) {
              setEditError(
                thrown instanceof Error ? thrown.message : t("saveFailed"),
              );
            } finally {
              setEditSubmitting(false);
            }
          }}
        />
      ) : null}
    </AdminPageLayout>
  );
}

export const meta = { world: "connected", domain: "admin-customers" } as const;
