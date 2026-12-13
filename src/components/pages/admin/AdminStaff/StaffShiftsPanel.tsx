"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarDaysIcon, PencilSquareIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { Button, Chip, Modal } from "@heroui/react";
import { useMemo, useState } from "react";
import { todayAtSalon } from "@/lib/salon-date";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { AdminDateField } from "@/components/blocks/admin/AdminDateField";
import { AdminTimeField } from "@/components/blocks/admin/AdminTimeField";
import {
  adminService,
  ApiClientError,
  useAdminPermission,
  useAdminLeaveRequests,
  useAdminStaffShifts,
  type AdminStaffShift,
} from "@/service";
import {
  createShiftsInOrder,
  expandShiftDates,
  MAX_SHIFT_DAYS,
  monthRange,
  nextMonthRange,
  SHIFT_OVERLAP_CODE,
  weekRange,
} from "./shift-dates";
import { ShiftDayCalendar } from "./ShiftDayCalendar";
import { ShiftMonthCalendar } from "./ShiftMonthCalendar";
import { LeaveResolutionDialog } from "./LeaveResolutionDialog";
import { RefusedBookingLinks } from "./RefusedBookingLinks";
import { LEAVE_NEEDS_RESOLUTION_CODE, refusedBookings, SHIFT_HAS_APPOINTMENTS_CODE } from "./shift-refusals";

/**
 * Splits a stored `YYYY-MM-DD` into the two things a roster is read by: the weekday and the
 * day of the month. Parsed at midday UTC on purpose — a bare date read as an instant lands on
 * the previous day in any timezone behind UTC, which would label every shift a day early.
 */
function shiftDay(localDate: string, locale: string): { weekday: string; day: string; month: string } {
  const [year, month, day] = localDate.split("-").map(Number);
  const at = new Date(Date.UTC(year, month - 1, day, 12));
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(at);
  return { weekday: format({ weekday: "short" }), day: String(day), month: format({ month: "short" }) };
}

/** The shift endpoint only accepts quarter-hour boundaries. */
export function isQuarterHour(time: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  return match !== null && Number(match[2]) % 15 === 0;
}

