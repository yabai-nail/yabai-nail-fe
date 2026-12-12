import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Avatar, Button, Modal } from "@heroui/react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { AdminDateField } from "@/components/blocks/admin/AdminDateField";
import { AdminTimeField } from "@/components/blocks/admin/AdminTimeField";
import { formatMoney } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { clockInTimeZone } from "@/lib/salon-date";
import { useAdminBookingAvailability, useAdminBookingQuote } from "@/service/admin/booking-hooks";
import type { AvailabilityResponse } from "@/service/booking/types";
import { AppointmentAddonPicker, type AppointmentAddonSummary } from "./AppointmentAddonPicker";
import { AppointmentCustomerPicker } from "./AppointmentCustomerPicker";
import type { AppointmentFormOptions } from "./AppointmentFormModal";
import type { Appointment, AppointmentDraft, AppointmentService } from "./data";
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
export function AppointmentCreateForm({ appointments, defaultDate, timeZone, branchId, options, initialCustomerId, onClose, onSubmit }: Readonly<{
  appointments: ReadonlyArray<Appointment>;
  defaultDate: string;
  timeZone?: string;
  branchId: string | null;
  options: AppointmentFormOptions;
  initialCustomerId?: string;
  onClose: () => void;
  onSubmit: (draft: AppointmentDraft) => Promise<void>;
}>) {
  const t = useTranslations("admin.appointments");
  const locale = useLocale();
  const explain = useApiErrorText();
  const [customer, setCustomer] = useState(() => initialAppointmentCustomer(options.customers, initialCustomerId));
  const [service, setService] = useState(options.services[0]);
  const [addon, setAddon] = useState(emptyAddons);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [date, setDate] = useState(defaultDate);
  const [otherTime, setOtherTime] = useState(false);
  const [manualStart, setManualStart] = useState("09:00");
  const [selection, setSelection] = useState<{ startAt: string; response: AvailabilityResponse } | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<AppointmentDraftErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const eligibleStaff = eligibleStaffForServices(options.staff, [service.id, ...addon.requiredSkillIds]);
  const chosenStaff = eligibleStaff.find((member) => member.id === staffId);
  const serviceIds = [service.id, ...addon.ids];
  const cart = branchId && addon.complete ? { branchId, serviceIds } : null;
  const grid = useAdminBookingAvailability(cart && date && !otherTime ? {
    branchId: cart.branchId, serviceIds: serviceIds.join(","), date,
    staffId: chosenStaff?.id, includeFull: "true",
  } : null);
  const quote = useAdminBookingQuote(cart);
  // Bind a choice to its response. Changing the query or refreshing a changed grid cannot
  // revive a stale time, even if a previous request resolves after the newest one.
  const selectedSlot = !otherTime && !grid.error && !grid.isValidating && selection?.response === grid.data
    ? grid.data?.slots.find((slot) => slot.startAt === selection?.startAt && slot.available && slot.staffOptions.length > 0)
    : undefined;
  const assignedId = selectedSlot?.staffOptions[0]?.staffId;
  const assignedStaff = chosenStaff ?? eligibleStaff.find((member) => member.id === assignedId);
  const startTime = otherTime ? manualStart : selectedSlot ? clockInTimeZone(new Date(selectedSlot.startAt), grid.data?.branchTimeZone ?? timeZone) : "";
  const duration = service.durationMinutes + addon.addedMinutes;
  const endTime = endTimeFor(startTime, duration);
  const priced = !quote.error ? quote.data : undefined;
  const total = priced?.total ?? (service.unitPrice ?? 0) + addon.addedPrice;
  const canSubmit = Boolean(branchId && customer.id && addon.complete && assignedStaff && (otherTime ? chosenStaff && manualStart : selectedSlot));
  const handleAddonChange = useCallback((summary: AppointmentAddonSummary) => {
    setAddon(summary);
    setSelection(null);
  }, []);
  const groups = new Map<string, { name?: string; services: AppointmentService[] }>();
  for (const item of options.services) {
    const key = item.categoryId ?? "";
    const group = groups.get(key) ?? { name: item.categoryName, services: [] };
    group.services.push(item);
    groups.set(key, group);
  }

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
              <AppointmentCustomerPicker branchId={branchId} customers={options.customers} value={customer.id} onChange={(id) => setCustomer(options.customers.find((item) => item.id === id) ?? customer)} />
            </Step>
            <Step number={2} title={t("form.service")}>
              <fieldset className="space-y-4">
                <legend className="sr-only">{t("form.service")}</legend>
                {[...groups].map(([key, group]) => (
                  <div key={key} className="space-y-2">
                    {group.name ? <h3 className="text-xs font-semibold uppercase tracking-wide text-admin-muted">{group.name}</h3> : null}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.services.map((item) => (
                        <ChoiceCard key={item.id} name="booking-service" value={item.id} label={item.name} checked={service.id === item.id} onChange={() => { setService(item); setAddon(emptyAddons); setSelection(null); }}>
                          <span className="block font-semibold">{item.name}</span>
                          <span className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-admin-muted"><span>{t("booking.minutes", { count: item.durationMinutes })}</span><span className="font-semibold tabular-nums text-admin-ink">{formatMoney(item.unitPrice ?? 0)}</span></span>
                        </ChoiceCard>
                      ))}
                    </div>
                  </div>
                ))}
              </fieldset>
              <AppointmentAddonPicker key={service.id} serviceId={service.id} branchId={branchId} onChange={handleAddonChange} />
            </Step>
            <Step number={3} title={t("form.staff")}>
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="sr-only">{t("form.staff")}</legend>
                <ChoiceCard name="booking-staff" value="any" label={t("booking.anyStaff")} checked={!chosenStaff} onChange={() => { setStaffId(null); setSelection(null); }}>
                  <span className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-admin-soft text-admin-accent"><SparklesIcon className="size-5" /></span><span className="font-semibold">{t("booking.anyStaff")}</span></span>
                </ChoiceCard>
                {eligibleStaff.map((member) => (
                  <ChoiceCard key={member.id} name="booking-staff" value={member.id} label={member.name} checked={chosenStaff?.id === member.id} onChange={() => { setStaffId(member.id); setSelection(null); }}>
                    <span className="flex items-center gap-3">
                      <Avatar size="sm" color="accent" className="shrink-0">
                        {member.avatarUrl ? <Avatar.Image src={member.avatarUrl} alt="" className="object-cover" /> : null}
                        <Avatar.Fallback>{member.initials}</Avatar.Fallback>
                      </Avatar>
                      <span className="font-semibold">{member.name}</span>
                    </span>
                  </ChoiceCard>
                ))}
              </fieldset>
              {eligibleStaff.length === 0 ? <p role="alert" className="text-sm text-admin-danger">{t("form.missingStaff")}</p> : null}
            </Step>
            <Step number={4} title={t("booking.dateAndTime")}>
              <div className="max-w-xs"><AdminDateField id="appointment-date" ariaLabel={t("form.date")} value={date} onChange={(value) => { setDate(value); setSelection(null); }} isInvalid={Boolean(errors.date)} describedBy={errors.date ? "appointment-date-error" : undefined} /></div>
              {errors.date ? <p id="appointment-date-error" role="alert" className="text-xs text-admin-danger">{errors.date}</p> : null}
              <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-admin-muted">
                <input type="checkbox" checked={otherTime} onChange={(event) => { setOtherTime(event.target.checked); setSelection(null); }} className="size-4 accent-admin-accent" />
                {t("booking.otherTime")}
              </label>
              {otherTime ? (
                <div className="space-y-2">
                  <p className="text-xs text-admin-muted">{t("booking.otherTimeHint")}</p>
                  <div className="max-w-xs"><AdminTimeField id="appointment-start" ariaLabel={t("form.startTime")} value={manualStart} onChange={setManualStart} isInvalid={Boolean(errors.startTime)} describedBy={errors.startTime ? "appointment-start-error" : undefined} /></div>
                  {!chosenStaff ? <p className="text-sm text-admin-accent">{t("booking.otherTimeStaffRequired")}</p> : null}
                </div>
              ) : grid.isLoading || grid.isValidating || !addon.complete ? (
                <p role="status" className="rounded-lg bg-admin-soft p-4 text-sm text-admin-muted">{t("booking.loadingSlots")}</p>
              ) : grid.error ? (
                <div role="alert" className="space-y-2 rounded-lg border border-admin-border p-4 text-sm text-admin-danger"><p>{t("booking.slotsFailed")}</p><Button type="button" variant="outline" className="rounded-lg" onPress={() => void grid.mutate()}>{t("booking.retry")}</Button></div>
              ) : (
                <div className="space-y-3">
                  {!grid.data?.slots.some((slot) => slot.available && slot.staffOptions.length > 0) ? <p role="status" className="rounded-lg bg-admin-soft p-4 text-sm text-admin-muted">{t("booking.emptySlots")}</p> : null}
                  <fieldset className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    <legend className="sr-only">{t("form.startTime")}</legend>
                    {grid.data?.slots.map((slot) => {
                      const time = clockInTimeZone(new Date(slot.startAt), grid.data?.branchTimeZone ?? timeZone);
                      const free = slot.available && slot.staffOptions.length > 0;
                      return <ChoiceCard key={slot.startAt} name="booking-time" value={slot.startAt} label={free ? time : `${time} ${t("booking.fullSlot")}`} checked={selectedSlot?.startAt === slot.startAt} disabled={!free} onChange={() => setSelection({ startAt: slot.startAt, response: grid.data! })}><span className="block text-center font-semibold tabular-nums">{time}</span></ChoiceCard>;
                    })}
                  </fieldset>
                </div>
              )}
              {errors.startTime ? <p id="appointment-start-error" role="alert" className="text-xs text-admin-danger">{errors.startTime}</p> : null}
              {errors.endTime ? <p role="alert" className="text-xs text-admin-danger">{errors.endTime}</p> : null}
            </Step>
            <label htmlFor="appointment-note" className="block text-sm font-semibold text-admin-ink">{t("form.note")}<textarea id="appointment-note" className={`${fieldClassName} mt-2 min-h-24 py-2 font-normal`} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("form.notePlaceholder")} /></label>
          </fieldset>
          <aside aria-label={t("booking.summary")} className="space-y-4 rounded-xl border border-admin-border bg-admin-surface p-4 md:sticky md:top-0">
            <h2 className="font-bold text-admin-ink">{t("booking.summary")}</h2>
            <dl className="space-y-4 text-sm text-admin-ink">
              <SummaryRow label={t("form.customer")}><span className="font-semibold">{customer.name}</span>{customer.phone ? <span className="block text-xs tabular-nums text-admin-muted">{customer.phone}</span> : null}</SummaryRow>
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
function ChoiceCard({ name, value, label, checked, disabled, onChange, children }: Readonly<{ name: string; value: string; label: string; checked: boolean; disabled?: boolean; onChange: () => void; children: ReactNode }>) {
  return <label className={`relative block min-w-0 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}><input type="radio" name={name} value={value} aria-label={label} aria-checked={checked} checked={checked} disabled={disabled} onChange={onChange} className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-inherit opacity-0 accent-admin-accent" /><span className="block h-full rounded-lg border border-admin-border bg-admin-surface p-3 text-sm text-admin-ink transition-colors peer-checked:border-admin-accent peer-checked:bg-admin-soft peer-focus-visible:ring-2 peer-focus-visible:ring-admin-accent peer-focus-visible:ring-offset-2 peer-disabled:bg-admin-soft peer-disabled:text-admin-muted peer-disabled:opacity-50">{children}</span></label>;
}