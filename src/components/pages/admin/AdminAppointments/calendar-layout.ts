import type { BranchOpeningHours } from "@/lib/branch-opening-hours";

const DEFAULT_DAY_RANGE = { startHour: 9, endHour: 21 } as const;
export const MINUTES_PER_HOUR = 60;

export type DayHourRange = Readonly<{ startHour: number; endHour: number }>;

type CalendarInterval = Readonly<{
  id: string;
  date?: string;
  endDate?: string;
  startTime: string;
  endTime: string;
}>;

export type DayAppointmentLayout<T extends CalendarInterval> = Readonly<{
  appointment: T;
  offsetMinutes: number;
  visibleDurationMinutes: number;
  lane: number;
  laneCount: number;
}>;

type VisibleInterval<T extends CalendarInterval> = Readonly<{
  appointment: T;
  startMinutes: number;
  endMinutes: number;
}>;

function parseTime(time?: string | null): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  return hour * MINUTES_PER_HOUR + minute;
}

function appointmentMinutes(appointment: CalendarInterval) {
  const startMinutes = parseTime(appointment.startTime);
  const endsOnLaterDay = appointment.date && appointment.endDate && appointment.endDate > appointment.date;
  const endMinutes = endsOnLaterDay ? 24 * MINUTES_PER_HOUR : parseTime(appointment.endTime);
  if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) return null;
  return { startMinutes, endMinutes };
}

export function getDayHourRange(
  appointments: readonly CalendarInterval[],
  openingHours?: BranchOpeningHours | null,
): DayHourRange {
  const defaultStart = DEFAULT_DAY_RANGE.startHour * MINUTES_PER_HOUR;
  const defaultEnd = DEFAULT_DAY_RANGE.endHour * MINUTES_PER_HOUR;
  let start = Math.min(defaultStart, parseTime(openingHours?.opensAt) ?? defaultStart);
  let end = Math.max(defaultEnd, parseTime(openingHours?.closesAt) ?? defaultEnd);
  for (const appointment of appointments) {
    const minutes = appointmentMinutes(appointment);
    if (!minutes) continue;
    start = Math.min(start, minutes.startMinutes);
    end = Math.max(end, minutes.endMinutes);
  }
  return { startHour: Math.floor(start / MINUTES_PER_HOUR), endHour: Math.ceil(end / MINUTES_PER_HOUR) };
}

function layoutCluster<T extends CalendarInterval>(
  cluster: readonly VisibleInterval<T>[],
  dayStart: number,
): DayAppointmentLayout<T>[] {
  const laneEnds: number[] = [];
  const assigned = cluster.map((item) => {
    let lane = laneEnds.findIndex((endMinutes) => endMinutes <= item.startMinutes);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.endMinutes);
    } else {
      laneEnds[lane] = item.endMinutes;
    }
    return { item, lane };
  });
  const laneCount = laneEnds.length;

  return assigned.map(({ item, lane }) => ({
    appointment: item.appointment,
    offsetMinutes: item.startMinutes - dayStart,
    visibleDurationMinutes: item.endMinutes - item.startMinutes,
    lane,
    laneCount,
  }));
}

/**
 * Intervals are half-open, so adjacent appointments may share a lane.
 */
export function layoutDayAppointments<T extends CalendarInterval>(
  appointments: readonly T[],
  range: DayHourRange = DEFAULT_DAY_RANGE,
): DayAppointmentLayout<T>[] {
  const dayStart = range.startHour * MINUTES_PER_HOUR;
  const dayEnd = range.endHour * MINUTES_PER_HOUR;
  const visible = appointments
    .map((appointment): VisibleInterval<T> | null => {
      const minutes = appointmentMinutes(appointment);
      if (!minutes) return null;

      const startMinutes = Math.max(minutes.startMinutes, dayStart);
      const endMinutes = Math.min(minutes.endMinutes, dayEnd);
      return endMinutes > startMinutes ? { appointment, startMinutes, endMinutes } : null;
    })
    .filter((item): item is VisibleInterval<T> => item !== null)
    .toSorted(
      (left, right) =>
        left.startMinutes - right.startMinutes ||
        left.endMinutes - right.endMinutes ||
        left.appointment.id.localeCompare(right.appointment.id),
    );

  const result: DayAppointmentLayout<T>[] = [];
  let cluster: VisibleInterval<T>[] = [];
  let clusterEnd = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    result.push(...layoutCluster(cluster, dayStart));
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of visible) {
    if (cluster.length > 0 && item.startMinutes >= clusterEnd) flush();
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.endMinutes);
  }
  flush();

  return result;
}
