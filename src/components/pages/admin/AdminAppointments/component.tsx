"use client";

import type { Translator } from "@/i18n/config";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminEmptySelection } from "@/components/blocks/admin/AdminEmptySelection";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import {
  ApiClientError,
  adminService,
  useAdminAppointment,
  useAdminCalendar,
  useAdminBranch,
  useAdminCustomers,
  useAdminCustomer,
  useAdminServices,
  useAdminServiceCategories,
  useAdminStaff,
  useAdminPermission,
  useBranch,
  type AdminAppointment as ServerAppointment,
  type AdminCustomer,
  type AdminServiceItem,
  type AdminStaffMember,
} from "@/service";
import {
  filterAppointments,
  eligibleStaffForServices,
  getAppointmentsInRange,
  getAppointmentSummary,
} from "./appointment-state";
import { AppointmentCalendar } from "./AppointmentCalendar";
import { getDayHourRange } from "./calendar-layout";
import { AppointmentDetailPanel } from "./AppointmentDetailPanel";
import { AssignStaffModal } from "./AssignStaffModal";
import { ActualServicesModal } from "./ActualServicesModal";
import { AttachPhotoModal } from "./AttachPhotoModal";
import { clockInTimeZone, isoDateInTimeZone, SALON_TIME_ZONE, todayAtSalon, zonedIso } from "@/lib/salon-date";
import { AppointmentFormModal } from "./AppointmentFormModal";
import { AppointmentList } from "./AppointmentList";
import { AppointmentSummary } from "./AppointmentSummary";
import { AppointmentToolbar } from "./AppointmentToolbar";
import { CancelAppointmentDialog } from "./CancelAppointmentDialog";
import {
  type Appointment,
  type AppointmentCustomer,
  type AppointmentDraft,
  type AppointmentLifecycleAction,
  type AppointmentService,
  type AppointmentStaff,
  type AppointmentStatusFilter,
  type AppointmentView,
} from "./data";
import {
  formatAppointmentDateLabel,
  getAppointmentViewRange,
  shiftAppointmentDate,
} from "./date-utils";
import {
  isCancellable,
  isReschedulable,
  isStaleAppointmentRefusal,
  lifecycleActionsFor,
  normalizeAppointmentStatus,
} from "./status";
import { bookedServices } from "./booked-services";

const lifecycleSuccessKeys: Record<AppointmentLifecycleAction, "checkInDone" | "serviceStarted" | "serviceCompleted" | "noShowDone"> = {
  "check-in": "checkInDone",
  "service-start": "serviceStarted",
  "service-complete": "serviceCompleted",
  "no-show": "noShowDone",
};

function toDatePart(iso: string, timeZone: string): string {
  try {
    return isoDateInTimeZone(new Date(iso), timeZone);
  } catch {
    return iso.slice(0, 10);
  }
}

function toTimePart(iso: string, timeZone: string): string {
  try {
    return clockInTimeZone(new Date(iso), timeZone);
  } catch {
    return iso.slice(11, 16);
  }
}



function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function resolveCustomer(customerId: string, byId: Map<string, AdminCustomer>, t: Translator): AppointmentCustomer {
  const server = byId.get(customerId);
  const name = server?.displayName ?? server?.name ?? t("fallback.customer");
  const segment = String(server?.segment ?? "").toUpperCase();
  return {
    id: customerId,
    name,
    initials: deriveInitials(name),
    phone: server?.phone ?? "",
    phoneVerified: server?.phoneVerified,
    birthday: server?.birthday ?? "",
    segment: segment === "NEW" ? "new" : segment === "LOYAL" ? "loyal" : "regular",
    preference: server?.preferenceSummary ?? "",
    visits: server?.visitCount ?? 0,
    totalSpend: server?.totalSpend ?? 0,
  };
}

function resolveService(
  serviceIds: ReadonlyArray<string>,
  byId: Map<string, AdminServiceItem>,
  t: Translator,
): AppointmentService {
  const first = serviceIds[0] ?? "unknown";
  const server = byId.get(first);
  if (serviceIds.length > 1) {
    return {
      id: first,
      name: t("fallback.multiService", { count: serviceIds.length }),
      durationMinutes: server?.durationMinutes ?? 60,
    };
  }
  return {
    id: first,
    name: server?.name ?? t("fallback.service"),
    durationMinutes: server?.durationMinutes ?? 60,
  };
}