export function StaffShiftsPanel({
  branchId,
  staffId,
}: Readonly<{ branchId: string; staffId: string }>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const locale = useLocale();
  const canWriteSchedule = useAdminPermission("staff.schedule.write.branch");
  const canRequestLeave = useAdminPermission("staff.schedule.request.own");
  const canApproveLeave = useAdminPermission("staff.schedule.approve.branch");
  const approvalLabel = (code: string) =>
    t.has(`shifts.approval.${code}`) ? t(`shifts.approval.${code}`) : code;
  const requestStatusLabel = (code: string) =>
    t.has(`shifts.requestStatus.${code}`) ? t(`shifts.requestStatus.${code}`) : code;
  // CLIENT-10 (C2): this technician's shifts from the branch's today on, oldest first, so the
  // roster shows what is coming rather than the branch's first page of history.
  const shifts = useAdminStaffShifts(branchId, { staffId });
  const leaveRequests = useAdminLeaveRequests(branchId);
  const staffShifts = useMemo(
    () => ((shifts.data?.items ?? []) as AdminStaffShift[]).filter((shift) => shift.staffId === staffId),
    [shifts.data, staffId],
  );
  const takenDates = useMemo(
    () => new Set(staffShifts.filter((shift) => shift.type !== "LEAVE" && shift.approvalStatus === "APPROVED").map((shift) => shift.localDate)),
    [staffShifts],
  );

  const [openMode, setOpenMode] = useState<"shift" | "leave" | null>(null);
  const [decisionPending, setDecisionPending] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ shift: AdminStaffShift; mode: "edit" | "delete" } | null>(null);
  const [resolving, setResolving] = useState<{ requestId: string; affected: number } | null>(null);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const today = todayAtSalon();
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [initialDate, setInitialDate] = useState<string | undefined>();
  const [selectedShift, setSelectedShift] = useState<AdminStaffShift | null>(null);
  const staffLeaveRequests = (leaveRequests.data?.items ?? []).filter((request) => request.staffId === staffId);
  // Only requests still awaiting a decision are worth counting in the heading: a badge that
  // also counts settled ones stops meaning "there is something to do here".
  const pendingCount = staffLeaveRequests.filter((request) => request.status === "PENDING").length;

  async function decide(requestId: string, decision: "APPROVE" | "REJECT") {
    setDecisionPending(requestId);
    setDecisionError(null);
    try {
      // C4 / CLIENT-9: approve asks plainly first. Leave that overlaps bookings is refused with
      // them named (expected, so no error toast), and the manager then reassigns or cancels them.
      await adminService.decideLeaveRequest(branchId, requestId, { decision }, undefined, [LEAVE_NEEDS_RESOLUTION_CODE]);
      notifySuccess(decision === "APPROVE" ? tc("leaveApproved") : tc("leaveRejected"));
      await Promise.all([leaveRequests.mutate(), shifts.mutate()]);
    } catch (thrown) {
      const affected = refusedBookings(thrown, LEAVE_NEEDS_RESOLUTION_CODE);
      if (affected !== null) setResolving({ requestId, affected: affected.length });
      else setDecisionError(explain(thrown, t("shifts.decisionFailed")));
    } finally {
      setDecisionPending(null);
    }
  }

  return (
    <section aria-labelledby="staff-shifts-heading" className="space-y-4">
      {/* Wraps rather than squeezes: the title is four words and carries two text buttons, so on
          a half-width card they used to collide and break the heading over two lines. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id="staff-shifts-heading" className="min-w-0 text-base font-bold text-admin-ink">{t("shifts.heading")}</h3>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="ghost" className="max-md:min-h-11" isDisabled={!canWriteSchedule} onPress={() => { setInitialDate(undefined); setOpenMode("shift"); }}>
            <PlusIcon className="size-4" />{t("shifts.addShift")}
          </Button>
          <Button size="sm" variant="ghost" className="max-md:min-h-11" isDisabled={!canRequestLeave} onPress={() => { setInitialDate(undefined); setOpenMode("leave"); }}>
            <CalendarDaysIcon className="size-4" />{t("shifts.requestLeave")}
          </Button>
        </div>
      </div>

      {/* Two different jobs share this card — a roster, and decisions waiting on the manager — so
          a rule separates them, and the count says whether the second one needs attention. */}
      <div className="space-y-3 border-t border-admin-border pt-4">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-admin-ink">
          {t("shifts.requestsHeading")}
          {pendingCount !== 0 ? (
            <Chip size="sm" variant="soft" color="warning">
              <Chip.Label>{pendingCount}</Chip.Label>
            </Chip>
          ) : null}
        </h4>
        {staffLeaveRequests.length === 0 ? (
          <p className="text-sm text-admin-muted">{t("shifts.noRequests")}</p>
        ) : (
          <ul className="space-y-2">
            {staffLeaveRequests.map((request) => (
              <li
                key={request.id}
                className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 text-sm ${request.status === "PENDING" ? "border-admin-accent/40 bg-admin-soft" : "border-admin-border"}`}
              >
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums text-admin-ink">{request.from?.split("-").reverse().join("/")} → {request.to?.split("-").reverse().join("/")}</p>
                  <p className="mt-0.5 text-admin-muted">{request.reason || t("shifts.noReason")} · {requestStatusLabel(request.status)}</p>
                </div>
                {canApproveLeave && request.status === "PENDING" ? (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="primary" className="max-md:min-h-11" isDisabled={decisionPending === request.id} onPress={() => void decide(request.id, "APPROVE")}>{t("shifts.approve")}</Button>
                    <Button size="sm" variant="outline" className="max-md:min-h-11" isDisabled={decisionPending === request.id} onPress={() => void decide(request.id, "REJECT")}>{t("shifts.reject")}</Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {decisionError ? <p role="alert" className="text-sm text-admin-danger">{decisionError}</p> : null}
      </div>

      <div role="group" aria-label={t("shifts.calendar.viewLabel")} className="flex w-fit gap-1 rounded-lg border border-admin-border p-1">
        <Button size="sm" variant={view === "calendar" ? "primary" : "ghost"} className="max-md:min-h-11" aria-pressed={view === "calendar"} onPress={() => setView("calendar")}>
          {t("shifts.calendar.viewCalendar")}
        </Button>
        <Button size="sm" variant={view === "list" ? "primary" : "ghost"} className="max-md:min-h-11" aria-pressed={view === "list"} onPress={() => setView("list")}>
          {t("shifts.calendar.viewList")}
        </Button>
      </div>

      {/* The drawer body is the only scroller: the roster grows with its rows instead of sitting
          in a short inner scroll box. */}
      {shifts.isLoading ? (
        <p className="text-sm text-admin-muted">{t("shifts.loading")}</p>
      ) : shifts.error ? (
        <p role="alert" className="text-sm text-admin-danger">{t("shifts.loadFailed")}</p>
      ) : view === "calendar" ? (
        <ShiftMonthCalendar
          shifts={staffShifts}
          month={month}
          onMonthChange={setMonth}
          today={today}
          canWrite={canWriteSchedule}
          onDayWithShift={setSelectedShift}
          onEmptyDay={(date) => { if (canWriteSchedule) { setInitialDate(date); setOpenMode("shift"); } }}
          locale={locale}
        />
      ) : staffShifts.length === 0 ? (
        <p className="text-sm text-admin-muted">{t("shifts.empty")}</p>
      ) : (
        <ul className="divide-y divide-admin-border rounded-lg border border-admin-border">
          {staffShifts.slice(0, 20).map((shift) => {
            const { weekday, day, month } = shiftDay(shift.localDate, locale);
            return (
              <li key={shift.id} className="flex min-h-14 items-center gap-4 px-4 py-2">
                {/* A roster is scanned by date, so the date becomes a block on the left rather than
                    the head of a run-on string. Weekday and day only: the month sits beside it and
                    the full date is announced once, below, so nothing is said twice. */}
                <span
                  aria-hidden="true"
                  className="flex size-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-admin-soft leading-none"
                >
                  <span className="text-xs text-admin-muted">{weekday}</span>
                  <span className="text-sm font-bold text-admin-ink">{day}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold tabular-nums text-admin-ink">
                    {shift.startLocalTime.slice(0, 5)} → {shift.endLocalTime.slice(0, 5)}
                  </span>
                  <span className="block text-xs text-admin-muted">{month}</span>
                  <span className="sr-only">{shift.localDate.split("-").reverse().join("/")}</span>
                </span>
                <Chip
                  size="sm"
                  variant="soft"
                  color={shift.approvalStatus === "APPROVED" ? "success" : shift.approvalStatus === "REJECTED" ? "danger" : "warning"}
                >
                  <Chip.Label>{approvalLabel(shift.approvalStatus ?? "")}</Chip.Label>
                </Chip>
                {canWriteSchedule && shift.type !== "LEAVE" ? (
                  <span className="flex shrink-0 gap-1">
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      className="max-md:size-11"
                      aria-label={t("shifts.editShift", { date: shift.localDate.split("-").reverse().join("/") })}
                      onPress={() => setEditing({ shift, mode: "edit" })}
                    >
                      <PencilSquareIcon className="size-4" />
                    </Button>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      className="max-md:size-11"
                      aria-label={t("shifts.deleteShift", { date: shift.localDate.split("-").reverse().join("/") })}
                      onPress={() => setEditing({ shift, mode: "delete" })}
                    >
                      <TrashIcon className="size-4" />
                    </Button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {openMode && ((openMode === "shift" && canWriteSchedule) || (openMode === "leave" && canRequestLeave)) ? (
        <ShiftOrLeaveDialog
          branchId={branchId}
          staffId={staffId}
          mode={openMode}
          takenDates={takenDates}
          initialDate={initialDate}
          onClose={() => setOpenMode(null)}
          onSaved={() => { void shifts.mutate(); void leaveRequests.mutate(); }}
        />
      ) : null}

      {selectedShift ? (
        <Modal isOpen onOpenChange={(open) => { if (!open) setSelectedShift(null); }}>
          <Modal.Backdrop>
            <Modal.Container size="sm" placement="center" scroll="inside">
              <Modal.Dialog>
                <Modal.Header className="border-b border-admin-border px-5 py-4">
                  <Modal.Heading className="text-base font-bold text-admin-ink">
                    {t("shifts.calendar.dayDetails", { date: selectedShift.localDate.split("-").reverse().join("/") })}
                  </Modal.Heading>
                </Modal.Header>
                <Modal.Body className="space-y-2 px-5 py-4 text-sm text-admin-ink">
                  <p className="font-semibold tabular-nums">
                    {selectedShift.type === "LEAVE" ? t("shifts.calendar.leave") : `${selectedShift.startLocalTime.slice(0, 5)}–${selectedShift.endLocalTime.slice(0, 5)}`}
                  </p>
                  {selectedShift.approvalStatus ? <p className="text-admin-muted">{approvalLabel(selectedShift.approvalStatus)}</p> : null}
                  {selectedShift.reason ? <p>{selectedShift.reason}</p> : null}
                  {canWriteSchedule && selectedShift.type !== "LEAVE" ? (
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Button variant="primary" onPress={() => { setEditing({ shift: selectedShift, mode: "edit" }); setSelectedShift(null); }}>
                        <PencilSquareIcon className="size-4" />{t("shifts.editShift", { date: selectedShift.localDate.split("-").reverse().join("/") })}
                      </Button>
                      <Button variant="outline" onPress={() => { setEditing({ shift: selectedShift, mode: "delete" }); setSelectedShift(null); }}>
                        <TrashIcon className="size-4" />{t("shifts.deleteShift", { date: selectedShift.localDate.split("-").reverse().join("/") })}
                      </Button>
                    </div>
                  ) : null}
                </Modal.Body>
                <Modal.Footer className="border-t border-admin-border px-5 py-3">
                  <Button variant="ghost" onPress={() => setSelectedShift(null)}>{t("drawer.close")}</Button>
                </Modal.Footer>
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>
      ) : null}

      {editing && canWriteSchedule ? (
        <ShiftEditDialog
          branchId={branchId}
          shift={editing.shift}
          mode={editing.mode}
          onClose={() => setEditing(null)}
          onSaved={() => void shifts.mutate()}
        />
      ) : null}

      {resolving ? (
        <LeaveResolutionDialog
          branchId={branchId}
          staffId={staffId}
          requestId={resolving.requestId}
          affected={resolving.affected}
          onClose={() => setResolving(null)}
          onDecided={() => { void leaveRequests.mutate(); void shifts.mutate(); }}
        />
      ) : null}
    </section>
  );
}

function ShiftOrLeaveDialog({
  branchId,
  staffId,
  mode,
  takenDates,
  initialDate,
  onClose,
  onSaved,
}: Readonly<{
  branchId: string;
  staffId: string;
  mode: "shift" | "leave";
  takenDates: ReadonlySet<string>;
  initialDate?: string;
  onClose: () => void;
  onSaved: () => void;
}>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const today = todayAtSalon();
  const firstDate = initialDate ?? today;
  const [date, setDate] = useState(firstDate);
  const [selectedDays, setSelectedDays] = useState<Set<string>>(() => new Set(initialDate ? [initialDate] : []));
  const [visibleMonth, setVisibleMonth] = useState(() => ({
    year: Number(firstDate.slice(0, 4)),
    month: Number(firstDate.slice(5, 7)) - 1,
  }));
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const shiftDates = [...selectedDays].sort();
  const tooManyDays = shiftDates.length > MAX_SHIFT_DAYS;
  // Quarter-hour and ordering are backend rules; check them here so the admin
  // is told before submitting rather than after a 422.
  const timesValid = isQuarterHour(start) && isQuarterHour(end) && end > start;
  const canSubmit =
    !busy &&
    (mode === "shift"
      ? timesValid && shiftDates.length > 0 && !tooManyDays
      : Boolean(date) && reason.trim().length > 0);

  const quickRanges = [
    { key: "quickWeek", range: weekRange(today) },
    { key: "quickMonth", range: monthRange(today) },
    { key: "quickNextMonth", range: nextMonthRange(today) },
  ] as const;

  function pickRange(range: { from: string; to: string }) {
    const every = [0, 1, 2, 3, 4, 5, 6];
    setSelectedDays(new Set(expandShiftDates(range.from, range.to, every).filter((day) => !takenDates.has(day))));
    setVisibleMonth({ year: Number(range.from.slice(0, 4)), month: Number(range.from.slice(5, 7)) - 1 });
  }

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setProgress(0);
    setError(null);
    try {
      if (mode === "shift") {
        // The endpoint takes the branch's local date and wall-clock times, not
        // absolute instants — it resolves them against the branch timezone
        // itself. Sending startsAt/endsAt left localDate and the two times
        // empty, so every save came back "Ngay, khoang ca hoac nhan vien
        // khong hop le."
        // A day that already has a shift is skipped on purpose (SHIFT_OVERLAP) and counted in
        // the summary, so it must not also raise an error toast per day (CLIENT-20).
        const result = await createShiftsInOrder(shiftDates, async (localDate) => {
          await adminService.createStaffShift(branchId, {
            staffId,
            localDate,
            startLocalTime: start,
            endLocalTime: end,
            type: "WORK",
          }, undefined, [SHIFT_OVERLAP_CODE]);
          setProgress((done) => done + 1);
        });
        if (result.created.length) onSaved();
        if (result.error) {
          const message = explain(result.error, t("shifts.saveFailed"));
          setError(result.created.length ? t("shifts.batchStopped", { created: result.created.length, message }) : message);
          return;
        }
        if (!result.created.length) {
          setError(t("shifts.allSkipped"));
          return;
        }
        notifySuccess(
          result.skipped.length
            ? tc("shiftsCreatedSkipped", { created: result.created.length, skipped: result.skipped.length })
            : tc("shiftsCreated", { created: result.created.length }),
        );
      } else {
        // Leave is whole days: from/to, plus a reason the backend requires.
        await adminService.createLeaveRequest(branchId, {
          staffId,
          from: date,
          to: date,
          reason: reason.trim(),
        });
        notifySuccess(tc("leaveRequested"));
        onSaved();
      }
      onClose();
    } catch (thrown) {
      setError(explain(thrown, t("shifts.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Backdrop>
        <Modal.Container size="md" placement="center" scroll="inside">
          <Modal.Dialog>
            <Modal.Header className="border-b border-admin-border px-5 py-4">
              <Modal.Heading className="text-base font-bold text-admin-ink">
                {mode === "shift" ? t("shifts.addShift") : t("shifts.requestLeave")}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid gap-5 px-5 py-4 text-sm">
              {mode === "shift" ? (
                <>
                  <section className="grid gap-2">
                    <h4 className="text-sm font-bold text-admin-ink">{t("shifts.hours")}</h4>
                    <div className="flex items-center gap-2">
                      <AdminTimeField ariaLabel={t("shifts.start")} value={start} onChange={setStart} />
                      <span aria-hidden="true" className="text-admin-muted">→</span>
                      <AdminTimeField ariaLabel={t("shifts.end")} value={end} onChange={setEnd} />
                    </div>
                    {timesValid ? null : (
                      <p className="text-xs text-admin-danger">{t("shifts.timeValidation")}</p>
                    )}
                  </section>
                  <section className="grid gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-admin-ink">{t("shifts.pickDays")}</h4>
                      <p className="text-xs text-admin-muted">{t("shifts.pickDaysHint")}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickRanges.map(({ key, range }) => (
                        <Button key={key} size="sm" variant="outline" className="rounded-full" onPress={() => pickRange(range)}>
                          {t(`shifts.${key}`)}
                        </Button>
                      ))}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-full"
                        isDisabled={selectedDays.size === 0}
                        onPress={() => setSelectedDays(new Set())}
                      >
                        {t("shifts.clearDays")}
                      </Button>
                    </div>
                    <ShiftDayCalendar
                      month={visibleMonth}
                      onMonthChange={setVisibleMonth}
                      selected={selectedDays}
                      onSelectedChange={setSelectedDays}
                      today={today}
                      takenDates={takenDates}
                    />
                  </section>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-admin-ink">{t("shifts.date")}</span>
                    <AdminDateField ariaLabel={t("shifts.date")} value={date} onChange={setDate} />
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-admin-ink">{t("shifts.reason")}</span>
                    <input
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      className="min-h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-admin-ink"
                    />
                  </label>
                </>
              )}
              {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
            </Modal.Body>
            <Modal.Footer className="flex items-center justify-between gap-2 border-t border-admin-border px-5 py-3">
              <p aria-live="polite" className={`text-xs font-semibold ${tooManyDays ? "text-admin-danger" : "text-admin-muted"}`}>
                {mode === "shift"
                  ? tooManyDays
                    ? t("shifts.tooManyDays", { max: MAX_SHIFT_DAYS })
                    : t("shifts.selectedCount", { count: shiftDates.length })
                  : null}
              </p>
              <div className="flex gap-2">
                <Button variant="ghost" className="rounded-lg" onPress={onClose} isDisabled={busy}>{t("shifts.cancel")}</Button>
                <Button
                  variant="primary"
                  className="rounded-lg"
                  onPress={() => void submit()}
                  isDisabled={!canSubmit}
                >
                  {busy
                    ? mode === "shift" && shiftDates.length > 1
                      ? t("shifts.savingProgress", { done: progress, total: shiftDates.length })
                      : t("shifts.saving")
                    : mode === "shift" && shiftDates.length > 0
                      ? t("shifts.saveCount", { count: shiftDates.length })
                      : t("shifts.save")}
                </Button>
              </div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

/**
 * C1 / CLIENT-11: change a shift's hours or delete it, under the version the roster read. Refused
 * with the bookings named while open bookings in it would lose their cover; those are reassigned
 * first. A shift changed or removed elsewhere (412/404) closes the dialog and reloads the roster.
 */
function ShiftEditDialog({
  branchId,
  shift,
  mode,
  onClose,
  onSaved,
}: Readonly<{
  branchId: string;
  shift: AdminStaffShift;
  mode: "edit" | "delete";
  onClose: () => void;
  onSaved: () => void;
}>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const [start, setStart] = useState(shift.startLocalTime.slice(0, 5));
  const [end, setEnd] = useState(shift.endLocalTime.slice(0, 5));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stranded, setStranded] = useState<ReadonlyArray<string>>([]);
  const timesValid = isQuarterHour(start) && isQuarterHour(end) && end > start;
  const canSubmit = !busy && (mode === "delete" || timesValid);

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "delete") {
        await adminService.deleteStaffShift(branchId, shift.id, shift.version, [SHIFT_HAS_APPOINTMENTS_CODE]);
      } else {
        await adminService.updateStaffShift(
          branchId,
          shift.id,
          { startLocalTime: start, endLocalTime: end },
          shift.version,
          [SHIFT_HAS_APPOINTMENTS_CODE],
        );
      }
      notifySuccess(mode === "delete" ? tc("shiftDeleted") : tc("shiftUpdated"));
      onSaved();
      onClose();
    } catch (thrown) {
      const named = refusedBookings(thrown, SHIFT_HAS_APPOINTMENTS_CODE);
      setStranded(named ?? []);
      if (named !== null) {
        setError(t("shifts.hasAppointments", { count: named.length }));
      } else if (thrown instanceof ApiClientError && (thrown.status === 404 || thrown.status === 412)) {
        onSaved();
        onClose();
      } else {
        setError(explain(thrown, t("shifts.saveFailed")));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <Modal.Backdrop>
        <Modal.Container size="sm" placement="center" scroll="inside">
          <Modal.Dialog>
            <Modal.Header className="border-b border-admin-border px-5 py-4">
              <Modal.Heading className="text-base font-bold text-admin-ink">
                {mode === "delete" ? t("shifts.deleteTitle") : t("shifts.editTitle")}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid gap-3 px-5 py-4 text-sm">
              {mode === "delete" ? (
                <p className="text-admin-ink">
                  {t("shifts.deleteConfirm", {
                    date: shift.localDate.split("-").reverse().join("/"),
                    start: shift.startLocalTime.slice(0, 5),
                    end: shift.endLocalTime.slice(0, 5),
                  })}
                </p>
              ) : (
                <section className="grid gap-2">
                  <h4 className="text-sm font-bold text-admin-ink">
                    {t("shifts.hours")} · {shift.localDate.split("-").reverse().join("/")}
                  </h4>
                  <div className="flex items-center gap-2">
                    <AdminTimeField ariaLabel={t("shifts.start")} value={start} onChange={setStart} />
                    <span aria-hidden="true" className="text-admin-muted">→</span>
                    <AdminTimeField ariaLabel={t("shifts.end")} value={end} onChange={setEnd} />
                  </div>
                  {timesValid ? null : <p className="text-xs text-admin-danger">{t("shifts.timeValidation")}</p>}
                </section>
              )}
              {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
              {error ? <RefusedBookingLinks ids={stranded} /> : null}
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
              <Button variant="ghost" className="rounded-lg" isDisabled={busy} onPress={onClose}>{t("shifts.cancel")}</Button>
              <Button
                variant={mode === "delete" ? "danger" : "primary"}
                className="rounded-lg"
                isDisabled={!canSubmit}
                onPress={() => void submit()}
              >
                {busy ? t("shifts.saving") : mode === "delete" ? t("shifts.delete") : t("shifts.save")}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
