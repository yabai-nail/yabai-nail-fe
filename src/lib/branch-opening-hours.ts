/** Optional until every branch endpoint has deployed the opening-hours contract. */
export interface BranchOpeningHours {
  readonly opensAt?: string | null;
  readonly closesAt?: string | null;
}

export function branchOpeningHours(branch?: BranchOpeningHours | null) {
  return { opensAt: branch?.opensAt ?? "09:00", closesAt: branch?.closesAt ?? "23:00" };
}

export function formatBranchOpeningHours(branch?: BranchOpeningHours | null): string {
  const { opensAt, closesAt } = branchOpeningHours(branch);
  return `${opensAt} – ${closesAt}`;
}

export const openingHourOptions = Array.from({ length: 96 }, (_, index) => {
  const value = `${String(Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`;
  return { value, label: value };
});

export function openingHoursError(opensAt: string, closesAt: string): "hoursInvalid" | "hoursOrderInvalid" | null {
  const quarterHour = /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/;
  if (!quarterHour.test(opensAt) || !quarterHour.test(closesAt)) return "hoursInvalid";
  return opensAt < closesAt ? null : "hoursOrderInvalid";
}