function resolveStaff(staffId: string, byId: Map<string, AdminStaffMember>, t: Translator): AppointmentStaff {
  const server = byId.get(staffId);
  const name = server?.displayName ?? t("fallback.staff");
  return { id: staffId, name, initials: deriveInitials(name) };
}

/**
 * CLIENT-13: a technician may not read the branch's customer or staff lists (403 by design), so
 * the selected visit takes its names from its own detail read, which carries the checkout names.
 */
export function withCheckoutNames(appointment: Appointment, detail: ServerAppointment | undefined): Appointment {
  if (detail?.id !== appointment.id) return appointment;
  const customer = detail.checkoutCustomer;
  const staff = detail.checkoutStaff;
  return {
    ...appointment,
    customer: customer?.displayName && customer.id === appointment.customer.id
      ? { ...appointment.customer, name: customer.displayName, initials: deriveInitials(customer.displayName), phone: customer.phone }
      : appointment.customer,
    staff: staff?.displayName && staff.id === appointment.staff.id
      ? { ...appointment.staff, name: staff.displayName, initials: deriveInitials(staff.displayName) }
      : appointment.staff,
  };
}

/**
 * Server AdminAppointment carries ids + timestamps; the fixture Appointment
 * expects joined display shapes (customer / service / staff records) and
 * date / time split fields. Names come from parallel `useAdminCustomers` /
 * `useAdminStaff` / `useAdminServices` queries; unresolved ids use semantic
 * placeholders so a partial load never exposes database identifiers.
 */
function toFixtureAppointment(
  server: ServerAppointment,
  lookups: {
    readonly customers: Map<string, AdminCustomer>;
    readonly staff: Map<string, AdminStaffMember>;
    readonly services: Map<string, AdminServiceItem>;
  },
  t: Translator,
  timeZone: string,
): Appointment {
  return {
    id: server.id,
    date: toDatePart(server.startsAt, timeZone),
    endDate: toDatePart(server.endsAt, timeZone),
    startTime: toTimePart(server.startsAt, timeZone),
    endTime: toTimePart(server.endsAt, timeZone),
    customer: resolveCustomer(server.customerId, lookups.customers, t),
    ...bookedServices(server, lookups.services, t),
    staff: resolveStaff(server.staffId, lookups.staff, t),
    status: normalizeAppointmentStatus(server.status),
    note: server.note ?? "",
    serverStatus: server.status,
    version: server.version,
    startsAt: server.startsAt,
  };
}

