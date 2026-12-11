import { ApiClientError } from "@/service";

/** C4: approving leave that overlaps bookings is refused until the manager says what happens to them. */
export const LEAVE_NEEDS_RESOLUTION_CODE = "LEAVE_APPROVAL_REQUIRES_RESOLUTION";
/** C4 / CLIENT-9: a booking already checked in or in service cannot be cancelled for leave, only reassigned. */
export const LEAVE_HAS_STARTED_CODE = "LEAVE_HAS_STARTED_APPOINTMENTS";
/** C1: a shift change or delete that would leave open bookings without cover. */
export const SHIFT_HAS_APPOINTMENTS_CODE = "SHIFT_HAS_APPOINTMENTS";

/** The bookings a refusal with `code` names, or null when the error is something else. */
export function refusedBookings(thrown: unknown, code: string): ReadonlyArray<string> | null {
  if (!(thrown instanceof ApiClientError) || thrown.code !== code) return null;
  return thrown.affectedAppointmentIds ?? [];
}
