import { useTranslations } from "next-intl";
import { CalendarDaysIcon } from "@heroicons/react/24/outline";
import { Button, Modal } from "@heroui/react";
import { useCallback, useState, type FormEvent } from "react";
import {
  hasAppointmentConflict,
  initialAppointmentCustomer,
  lastBookableDate,
  eligibleStaffForServices,
  validateAppointmentDraft,
  type AppointmentDraftErrors,
} from "./appointment-state";
import type {
  Appointment,
  AppointmentCustomer,
  AppointmentDraft,
  AppointmentService,
  AppointmentStaff,
} from "./data";
import { AdminDateField } from "@/components/blocks/admin/AdminDateField";
import { AdminSelectField } from "@/components/blocks/admin/AdminSelectField";
import { AdminTimeField } from "@/components/blocks/admin/AdminTimeField";
import { useApiErrorText } from "@/lib/api-error-text";
import { AppointmentAddonPicker, type AppointmentAddonSummary } from "./AppointmentAddonPicker";
import { AppointmentCustomerPicker } from "./AppointmentCustomerPicker";
import { AppointmentCreateForm } from "./AppointmentCreateForm";
import type { BranchOpeningHours } from "@/lib/branch-opening-hours";

/**
 * The people, services and staff this form may pick from. They come from the
 * live branch, passed down by the page — the form used to import demo fixtures
 * here, so its dropdowns offered ids like `customer-1` that exist in no
 * database and every submit was rejected by the backend.
 */
export interface AppointmentFormOptions {
  readonly customers: ReadonlyArray<AppointmentCustomer>;
  readonly services: ReadonlyArray<AppointmentService>;
  readonly staff: ReadonlyArray<AppointmentStaff>;
}

const fieldClassName = "min-h-10 w-full rounded-lg border border-admin-border bg-admin-surface px-3 text-sm text-admin-ink outline-none focus:border-admin-accent focus:ring-2 focus:ring-admin-accent/20";