export function AdminAppointmentsComponent({
  initialCreate = false,
  initialSelectedId,
  initialCustomerId,
}: Readonly<{
  initialCreate?: boolean;
  /** Deep-link target from dashboard drill-down. */
  initialSelectedId?: string;
  initialCustomerId?: string;
}>) {
  const t = useTranslations("admin.appointments");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const router = useRouter();
  const { branchId } = useAdminBranch();
  const { data: branch } = useBranch(branchId);
  const timeZone = branch?.timezone ?? SALON_TIME_ZONE;
  const canCreate = useAdminPermission("appointment.create.branch");
  const [prefillCustomerId, setPrefillCustomerId] = useState(initialCreate ? initialCustomerId : undefined);
  const canReschedule = useAdminPermission("appointment.reschedule.branch");
  const canCancel = useAdminPermission("appointment.cancel.branch");
  const canAssign = useAdminPermission("appointment.assign.branch");
  const canEditActualServices = useAdminPermission("catalog.write.branch", "catalog.write.all");
  const canAttachPhoto = useAdminPermission("appointment.media.write.assigned", "appointment.media.write.branch");
  const canMessage = useAdminPermission("message.read.assigned", "message.read.branch");
  const canTakePayment = useAdminPermission("payment.create.assigned", "payment.create.branch");
  const canLifecycle = {
    "check-in": useAdminPermission("appointment.checkin.branch"),
    "service-start": useAdminPermission("appointment.service.start.assigned", "appointment.service.start.branch"),
    "service-complete": useAdminPermission("appointment.service.finish.assigned", "appointment.service.finish.branch"),
    "no-show": useAdminPermission("appointment.noshow.branch"),
  } satisfies Record<AppointmentLifecycleAction, boolean>;
  const [selectedDate, setSelectedDate] = useState(todayAtSalon);
  const [view, setView] = useState<AppointmentView>("day");
  const viewRange = useMemo(
    () => getAppointmentViewRange(selectedDate, view),
    [selectedDate, view],
  );
  const calendarTo = shiftAppointmentDate(viewRange.end, "day", 1);
  const { data, isLoading, error, mutate: mutateAppointments } = useAdminCalendar(
    branchId,
    zonedIso(viewRange.start, "00:00", timeZone),
    zonedIso(calendarTo, "00:00", timeZone),
    view,
  );
  const deepLinkAppointment = useAdminAppointment(branchId, initialSelectedId ?? null);
  // Parallel joins: appointment rows arrive with ids; the name-resolvers
  // hand back their own lookup, and the adapter fills the joined record so
  // the detail panel reads real names instead of "Khách #xxxxx".
  // CLIENT-13: a technician has neither list (403 by design); the calendar's resources and the
  // detail read name their visits instead, as on the payments screen.
  const canReadCustomers = useAdminPermission("customer.read.branch");
  const canReadStaff = useAdminPermission("staff.read.branch");
  const { data: customersData, mutate: mutateCustomers } = useAdminCustomers(canReadCustomers ? branchId : null);
  // Exact branch-scoped lookup also resolves customers outside the first list page.
  const prefillCustomer = useAdminCustomer(branchId, canCreate && prefillCustomerId && !customersData?.items.some((c) => c.id === prefillCustomerId) ? prefillCustomerId : null);
  const customers = useMemo(() => {
    const rows = customersData?.items ?? [];
    return prefillCustomer.data && prefillCustomer.data.id === prefillCustomerId && !rows.some((c) => c.id === prefillCustomerId)
      ? [prefillCustomer.data, ...rows]
      : rows;
  }, [customersData, prefillCustomer.data, prefillCustomerId]);
  const customerPrefillMessage = prefillCustomerId && !customers.some((c) => c.id === prefillCustomerId)
    ? t(prefillCustomer.isLoading ? "form.customerPrefillLoading" : "form.customerPrefillUnavailable")
    : undefined;
  const { data: staffData } = useAdminStaff(undefined, canReadStaff);
  const { data: servicesData } = useAdminServices();
  const { data: categoriesData } = useAdminServiceCategories();
  const lookups = useMemo(() => ({
    customers: new Map(customers.map((c) => [c.id, c] as const)),
    staff: new Map([...(data?.resources ?? []), ...(staffData?.items ?? [])].map((s) => [s.id, s] as const)),
    services: new Map((servicesData?.items ?? []).map((s) => [s.id, s] as const)),
  }), [customers, data, staffData, servicesData]);
  // The API requires an active base service offered by this branch and a staff
  // member skilled in that service. Keep display lookups global for old rows.
  const formOptions = useMemo(() => {
    const staff = (staffData?.items ?? [])
      .filter((s) => s.active && s.branchId === branchId)
      .map((s) => ({ ...resolveStaff(s.id, lookups.staff, t), serviceIds: s.serviceIds, avatarUrl: s.avatarUrl }));
    const categoryIds = new Set((categoriesData?.items ?? [])
      .filter((c) => {
        const branches = c.branchIds ?? c.branchScope ?? [];
        return c.status === "ACTIVE" && (!branches.length || (branchId && branches.includes(branchId)));
      })
      .map((c) => c.id));
    return {
      customers: customers.map((c) => resolveCustomer(c.id, lookups.customers, t)),
      services: (servicesData?.items ?? [])
        .filter((s) => s.active && s.serviceType === "BASE" && s.categoryId && categoryIds.has(s.categoryId) && eligibleStaffForServices(staff, [s.id]).length)
        .map((s) => ({ ...resolveService([s.id], lookups.services, t), unitPrice: s.sale?.price ?? s.price, categoryId: s.categoryId ?? undefined, categoryName: s.categoryName ?? categoriesData?.items.find((category) => category.id === s.categoryId)?.name })),
      staff,
    };
  }, [branchId, customers, servicesData, staffData, categoriesData, lookups, t]);
  // The calendar opens on the salon's today. It used to open on
  // DEFAULT_APPOINTMENT_DATE — the date the demo fixtures were written for —
  // so the screen asked the API for 16/08/2026 and looked empty forever.
  const [status, setStatus] = useState<AppointmentStatusFilter>("all");
  // The visit someone clicked, linked to or just created, never one picked for them. It belongs to
  // the branch it was opened in; a link does not say which one.
  const [opened, setOpened] = useState<{ readonly id: string; readonly branchId?: string | null } | null>(initialSelectedId ? { id: initialSelectedId } : null);
  const selectedId = opened && (opened.branchId === undefined || opened.branchId === branchId) ? opened.id : null;
  const setSelectedId = (id: string) => setOpened({ id, branchId });
  // Deep-link: when the drill-down targets an appointment, jump the calendar
  // to its day so the detail panel resolves once the row loads. React 19
  // adjust-state-on-input pattern instead of useEffect + setState.
  const [drilldownConsumed, setDrilldownConsumed] = useState(false);
  if (initialSelectedId && !drilldownConsumed) {
    const row = data?.appointments.find((item) => item.id === initialSelectedId);
    const detail = deepLinkAppointment.data;
    const target = detail?.id === initialSelectedId && (!row || detail.version > row.version) ? detail : row;
    if (target) {
      setDrilldownConsumed(true);
      setSelectedDate(toDatePart(target.startsAt, timeZone));
    }
  }
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(() => initialCreate ? "create" : null);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const selectedPhotoDetail = useAdminAppointment(branchId, selectedId);
  const detail = selectedPhotoDetail.data?.id === selectedId ? selectedPhotoDetail.data : undefined;
  // Resolve the selected version before filtering by day/status or computing totals.
  const appointments = useMemo(() => (data?.appointments ?? []).map((row) => {
    const latest = detail?.id === row.id && detail.version > row.version ? detail : row;
    return withCheckoutNames(toFixtureAppointment(latest, lookups, t, timeZone), detail);
  }), [data, detail, lookups, t, timeZone]);
  const visibleDayAppointments = useMemo(
    () => filterAppointments(appointments, { date: selectedDate, status }),
    [appointments, selectedDate, status],
  );
  const visibleCalendarAppointments = useMemo(() => {
    const inRange = getAppointmentsInRange(appointments, viewRange.start, viewRange.end);
    return status === "all" ? inRange : inRange.filter((appointment) => appointment.status === status);
  }, [appointments, status, viewRange]);
  // A visit that left the calendar's range stays open from its own detail read, so an open dialog
  // keeps acting on it instead of on a neighbour.
  const selectedAppointment = appointments.find((row) => row.id === selectedId)
    ?? (detail ? withCheckoutNames(toFixtureAppointment(detail, lookups, t, timeZone), detail) : null);
  const reloadSelected = () => { void selectedPhotoDetail.mutate(); void mutateAppointments(); };
  const dayAppointments = useMemo(
    () => filterAppointments(appointments, { date: selectedDate, status: "all" }),
    [appointments, selectedDate],
  );
  const summary = useMemo(() => getAppointmentSummary(dayAppointments), [dayAppointments]);
  const dayRange = useMemo(() => getDayHourRange(dayAppointments, branch), [dayAppointments, branch]);

  function moveDate(direction: -1 | 1) {
    setSelectedDate((date) => shiftAppointmentDate(date, view, direction));
  }

  // Read and write appointment wall-clock values in the selected branch's zone.
  const toIso = (date: string, time: string): string => zonedIso(date, time, timeZone);

  async function saveAppointment(draft: AppointmentDraft) {
    if (!branchId) throw new Error(t("error.branchRequired"));
    if (formMode === "edit" && selectedAppointment?.version !== undefined) {
      await adminService.rescheduleAppointment(
        branchId,
        selectedAppointment.id,
        {
          startsAt: toIso(draft.date, draft.startTime),
          staffId: draft.staff.id,
        },
        selectedAppointment.version,
      ).catch((thrown: unknown) => {
        if (isStaleAppointmentRefusal(thrown)) reloadSelected();
        throw thrown;
      });
      await selectedPhotoDetail.mutate();
      setSelectedDate(draft.date);
    } else if (formMode === "create") {
      const created = await adminService.createAppointment(branchId, {
        customerId: draft.customer.id,
        staffId: draft.staff.id,
        serviceIds: [draft.service.id, ...(draft.addonIds ?? [])],
        startsAt: toIso(draft.date, draft.startTime),
        note: draft.note,
      });
      setSelectedId(created.id);
      setSelectedDate(draft.date);
    } else {
      throw new Error(t("error.notLoaded"));
    }
    notifySuccess(formMode === "edit" ? tc("appointmentUpdated") : tc("appointmentCreated"));
    await mutateAppointments();
    setFormMode(null);
    setPrefillCustomerId(undefined);
  }

  // Server-side lifecycle transitions the detail panel exposes. Each call
  // maps directly onto one canonical admin operation; success revalidates
  // the appointment list so the row's `serverStatus` (and any BE-computed
  // fields) refreshes.
  const [lifecyclePending, setLifecyclePending] = useState<AppointmentLifecycleAction | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  async function runLifecycle(
    action: AppointmentLifecycleAction,
    appointmentId: string,
    version: number | undefined,
  ) {
    if (!branchId) return;
    setLifecyclePending(action);
    setLifecycleError(null);
    try {
      if (action === "check-in") {
        await adminService.checkInAppointment(branchId, appointmentId, version);
      } else if (action === "service-start") {
        await adminService.startAppointmentService(branchId, appointmentId, version);
      } else if (action === "service-complete") {
        await adminService.completeAppointmentService(branchId, appointmentId, {}, version);
      } else {
        await adminService.markAppointmentNoShow(branchId, appointmentId, version);
      }
      // Checkout shares this detail cache; refresh it before enabling Take payment.
      await selectedPhotoDetail.mutate();
      notifySuccess(tc(lifecycleSuccessKeys[action]));
      void mutateAppointments();
    } catch (thrown) {
      setLifecycleError(explain(thrown, t("error.lifecycle")));
      // Changed on another device: reload so the panel offers what the status allows now.
      if (isStaleAppointmentRefusal(thrown)) reloadSelected();
    } finally {
      setLifecyclePending(null);
    }
  }

  // Assignment modal state. Only opens for server-backed rows because the
  // allocation-candidates endpoint is keyed on a persisted appointment id.
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  async function confirmAssign(staffId: string, note: string) {
    if (!branchId || !selectedAppointment) return;
    setAssignSubmitting(true);
    setAssignError(null);
    try {
      await adminService.assignAppointment(
        branchId,
        selectedAppointment.id,
        note ? { staffId, note } : { staffId },
        selectedAppointment.version,
      );
      await selectedPhotoDetail.mutate();
      notifySuccess(tc("staffAssigned"));
      setIsAssignOpen(false);
      void mutateAppointments();
    } catch (thrown) {
      if (thrown instanceof ApiClientError && thrown.code === "INVALID_APPOINTMENT_TRANSITION") {
        // The visit finished, was cancelled or expired elsewhere: reload so the panel shows its status.
        setAssignError(t("error.assignClosed"));
        reloadSelected();
        return;
      }
      setAssignError(explain(thrown, t("error.assign")));
      if (isStaleAppointmentRefusal(thrown)) reloadSelected();
    } finally {
      setAssignSubmitting(false);
    }
  }

  // Actual-services modal state. Uses the appointment.version for If-Match
  // so a concurrent lifecycle transition doesn't silently overwrite the
  // planner's edit.
  const [isActualOpen, setIsActualOpen] = useState(false);
  const [actualSubmitting, setActualSubmitting] = useState(false);
  const [actualError, setActualError] = useState<string | null>(null);
  async function confirmActualServices(serviceIds: ReadonlyArray<string>) {
    if (!branchId || !selectedAppointment) return;
    setActualSubmitting(true);
    setActualError(null);
    try {
      await adminService.setAppointmentActualServices(
        branchId,
        selectedAppointment.id,
        { serviceIds: [...serviceIds] },
        selectedAppointment.version,
      );
      notifySuccess(tc("actualServicesUpdated"));
      setIsActualOpen(false);
      reloadSelected();
    } catch (thrown) {
      setActualError(explain(thrown, t("error.actualServices")));
      if (isStaleAppointmentRefusal(thrown)) reloadSelected();
    } finally {
      setActualSubmitting(false);
    }
  }

  // Attach-photo modal state. Version is not sent on POST photos; the
  // endpoint appends, not updates.
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const [photoSubmitting, setPhotoSubmitting] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  async function confirmAttachPhoto(input: { mediaId: string; kind?: string; note?: string }) {
    if (!branchId || !selectedAppointment) return;
    setPhotoSubmitting(true);
    setPhotoError(null);
    try {
      await adminService.attachAppointmentPhoto(branchId, selectedAppointment.id, input);
      notifySuccess(tc("photoAttached"));
      setIsPhotoOpen(false);
      void selectedPhotoDetail.mutate();
      void mutateAppointments();
    } catch (thrown) {
      setPhotoError(explain(thrown, t("error.photo")));
    } finally {
      setPhotoSubmitting(false);
    }
  }

  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  async function confirmCancel() {
    if (!branchId || !selectedAppointment || selectedAppointment.version === undefined) return;
    setCancelPending(true);
    setCancelError(null);
    try {
      await adminService.cancelAppointment(
        branchId,
        selectedAppointment.id,
        { reasonCode: "ADMIN_CALENDAR_CANCEL" },
        selectedAppointment.version,
      );
      notifySuccess(tc("appointmentCancelled"));
      void selectedPhotoDetail.mutate();
      await mutateAppointments();
      setIsCancelOpen(false);
    } catch (thrown) {
      setCancelError(explain(thrown, t("error.cancel")));
      if (isStaleAppointmentRefusal(thrown)) reloadSelected();
    } finally {
      setCancelPending(false);
    }
  }

  return (
    <AdminPageLayout>
      {isLoading && !data ? (
        <p className="mb-2 text-xs text-admin-muted">{t("loading")}</p>
      ) : error && !data ? (
        <p className="mb-2 text-xs text-admin-danger">{t("loadFailed")}</p>
      ) : null}
      <AppointmentToolbar
        dateLabel={formatAppointmentDateLabel(selectedDate, view, t)}
        selectedDate={selectedDate}
        today={todayAtSalon(timeZone)}
        onDateSelect={setSelectedDate}
        view={view}
        status={status}
        onPrevious={() => moveDate(-1)}
        onNext={() => moveDate(1)}
        onToday={() => setSelectedDate(todayAtSalon(timeZone))}
        onViewChange={setView}
        onStatusChange={setStatus}
        onCreate={canCreate ? () => setFormMode("create") : undefined}
      />

      <div className="grid min-w-0 gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)_19rem]">
        <section className="min-w-0" aria-label={t("regionList")}>
          <AppointmentList appointments={visibleDayAppointments} selectedId={selectedAppointment?.id ?? null} onSelect={setSelectedId} />
          <AppointmentSummary summary={summary} />
        </section>

        <AppointmentCalendar
          dayRange={dayRange}
          view={view}
          appointments={visibleCalendarAppointments}
          selectedDate={selectedDate}
          selectedId={selectedAppointment?.id ?? null}
          onSelect={setSelectedId}
        />

        <aside className="lg:col-span-2 xl:col-span-1" aria-label={t("regionDetail")}>
          {selectedAppointment ? (
            <AppointmentDetailPanel
              photos={selectedPhotoDetail.data?.id === selectedAppointment.id ? selectedPhotoDetail.data.photos : undefined}
              appointment={selectedAppointment}
              lifecycleActions={lifecycleActionsFor(selectedAppointment.serverStatus, selectedAppointment.startsAt, new Date()).filter((action) => canLifecycle[action])}
              lifecyclePending={lifecyclePending}
              lifecycleError={lifecycleError}
              onLifecycle={(action) =>
                runLifecycle(action, selectedAppointment.id, selectedAppointment.version)
              }
              onEdit={canReschedule && isReschedulable(selectedAppointment.serverStatus) ? () => setFormMode("edit") : undefined}
              onCancel={canCancel && isCancellable(selectedAppointment.serverStatus) ? () => { setCancelError(null); setIsCancelOpen(true); } : undefined}
              onMessage={canMessage ? () => router.push("/admin/messages") : undefined}
              onPayment={canTakePayment ? () => router.push(`/admin/payments?appointmentId=${encodeURIComponent(selectedAppointment.id)}`) : undefined}
              onAssignStaff={
                canAssign && selectedAppointment.version !== undefined
                  ? () => {
                      setAssignError(null);
                      setIsAssignOpen(true);
                    }
                  : undefined
              }
              onEditActualServices={
                canEditActualServices && selectedAppointment.version !== undefined
                  ? () => {
                      setActualError(null);
                      setIsActualOpen(true);
                    }
                  : undefined
              }
              onAttachPhoto={
                canAttachPhoto && selectedAppointment.version !== undefined
                  ? () => {
                      setPhotoError(null);
                      setIsPhotoOpen(true);
                    }
                  : undefined
              }
            />
          ) : (
            <AdminEmptySelection title={t("emptyTitle")} description={t("emptyDescription")} />
          )}
        </aside>
      </div>

      {formMode && ((formMode === "create" && canCreate) || (formMode === "edit" && canReschedule && selectedAppointment)) ? (
        <AppointmentFormModal
          key={formMode === "edit" ? `edit-${branchId}-${selectedAppointment?.id}` : `${formMode}-${branchId}-${selectedAppointment?.id ?? "new"}-${selectedDate}-${prefillCustomerId ?? ""}-${Boolean(customerPrefillMessage)}-${formOptions.customers[0]?.id ?? "loading"}-${formOptions.services[0]?.id ?? "loading"}-${formOptions.staff[0]?.id ?? "loading"}`}
          appointment={formMode === "edit" ? selectedAppointment : null}
          appointments={appointments}
          defaultDate={selectedDate}
          timeZone={timeZone}
          openingHours={branch}
          branchId={branchId}
          options={formOptions}
          initialCustomerId={formMode === "create" ? prefillCustomerId : undefined}
          customerPrefillMessage={formMode === "create" ? customerPrefillMessage : undefined}
          onClose={() => { setFormMode(null); setPrefillCustomerId(undefined); }}
          onSubmit={saveAppointment}
          onCustomerConfirmed={() => { void mutateCustomers(); void prefillCustomer.mutate(); }}
        />
      ) : null}
      {canCancel && isCancelOpen && selectedAppointment ? (
        <CancelAppointmentDialog appointment={selectedAppointment} onClose={() => setIsCancelOpen(false)} onConfirm={confirmCancel} pending={cancelPending} error={cancelError} />
      ) : null}
      {canAssign && isAssignOpen && selectedAppointment ? (
        <AssignStaffModal
          branchId={branchId}
          appointment={selectedAppointment}
          onClose={() => setIsAssignOpen(false)}
          onConfirm={confirmAssign}
          submitting={assignSubmitting}
          error={assignError}
        />
      ) : null}
      {canEditActualServices && isActualOpen && selectedAppointment && branchId ? (
        <ActualServicesModal
          branchId={branchId}
          appointment={selectedAppointment}
          onClose={() => setIsActualOpen(false)}
          onConfirm={confirmActualServices}
          submitting={actualSubmitting}
          error={actualError}
        />
      ) : null}
      {canAttachPhoto && isPhotoOpen && selectedAppointment ? (
        <AttachPhotoModal
          appointment={selectedAppointment}
          onClose={() => setIsPhotoOpen(false)}
          onConfirm={confirmAttachPhoto}
          submitting={photoSubmitting}
          error={photoError}
        />
      ) : null}
    </AdminPageLayout>
  );
}

export const meta = { world: "connected", domain: "admin-appointments" } as const;
