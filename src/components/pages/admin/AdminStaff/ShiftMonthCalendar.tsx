"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";
import type { AdminStaffShift } from "@/service";
import { monthCells } from "./shift-dates";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DAY_FOCUS = "focus-visible:outline-2 focus-visible:outline-admin-accent focus-visible:outline-offset-2";

export function ShiftMonthCalendar({
  shifts,
  month,
  onMonthChange,
  today,
  canWrite,
  onDayWithShift,
  onEmptyDay,
  locale,
}: Readonly<{
  shifts: AdminStaffShift[];
  month: string;
  onMonthChange: (month: string) => void;
  today: string;
  canWrite: boolean;
  onDayWithShift: (shift: AdminStaffShift) => void;
  onEmptyDay: (date: string) => void;
  locale: string;
}>) {
  const t = useTranslations("admin.staff.shifts.calendar");
  const [year, monthNumber] = month.split("-").map(Number);
  const cells = monthCells(year, monthNumber - 1);
  // Complete the final week without suggesting that adjacent months were loaded.
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, monthNumber - 1, 1, 12)));
  const monthLabel = new Intl.DateTimeFormat(locale, { month: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, monthNumber - 1, 1, 12)));
  const byDate = new Map<string, AdminStaffShift[]>();
  for (const shift of shifts) {
    const day = byDate.get(shift.localDate) ?? [];
    day.push(shift);
    byDate.set(shift.localDate, day);
  }

  function stepMonth(offset: number) {
    onMonthChange(new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7));
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const offset = offsets[event.key];
    if (offset === undefined || !(event.target instanceof HTMLButtonElement)) return;
    const date = event.target.closest<HTMLElement>("[data-date]")?.dataset.date;
    if (!date) return;
    event.preventDefault();
    for (let index = cells.indexOf(date) + offset; index >= 0 && index < cells.length; index += offset) {
      const next = event.currentTarget.querySelector<HTMLButtonElement>(`[data-date="${cells[index]}"] button:not(:disabled)`);
      if (next) {
        next.focus();
        return;
      }
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button isIconOnly size="sm" variant="ghost" className="max-md:size-11" aria-label={t("previousMonth")} onPress={() => stepMonth(-1)}>
          <ChevronLeftIcon className="size-4" />
        </Button>
        <span aria-live="polite" className="text-center text-sm font-semibold capitalize text-admin-ink">{title}</span>
        <Button isIconOnly size="sm" variant="ghost" className="max-md:size-11" aria-label={t("nextMonth")} onPress={() => stepMonth(1)}>
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>

      <div role="grid" aria-label={t("gridLabel", { month: monthLabel })} onKeyDown={moveFocus} className="space-y-1">
        <div role="row" className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} role="columnheader" className="py-2 text-center text-xs font-semibold text-admin-muted">
              {t(`weekdays.${weekday}`)}
            </div>
          ))}
        </div>
        {weeks.map((week, weekIndex) => (
          <div key={weekIndex} role="row" className="grid grid-cols-7 gap-1">
            {week.map((date, dayIndex) => {
              if (!date) return <div key={`blank-${dayIndex}`} role="gridcell" />;
              const dayShifts = byDate.get(date) ?? [];
              const isToday = date === today;
              const shortDate = `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;
              const dayNumber = (
                <span className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${isToday ? "bg-admin-accent text-admin-on-accent" : "text-admin-ink"}`}>
                  {Number(date.slice(8))}
                </span>
              );
              return (
                <div
                  key={date}
                  role="gridcell"
                  data-date={date}
                  aria-current={isToday ? "date" : undefined}
                  className={`min-w-0 rounded-lg border bg-admin-surface ${isToday ? "border-admin-accent" : "border-admin-border"}`}
                >
                  {dayShifts.length === 0 ? (
                    <button
                      type="button"
                      disabled={!canWrite || date < today}
                      aria-label={t("addOn", { date: shortDate })}
                      onClick={() => onEmptyDay(date)}
                      className={`flex min-h-20 w-full flex-col items-start rounded-lg p-1 text-left enabled:hover:bg-admin-soft disabled:cursor-default md:p-2 ${DAY_FOCUS}`}
                    >
                      {dayNumber}
                    </button>
                  ) : dayShifts.map((shift, shiftIndex) => {
                    const leave = shift.type === "LEAVE";
                    const pending = shift.approvalStatus === "PENDING";
                    const start = shift.startLocalTime.slice(0, 5);
                    const end = shift.endLocalTime.slice(0, 5);
                    const label = `${shortDate} ${leave ? t("leave") : `${start}–${end}`}${pending ? ` · ${t("pending")}` : ""}`;
                    return (
                      <button
                        key={shift.id}
                        type="button"
                        aria-label={label}
                        title={label}
                        onClick={() => onDayWithShift(shift)}
                        className={`flex w-full min-w-0 flex-col items-start gap-1 rounded-lg p-1 text-left hover:bg-admin-soft md:p-2 ${shiftIndex === 0 ? "min-h-20" : "min-h-11"} ${DAY_FOCUS}`}
                      >
                        {shiftIndex === 0 ? dayNumber : null}
                        <span className={`flex w-full min-w-0 items-start justify-center gap-0.5 rounded-md border px-0.5 py-1 text-[9px] font-medium leading-tight tabular-nums text-admin-ink md:gap-1 md:px-1 md:text-[11px] ${pending ? "border-dashed border-admin-warning bg-admin-warning/10" : leave ? "border-admin-border bg-admin-border/30" : "border-admin-accent/20 bg-admin-soft"}`}>
                          <span aria-hidden="true" className={`mt-1 size-1 shrink-0 rounded-full md:size-1.5 ${pending ? "bg-admin-warning" : leave ? "bg-admin-muted" : "bg-admin-accent"}`} />
                          {leave ? <span className="min-w-0 break-words">{t("leave")}</span> : (
                            <span className="flex min-w-0 flex-col lg:flex-row">
                              <span>{start}</span><span className="hidden lg:inline">–</span><span>{end}</span>
                            </span>
                          )}
                        </span>
                        {pending ? <span className="hidden max-w-full text-[10px] leading-tight text-admin-muted md:block">{t("pending")}</span> : null}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-admin-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-full bg-admin-accent" />{t("today")}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-sm bg-admin-muted" />{t("leave")}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2 rounded-sm border border-dashed border-admin-warning bg-admin-warning/10" />{t("pending")}</span>
      </div>
    </div>
  );
}
