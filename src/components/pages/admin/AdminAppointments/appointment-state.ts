import type { Translator } from "@/i18n/config";
import { isoDateInTimeZone } from "@/lib/salon-date";
import type {
  Appointment,
  AppointmentCustomer,
  AppointmentDraft,
  AppointmentStaff,
  AppointmentStatusFilter,
} from "./data";

export function initialAppointmentCustomer(customers: ReadonlyArray<AppointmentCustomer>, customerId?: string): AppointmentCustomer {
  // An explicit message customer must never fall back to an unrelated first row.
  return (customerId ? customers.find((customer) => customer.id === customerId) : customers[0])
    ?? { id: "", name: "", initials: "", phone: "", birthday: "", segment: "regular", preference: "", visits: 0, totalSpend: 0 };
}

export function eligibleStaffForServices(staff: ReadonlyArray<AppointmentStaff>, serviceIds: ReadonlyArray<string>) {
  return staff.filter((member) => serviceIds.every((id) => member.serviceIds?.includes(id)));
}

export type AppointmentDraftErrors = Partial<
  Record<"date" | "startTime" | "endTime" | "customer" | "service" | "staff", string>
>;

const timeToMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export function filterAppointments(
  appointments: ReadonlyArray<Appointment>,
  filter: { readonly date: string; readonly status: AppointmentStatusFilter },
) {
  return appointments
    .filter(
      (appointment) =>
        appointment.date === filter.date &&
        (filter.status === "all" || appointment.status === filter.status),
    )
    .toSorted((left, right) => left.startTime.localeCompare(right.startTime));
}

export function getAppointmentsInRange(
  appointments: ReadonlyArray<Appointment>,
  startDate: string,
  endDate: string,
) {
  return appointments
    .filter(
      (appointment) => appointment.date >= startDate && appointment.date <= endDate,
    )
    .toSorted(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        left.startTime.localeCompare(right.startTime),
    );
}

export function getAppointmentSummary(appointments: ReadonlyArray<Appointment>) {
  return appointments.reduce(
    (summary, appointment) => ({
      ...summary,
      total: summary.total + 1,
      [appointment.status]: summary[appointment.status] + 1,
    }),
    // Every status is seeded: an unseeded key made summary[status] undefined and
    // the tile rendered NaN the moment the API returned a state the old three-way
    // union did not cover.
    {
      total: 0,
      confirmed: 0,
      pending: 0,
      cancelled: 0,
      checked_in: 0,
      in_service: 0,
      awaiting_payment: 0,
      completed: 0,
      no_show: 0,
      expired: 0,
    },
  );
}

/**
 * `lastBookableDate` is the salon-local day BOOKING_HORIZON_DAYS from now: the API refuses a salon
 * booking or reschedule further out (CLIENT-37, 422 OUTSIDE_BOOKING_WINDOW).
 */
export function validateAppointmentDraft(draft: AppointmentDraft, t: Translator, lastBookableDate?: string) {
  const errors: AppointmentDraftErrors = {};

  if (!draft.date) errors.date = t("validation.date");
  else if (lastBookableDate && draft.date > lastBookableDate) errors.date = t("validation.dateBeyondWindow", { days: BOOKING_HORIZON_DAYS });
  if (!draft.startTime) errors.startTime = t("validation.startTime");
  if (!draft.endTime) errors.endTime = t("validation.endTime");
  if (!draft.customer.id) errors.customer = t("validation.customer");
  if (!draft.service.id) errors.service = t("validation.service");
  if (!draft.staff.id) errors.staff = t("validation.staff");

  if (
    draft.startTime &&
    draft.endTime &&
    timeToMinutes(draft.endTime) <= timeToMinutes(draft.startTime)
  ) {
    errors.endTime = t("validation.endAfterStart");
  }

  // The API takes starts on the 15-minute grid only (422 otherwise); an old off-grid
  // appointment being moved has to land on it too.
  if (draft.startTime && !errors.startTime && timeToMinutes(draft.startTime) % BOOKING_GRID_MINUTES !== 0) {
    errors.startTime = t("validation.startTimeGrid");
  }

  return errors;
}

/** Starts must sit on this grid, as the API requires. */
export const BOOKING_GRID_MINUTES = 15;

/** How far ahead the salon may book or move a visit, as the API allows. */
export const BOOKING_HORIZON_DAYS = 60;

/** The salon-local day BOOKING_HORIZON_DAYS after `now`: the last day the form accepts. */
export function lastBookableDate(now: Date, timeZone?: string): string {
  return isoDateInTimeZone(new Date(now.getTime() + BOOKING_HORIZON_DAYS * 86_400_000), timeZone);
}

/** Kept free after a technician's appointment before the next can start (the API's turnaround). */
export const STAFF_TURNAROUND_MINUTES = 30;

/** Statuses whose time the API has given back: they no longer hold the technician. */
const RELEASED_STATUSES: ReadonlySet<Appointment["status"]> = new Set(["cancelled", "no_show", "expired"]);

/**
 * The console's own early warning for a double booking, held to the API's rule (CLIENT-31):
 * each appointment keeps its technician for its duration plus the 30-minute turnaround, and a
 * cancelled, no-show or expired one keeps nobody. It only sees the loaded range; the API's
 * answer (SLOT_NO_LONGER_AVAILABLE) still decides.
 */
export function hasAppointmentConflict(
  appointments: ReadonlyArray<Appointment>,
  draft: AppointmentDraft,
  excludeId?: string,
) {
  const draftStart = timeToMinutes(draft.startTime);
  const draftEnd = timeToMinutes(draft.endTime);

  return appointments.some((appointment) => {
    if (
      appointment.id === excludeId ||
      RELEASED_STATUSES.has(appointment.status) ||
      appointment.date !== draft.date ||
      appointment.staff.id !== draft.staff.id
    ) {
      return false;
    }

    const appointmentStart = timeToMinutes(appointment.startTime);
    const appointmentEnd = timeToMinutes(appointment.endTime);
    return draftStart < appointmentEnd + STAFF_TURNAROUND_MINUTES && draftEnd + STAFF_TURNAROUND_MINUTES > appointmentStart;
  });
}

export function createAppointment(
  appointments: ReadonlyArray<Appointment>,
  draft: AppointmentDraft,
  id: string,
) {
  return [...appointments, { id, ...draft }];
}

export function updateAppointment(
  appointments: ReadonlyArray<Appointment>,
  id: string,
  draft: AppointmentDraft,
) {
  return appointments.map((appointment) =>
    appointment.id === id ? { id, ...draft } : appointment,
  );
}

export function cancelAppointment(
  appointments: ReadonlyArray<Appointment>,
  id: string,
) {
  return appointments.map((appointment) =>
    appointment.id === id ? { ...appointment, status: "cancelled" as const } : appointment,
  );
}
