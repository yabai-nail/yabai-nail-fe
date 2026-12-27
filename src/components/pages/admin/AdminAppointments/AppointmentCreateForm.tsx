import { useCallback, useId, useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar, Button, Modal, SearchField } from "@heroui/react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { AppointmentBookingCalendar } from "./AppointmentBookingCalendar";
import { AppointmentServicePicker, bookingSearchText } from "./AppointmentServicePicker";
import { AdminTimeField } from "@/components/blocks/admin/AdminTimeField";
import { formatMoney } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { branchOpeningHours, type BranchOpeningHours } from "@/lib/branch-opening-hours";
import { clockInTimeZone, todayAtSalon } from "@/lib/salon-date";
import { useAdminBookingAvailability, useAdminBookingQuote } from "@/service/admin/booking-hooks";
import { AppointmentAddonPicker, type AppointmentAddonSummary } from "./AppointmentAddonPicker";
import { AppointmentCustomerPicker } from "./AppointmentCustomerPicker";
import { CustomerPhoneConfirm } from "./CustomerPhoneConfirm";
import type { AppointmentFormOptions } from "./AppointmentFormModal";
import type { Appointment, AppointmentDraft } from "./data";
import { eligibleStaffForServices, hasAppointmentConflict, initialAppointmentCustomer, lastBookableDate, validateAppointmentDraft, type AppointmentDraftErrors } from "./appointment-state";

const emptyAddons: AppointmentAddonSummary = { ids: [], requiredSkillIds: [], addedMinutes: 0, addedPrice: 0, complete: false, items: [] };
const fieldClassName = "min-h-10 w-full rounded-lg border border-admin-border bg-admin-surface px-3 text-sm text-admin-ink outline-none focus:border-admin-accent focus:ring-2 focus:ring-admin-accent/20";