function endTimeFor(startTime: string, durationMinutes: number): string {
  const [hour, minute] = startTime.split(":").map(Number);
  const total = hour * 60 + minute + durationMinutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function initialDraft(
  appointment: Appointment | null,
  defaultDate: string,
  options: AppointmentFormOptions,
  initialCustomerId?: string,
): AppointmentDraft {
  const customer = initialAppointmentCustomer(options.customers, initialCustomerId);
  const service = options.services[0] ?? { id: "", name: "", durationMinutes: 60 };
  const staff = eligibleStaffForServices(options.staff, [service.id])[0] ?? { id: "", name: "", initials: "" };
  return appointment ?? {
    date: defaultDate,
    startTime: "09:00",
    endTime: endTimeFor("09:00", service.durationMinutes),
    customer,
    service,
    staff,
    status: "confirmed",
    note: "",
  };
}

export function AppointmentFormModal({
  appointment,
  appointments,
  defaultDate,
  timeZone,
  branchId,
  openingHours,
  options,
  initialCustomerId,
  customerPrefillMessage,
  onClose,
  onSubmit,
  onCustomerConfirmed,
}: Readonly<{
  appointment: Appointment | null;
  appointments: ReadonlyArray<Appointment>;
  defaultDate: string;
  /** The branch's zone, for the salon-local day the API's booking window ends on (CLIENT-37). */
  timeZone?: string;
  branchId: string | null;
  openingHours?: BranchOpeningHours;
  options: AppointmentFormOptions;
  initialCustomerId?: string;
  customerPrefillMessage?: string;
  onClose: () => void;
  onSubmit: (draft: AppointmentDraft) => Promise<void>;
  onCustomerConfirmed?: () => void;
}>) {
  const t = useTranslations("admin.appointments");
  const explain = useApiErrorText();
  // A branch with no customers, services or staff yet cannot produce a valid
  // appointment. Say so plainly instead of rendering a form whose submit can
  // only fail.
  const missing = [
    !appointment && options.customers.length === 0 ? t("form.missingCustomers") : null,
    !appointment && options.services.length === 0 ? t("form.missingServices") : null,
    options.staff.length === 0 ? t("form.missingStaff") : null,
  ].filter((label): label is string => label !== null);

  const [draft, setDraft] = useState(() =>
    initialDraft(appointment, defaultDate, options, initialCustomerId),
  );
  const [errors, setErrors] = useState<AppointmentDraftErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [draftVersion, setDraftVersion] = useState(appointment?.version);
  const [reviewed, setReviewed] = useState<boolean | null>(null);
  const needsReview = reviewed === false;
  if (appointment && appointment.version !== draftVersion) {
    setDraftVersion(appointment.version);
    setDraft(appointment);
    setReviewed(false);
    setErrors({});
    setFormMessage("");
  }
  // Add-on choices live here, not in the draft, since they only apply when creating. The
  // picker reports the total extra duration/price and whether every required group is satisfied.
  const [addon, setAddon] = useState<AppointmentAddonSummary>({ ids: [], requiredSkillIds: [], addedMinutes: 0, addedPrice: 0, complete: Boolean(appointment) });
  const handleAddonChange = useCallback((summary: AppointmentAddonSummary) => {
    setAddon(summary);
    setDraft((current) => {
      const eligible = eligibleStaffForServices(options.staff, [current.service.id, ...summary.requiredSkillIds]);
      return eligible.some((member) => member.id === current.staff.id)
        ? current
        : { ...current, staff: eligible[0] ?? current.staff };
    });
  }, [options.staff]);
  // End time is derived from the base service plus any add-on durations, never stored, so it
  // never drifts out of sync with the current selection.
  const effectiveEnd = endTimeFor(draft.startTime, draft.service.durationMinutes + addon.addedMinutes);
  const eligibleStaff = eligibleStaffForServices(options.staff, [draft.service.id, ...addon.requiredSkillIds]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || needsReview) return;
    const submission: AppointmentDraft = { ...draft, endTime: effectiveEnd, addonIds: addon.ids };
    const nextErrors = validateAppointmentDraft(submission, t, lastBookableDate(new Date(), timeZone));
    setErrors(nextErrors);
    setFormMessage("");

    if (Object.keys(nextErrors).length) return;
    // A required add-on group with nothing chosen keeps the submit button disabled; guard here too.
    if (!addon.complete || !eligibleStaff.some((member) => member.id === draft.staff.id)) return;
    if (hasAppointmentConflict(appointments, submission, appointment?.id)) {
      setFormMessage(t("form.conflict"));
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(submission);
    } catch (thrown) {
      setFormMessage(explain(thrown, t("form.saveFailed")));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Backdrop>
        <Modal.Container size="lg" placement="center" scroll="inside">
          <Modal.Dialog style={{ maxWidth: appointment ? "64rem" : "72rem" }} className="w-full overflow-hidden rounded-xl border border-admin-border bg-admin-surface">
            <Modal.CloseTrigger className="rounded-lg" />
            <Modal.Header className="flex flex-row items-center gap-3 border-b border-admin-border px-5 py-4 pr-14">
              <span className="grid size-10 place-items-center rounded-lg bg-admin-soft text-admin-accent"><CalendarDaysIcon className="size-5" /></span>
              <div>
                <Modal.Heading className="text-lg font-bold text-admin-ink">{appointment ? t("form.editTitle") : t("form.addTitle")}</Modal.Heading>
                <p className="mt-0.5 text-xs text-admin-muted">{t("form.subtitle")}</p>
              </div>
            </Modal.Header>
            {missing.length > 0 || customerPrefillMessage ? (
              <>
                <Modal.Body className="px-5 py-6">
                  <p role="alert" className="rounded-lg bg-admin-soft px-3 py-2 text-sm text-admin-ink">
                    {customerPrefillMessage ?? t("form.missing", { items: missing.join(", ") })}
                  </p>
                </Modal.Body>
                <Modal.Footer className="border-t border-admin-border px-5 py-4">
                  <Button type="button" variant="outline" className="rounded-lg border-admin-border" onPress={onClose}>{t("form.close")}</Button>
                </Modal.Footer>
              </>
            ) : !appointment ? (
              <AppointmentCreateForm key={branchId} appointments={appointments} defaultDate={defaultDate} timeZone={timeZone} branchId={branchId} openingHours={openingHours} options={options} initialCustomerId={initialCustomerId} onClose={onClose} onSubmit={onSubmit} onCustomerConfirmed={onCustomerConfirmed} />
            ) : (
            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              {/* The dialog is a flex column that clips what overflows. A plain block
                  form cannot shrink, so this form's body and footer used to be cut off
                  the bottom: the note field and both buttons were unreachable. */}
              <Modal.Body className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2">
                <Field id="appointment-date" label={t("form.date")} error={errors.date} isControlLabelled={false}><AdminDateField id="appointment-date" ariaLabel={t("form.date")} isInvalid={Boolean(errors.date)} describedBy={errors.date ? "appointment-date-error" : undefined} value={draft.date} onChange={(date) => setDraft({ ...draft, date })} /></Field>
                <Field id="appointment-start" label={t("form.startTime")} error={errors.startTime} isControlLabelled={false}><AdminTimeField id="appointment-start" ariaLabel={t("form.startTime")} isInvalid={Boolean(errors.startTime)} describedBy={errors.startTime ? "appointment-start-error" : undefined} value={draft.startTime} onChange={(startTime) => setDraft({ ...draft, startTime })} /></Field>
                <Field id="appointment-end" label={t("form.endTime")} isControlLabelled={false}><p className={`${fieldClassName} flex items-center tabular-nums opacity-70`}>{effectiveEnd}</p></Field>
                {appointment ? (
                  <Field id="appointment-customer" label={t("form.customer")}>
                    <p className={`${fieldClassName} flex items-center gap-2`}>
                      <span className="truncate">{draft.customer.name}</span>
                      {draft.customer.phone ? <span className="shrink-0 tabular-nums text-admin-muted">· {draft.customer.phone}</span> : null}
                    </p>
                  </Field>
                ) : (
                  <div className="sm:col-span-2">
                    <Field id="appointment-customer" label={t("form.customer")} error={errors.customer} isControlLabelled={false}>
                      <AppointmentCustomerPicker
                        branchId={branchId}
                        customers={options.customers}
                        value={draft.customer.id}
                        onChange={(id) => setDraft({ ...draft, customer: options.customers.find((item) => item.id === id) ?? draft.customer })}
                        isInvalid={Boolean(errors.customer)}
                        describedBy={errors.customer ? "appointment-customer-error" : undefined}
                      />
                    </Field>
                  </div>
                )}
                {appointment ? <Field id="appointment-service" label={t("form.service")}><p className={`${fieldClassName} flex items-center`}>{draft.service.name}</p></Field> : <Field id="appointment-service" label={t("form.service")} error={errors.service} isControlLabelled={false}><AdminSelectField label={t("form.service")} fullWidth isInvalid={Boolean(errors.service)} describedBy={errors.service ? "appointment-service-error" : undefined} value={draft.service.id} onChange={(value) => { const service = options.services.find((item) => item.id === value) ?? draft.service; setDraft({ ...draft, service, staff: eligibleStaffForServices(options.staff, [service.id])[0] ?? draft.staff }); }} options={options.services.map((item) => ({ value: item.id, label: item.name }))} /></Field>}
                {!appointment ? <AppointmentAddonPicker key={draft.service.id} serviceId={draft.service.id} branchId={branchId} onChange={handleAddonChange} /> : null}
                <Field id="appointment-staff" label={t("form.staff")} error={errors.staff} isControlLabelled={false}><AdminSelectField label={t("form.staff")} fullWidth isInvalid={Boolean(errors.staff)} describedBy={errors.staff ? "appointment-staff-error" : undefined} value={draft.staff.id} onChange={(value) => setDraft({ ...draft, staff: eligibleStaff.find((item) => item.id === value) ?? draft.staff })} options={eligibleStaff.map((item) => ({ value: item.id, label: item.name }))} /></Field>
                {eligibleStaff.length === 0 ? <p role="alert" className="text-sm text-admin-danger">{t("form.missingStaff")}</p> : null}
                {!appointment ? <div className="sm:col-span-2"><Field id="appointment-note" label={t("form.note")}><textarea id="appointment-note" className={`${fieldClassName} min-h-24 py-2`} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} placeholder={t("form.notePlaceholder")} /></Field></div> : null}
                {appointment && reviewed !== null ? (
                  <label className="flex items-center gap-2 rounded-lg bg-admin-soft p-3 text-sm text-admin-ink sm:col-span-2">
                    <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} className="size-4 accent-admin-accent" />
                    <span role="alert">{t("form.changedElsewhere", { staff: appointment.staff.name, date: appointment.date, time: appointment.startTime })}</span>
                  </label>
                ) : null}
                {formMessage ? <p role="alert" className="rounded-lg bg-admin-soft px-3 py-2 text-sm text-admin-accent sm:col-span-2">{formMessage}</p> : null}
              </Modal.Body>
              <Modal.Footer className="border-t border-admin-border px-5 py-4">
                <Button type="button" variant="outline" className="rounded-lg border-admin-border" isDisabled={submitting} onPress={onClose}>{t("form.close")}</Button>
                <Button type="submit" variant="primary" className="rounded-lg" isDisabled={submitting || needsReview || !addon.complete || !eligibleStaff.some((member) => member.id === draft.staff.id)}>{submitting ? t("form.saving") : appointment ? t("form.save") : t("form.create")}</Button>
              </Modal.Footer>
            </form>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

/**
 * `htmlFor` only associates with a real form control. A Select renders a button
 * trigger, so those fields opt out of the label element and name themselves
 * through the control's own aria-label instead.
 */
function Field({ id, label, error, children, isControlLabelled = true }: Readonly<{ id: string; label: string; error?: string; children: React.ReactNode; isControlLabelled?: boolean }>) {
  const body = <><span className="mb-2 block">{label}</span>{children}{error ? <span id={`${id}-error`} className="mt-1 block text-xs font-normal text-danger">{error}</span> : null}</>;
  const className = "block text-sm font-semibold text-admin-ink";
  return isControlLabelled
    ? <label htmlFor={id} className={className}>{body}</label>
    : <div className={className}>{body}</div>;
}