function endTimeFor(start: string, minutes: number) {
  if (!start) return "";
  const [hour, minute] = start.split(":").map(Number);
  const end = hour * 60 + minute + minutes;
  return `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}

/** Mounted only for create. Rescheduling keeps the original form and submission path. */
export function AppointmentCreateForm({ appointments, defaultDate, timeZone, branchId, openingHours, options, initialCustomerId, onClose, onSubmit, onCustomerConfirmed }: Readonly<{
  appointments: ReadonlyArray<Appointment>;
  defaultDate: string;
  timeZone?: string;
  branchId: string | null;
  openingHours?: BranchOpeningHours;
  options: AppointmentFormOptions;
  initialCustomerId?: string;
  onClose: () => void;
  onSubmit: (draft: AppointmentDraft) => Promise<void>;
  onCustomerConfirmed?: () => void;
}>) {
  const t = useTranslations("admin.appointments");
  const locale = useLocale();
  const explain = useApiErrorText();
  const hours = branchOpeningHours(openingHours);
  const [customer, setCustomer] = useState(() => initialAppointmentCustomer(options.customers, initialCustomerId));
  const [service, setService] = useState(options.services[0]);
  const [addon, setAddon] = useState(emptyAddons);
  const [staffId, setStaffId] = useState<string | null>(null);
  const today = todayAtSalon(timeZone);
  const lastDate = lastBookableDate(new Date(), timeZone);
  const [date, setDate] = useState(() => defaultDate < today ? today : defaultDate > lastDate ? lastDate : defaultDate);
  const [staffQuery, setStaffQuery] = useState("");
  const [otherTime, setOtherTime] = useState(false);
  const [manualStart, setManualStart] = useState("09:00");
  const [selection, setSelection] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<AppointmentDraftErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const eligibleStaff = eligibleStaffForServices(options.staff, [service.id, ...addon.requiredSkillIds]);
  const chosenStaff = eligibleStaff.find((member) => member.id === staffId);
  const serviceIds = [service.id, ...addon.ids];
  const cart = branchId && addon.complete ? { branchId, serviceIds } : null;
  const availabilityQuery = cart && date && !otherTime ? {
    branchId: cart.branchId, serviceIds: serviceIds.join(","), date, includeFull: "true",
  } : null;
  // Keep the whole day's staff options even while the visible grid is filtered by a technician.
  const anyGrid = useAdminBookingAvailability(availabilityQuery ? { ...availabilityQuery, staffId: undefined } : null);
  const staffGrid = useAdminBookingAvailability(availabilityQuery && chosenStaff ? { ...availabilityQuery, staffId: chosenStaff.id } : null);
  const grid = chosenStaff ? staffGrid : anyGrid;
  const quote = useAdminBookingQuote(cart);
  const gridReady = !grid.error && !grid.isLoading && !grid.isValidating && Boolean(grid.data);
  const selectedSlot = !otherTime && gridReady ? grid.data?.slots.find((slot) => slot.startAt === selection
    && slot.available && slot.staffOptions.some((member) => !chosenStaff || member.staffId === chosenStaff.id)) : undefined;
  // Preserve a candidate across staff changes only until the current request can validate it.
  // Once invalidated, returning to a cached query cannot revive an old selection.
  if (selection && !otherTime && !grid.isLoading && !grid.isValidating && (grid.error || (grid.data && !selectedSlot))) setSelection(null);
  const knownDay = !otherTime && !anyGrid.error && !anyGrid.isLoading && !anyGrid.isValidating ? anyGrid.data : undefined;
  const freeStaffIds = new Set(knownDay?.slots.filter((slot) => slot.available).flatMap((slot) => slot.staffOptions.map((member) => member.staffId)));
  const slotStaffIds = new Set(knownDay?.slots.find((slot) => slot.startAt === selectedSlot?.startAt && slot.available)?.staffOptions.map((member) => member.staffId));
  const visibleStaff = eligibleStaff.filter((member) => eligibleStaff.length < 8 || bookingSearchText(member.name).includes(bookingSearchText(staffQuery)));
  const slotGroups = (["morning", "afternoon", "evening"] as const).map((period) => ({
    period,
    slots: grid.data?.slots.filter((slot) => {
      const hour = Number(clockInTimeZone(new Date(slot.startAt), grid.data?.branchTimeZone ?? timeZone).slice(0, 2));
      return period === "morning" ? hour < 12 : period === "afternoon" ? hour >= 12 && hour < 18 : hour >= 18;
    }) ?? [],
  })).filter((group) => group.slots.length > 0);
  const assignedId = selectedSlot?.staffOptions[0]?.staffId;
  const assignedStaff = chosenStaff ?? eligibleStaff.find((member) => member.id === assignedId);
  const startTime = otherTime ? manualStart : selectedSlot ? clockInTimeZone(new Date(selectedSlot.startAt), grid.data?.branchTimeZone ?? timeZone) : "";
  const duration = service.durationMinutes + addon.addedMinutes;
  const endTime = endTimeFor(startTime, duration);
  const priced = !quote.error ? quote.data : undefined;
  const total = priced?.total ?? (service.unitPrice ?? 0) + addon.addedPrice;
  const canSubmit = Boolean(branchId && customer.id && customer.phoneVerified !== false && addon.complete && assignedStaff && (otherTime ? chosenStaff && manualStart : selectedSlot));
  const handleAddonChange = useCallback((summary: AppointmentAddonSummary) => {
    setAddon(summary);
    setSelection(null);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !canSubmit || !assignedStaff) return;
    const draft: AppointmentDraft = { date, startTime, endTime, customer, service, staff: assignedStaff, addonIds: addon.ids, status: "confirmed", note };
    const nextErrors = validateAppointmentDraft(draft, t, lastBookableDate(new Date(), timeZone));
    setErrors(nextErrors);
    setFormMessage("");
    if (Object.keys(nextErrors).length) return;
    if (hasAppointmentConflict(appointments, draft)) {
      setFormMessage(t("form.conflict"));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(draft);
    } catch (error) {
      setFormMessage(explain(error, t("form.saveFailed")));
      if (!otherTime) {
        setSelection(null);
        void grid.mutate();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <Modal.Body className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
          <fieldset disabled={submitting} className="min-w-0 space-y-6">
            <Step number={1} title={t("form.customer")}>
              <AppointmentCustomerPicker branchId={branchId} customers={options.customers} value={customer.id} onChange={(id) => setCustomer(initialAppointmentCustomer(options.customers, id))} />
              {branchId && customer.phoneVerified === false ? (
                <CustomerPhoneConfirm key={customer.id} branchId={branchId} customerId={customer.id} onConfirmed={() => {
                  setCustomer((current) => current.id === customer.id ? { ...current, phoneVerified: true } : current);
                  onCustomerConfirmed?.();
                }} />
              ) : null}
            </Step>
            <Step number={2} title={t("form.service")}>
              <AppointmentServicePicker services={options.services} value={service.id} isDisabled={submitting}
                onChange={(item) => { setService(item); setAddon(emptyAddons); setSelection(null); }} />
              <AppointmentAddonPicker key={service.id} serviceId={service.id} branchId={branchId} onChange={handleAddonChange} />
            </Step>
            <Step number={3} title={t("booking.dateAndTime")}>
              <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
                <AppointmentBookingCalendar value={date} min={today} max={lastDate} isDisabled={submitting} onChange={(value) => { setDate(value); setSelection(null); }} />
                <div className="min-w-0 space-y-3">
                  {errors.date ? <p id="appointment-date-error" role="alert" className="text-xs text-admin-danger">{errors.date}</p> : null}
                  <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-admin-muted">
                    <input type="checkbox" aria-describedby="appointment-opening-hours" checked={otherTime} onChange={(event) => { setOtherTime(event.target.checked); setSelection(null); }} className="size-4 accent-admin-accent" />
                    {t("booking.otherTime")}
                  </label>
                  <p id="appointment-opening-hours" className="text-xs tabular-nums text-admin-muted">{t("booking.openingHours", hours)}</p>
                  {otherTime ? (
                    <div className="space-y-2">
                      <p className="text-xs text-admin-muted">{t("booking.otherTimeHint")}</p>
                      <div className="max-w-xs"><AdminTimeField id="appointment-start" ariaLabel={t("form.startTime")} value={manualStart} onChange={setManualStart} isInvalid={Boolean(errors.startTime)} describedBy={errors.startTime ? "appointment-opening-hours appointment-start-error" : "appointment-opening-hours"} /></div>
                      {!chosenStaff ? <p className="text-sm text-admin-accent">{t("booking.otherTimeStaffRequired")}</p> : null}
                    </div>
                  ) : addon.loadFailed ? null : grid.isLoading || grid.isValidating || !addon.complete ? (
                    <p role="status" className="rounded-lg bg-admin-soft p-4 text-sm text-admin-muted">{t("booking.loadingSlots")}</p>
                  ) : grid.error ? (
                    <div role="alert" className="space-y-2 rounded-lg border border-admin-border p-4 text-sm text-admin-danger"><p>{t("booking.slotsFailed")}</p><Button type="button" variant="outline" className="rounded-lg" onPress={() => void grid.mutate()}>{t("booking.retry")}</Button></div>
                  ) : (
                    <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                      {!grid.data?.slots.some((slot) => slot.available && slot.staffOptions.length > 0) ? <p role="status" className="rounded-lg bg-admin-soft p-4 text-sm text-admin-muted">{t("booking.emptySlots")}</p> : null}
                      {slotGroups.map(({ period, slots }) => <fieldset key={period} className="space-y-2">
                        <legend className="mb-2 text-xs font-semibold text-admin-muted">{t(`booking.${period}`)}</legend>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
                          {slots.map((slot) => {
                            const time = clockInTimeZone(new Date(slot.startAt), grid.data?.branchTimeZone ?? timeZone);
                            const free = slot.available && slot.staffOptions.length > 0;
                            return <ChoiceCard key={slot.startAt} name="booking-time" value={slot.startAt} label={free ? time : `${time} ${t("booking.fullSlot")}`} checked={selectedSlot?.startAt === slot.startAt} disabled={!free} onChange={() => setSelection(slot.startAt)}><span className={`block text-center font-semibold tabular-nums ${free ? "" : "line-through"}`}>{time}</span></ChoiceCard>;
                          })}
                        </div>
                      </fieldset>)}

                    </div>
                  )}
                  {errors.startTime ? <p id="appointment-start-error" role="alert" className="text-xs text-admin-danger">{errors.startTime}</p> : null}
                  {errors.endTime ? <p role="alert" className="text-xs text-admin-danger">{errors.endTime}</p> : null}
                </div>
              </div>
            </Step>
            <Step number={4} title={t("form.staff")}>
              {eligibleStaff.length >= 8 ? <SearchField aria-label={t("booking.searchStaff")} value={staffQuery} onChange={setStaffQuery} isDisabled={submitting}>
                <SearchField.Group className="rounded-lg border border-admin-border bg-admin-surface">
                  <SearchField.SearchIcon /><SearchField.Input placeholder={t("booking.searchStaff")} /><SearchField.ClearButton />
                </SearchField.Group>
              </SearchField> : null}
              <fieldset className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
                <legend className="sr-only">{t("form.staff")}</legend>
                <ChoiceCard name="booking-staff" value="any" label={t("booking.anyStaff")} checked={!chosenStaff} onChange={() => setStaffId(null)}>
                  <span className="flex items-center gap-2"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-admin-soft text-admin-accent"><SparklesIcon className="size-4" /></span><span className="text-xs font-semibold">{t("booking.anyStaff")}</span></span>
                </ChoiceCard>
                {visibleStaff.map((member) => {
                  const noSlots = knownDay && !freeStaffIds.has(member.id);
                  const busy = knownDay && selectedSlot && !slotStaffIds.has(member.id);
                  const unavailable = noSlots ? t("booking.noStaffSlots") : busy ? t("booking.staffBusy") : undefined;
                  return <ChoiceCard key={member.id} name="booking-staff" value={member.id} label={member.name} description={unavailable} checked={chosenStaff?.id === member.id} disabled={Boolean(unavailable)} onChange={() => setStaffId(member.id)}>
                    <span className="flex items-center gap-2">
                      <Avatar size="sm" color="accent" className="shrink-0">
                        {member.avatarUrl ? <Avatar.Image src={member.avatarUrl} alt="" className="object-cover" /> : null}
                        <Avatar.Fallback>{member.initials}</Avatar.Fallback>
                      </Avatar>
                      <span className="min-w-0 text-xs font-semibold">{member.name}{unavailable ? <span className="mt-1 block text-[11px] font-normal text-admin-muted">{unavailable}</span> : null}</span>
                    </span>
                  </ChoiceCard>;
                })}
              </fieldset>
              {eligibleStaff.length === 0 ? <p role="alert" className="text-sm text-admin-danger">{t("form.missingStaff")}</p> : !visibleStaff.length ? <p role="status" className="text-sm text-admin-muted">{t("booking.noStaffResults")}</p> : null}
            </Step>
            <label htmlFor="appointment-note" className="block text-sm font-semibold text-admin-ink">{t("form.note")}<textarea id="appointment-note" className={`${fieldClassName} mt-2 min-h-24 py-2 font-normal`} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("form.notePlaceholder")} /></label>
          </fieldset>
          <aside aria-label={t("booking.summary")} className="space-y-4 rounded-xl border border-admin-border bg-admin-surface p-4 md:sticky md:top-0">
            <h2 className="font-bold text-admin-ink">{t("booking.summary")}</h2>
            <dl className="space-y-4 text-sm text-admin-ink">
              <SummaryRow label={t("form.customer")}><span className="font-semibold">{customer.name || t("validation.customer")}</span>{customer.phone ? <span className="block text-xs tabular-nums text-admin-muted">{customer.phone}</span> : null}</SummaryRow>
              <SummaryRow label={t("form.service")}>
                <span className="flex justify-between gap-3"><span>{service.name}</span><span className="shrink-0 tabular-nums">{formatMoney(priced?.lineItems.find((line) => line.id === service.id)?.amount ?? service.unitPrice ?? 0)}</span></span>
                {addon.items?.map((item) => <span key={item.id} className="mt-2 flex justify-between gap-3 text-xs text-admin-muted"><span>{item.name}</span><span className="shrink-0 tabular-nums">{formatMoney(priced?.lineItems.find((line) => line.id === item.id)?.amount ?? item.price)}</span></span>)}
                <span className="mt-2 block text-xs text-admin-muted">{t("booking.minutes", { count: duration })}</span>
              </SummaryRow>
              <SummaryRow label={t("form.staff")}>{chosenStaff?.name ?? (selectedSlot && assignedStaff ? t("booking.assignedStaff", { name: assignedStaff.name }) : t("booking.anyStaff"))}</SummaryRow>
              <SummaryRow label={t("booking.dateAndTime")}><span>{date ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${date}T12:00:00`)) : t("booking.pickTime")}</span><span className="mt-1 block font-semibold tabular-nums">{startTime ? `${startTime} – ${endTime}` : t("booking.pickTime")}</span></SummaryRow>
            </dl>
            <div aria-live="polite" className="flex items-end justify-between gap-2 border-t border-admin-border pt-4"><div className="text-sm font-semibold text-admin-ink">{t("booking.total")}{!priced ? <span className="block text-xs font-normal text-admin-muted">{t("booking.estimated")}</span> : null}</div><span className="text-xl font-bold tabular-nums text-admin-accent">{formatMoney(total)}</span></div>
            {formMessage ? <p role="alert" className="rounded-lg bg-admin-soft p-3 text-sm text-admin-accent">{formMessage}</p> : null}
            <Button type="submit" variant="primary" className="w-full rounded-lg" isDisabled={submitting || !canSubmit}>{submitting ? t("form.saving") : t("form.create")}</Button>
            <Button type="button" variant="outline" className="w-full rounded-lg border-admin-border" isDisabled={submitting} onPress={onClose}>{t("form.close")}</Button>
          </aside>
        </div>
      </Modal.Body>
    </form>
  );
}

function Step({ number, title, children }: Readonly<{ number: number; title: string; children: ReactNode }>) {
  return <section className="space-y-3"><h2 className="flex items-center gap-2 text-sm font-bold text-admin-ink"><span className="grid size-6 place-items-center rounded-full bg-admin-soft text-xs text-admin-accent">{number}</span>{title}</h2>{children}</section>;
}

function SummaryRow({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return <div><dt className="mb-1 text-xs text-admin-muted">{label}</dt><dd>{children}</dd></div>;
}

/** Native radios retain arrow-key navigation and a visible focus ring across card groups. */
function ChoiceCard({ name, value, label, description, checked, disabled, onChange, children }: Readonly<{ name: string; value: string; label: string; description?: string; checked: boolean; disabled?: boolean; onChange: () => void; children: ReactNode }>) {
  const descriptionId = useId();
  return <label className={`relative block min-w-0 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}><input type="radio" name={name} value={value} aria-label={label} aria-describedby={description ? descriptionId : undefined} aria-checked={checked} checked={checked} disabled={disabled} onChange={onChange} className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-inherit opacity-0 accent-admin-accent" /><span className="block h-full rounded-lg border border-admin-border bg-admin-surface p-2.5 text-sm text-admin-ink transition-colors peer-checked:border-admin-accent peer-checked:bg-admin-soft peer-focus-visible:ring-2 peer-focus-visible:ring-admin-accent peer-focus-visible:ring-offset-2 peer-disabled:bg-admin-soft peer-disabled:text-admin-muted peer-disabled:opacity-50">{children}{description ? <span id={descriptionId} className="sr-only">{description}</span> : null}</span></label>;
}