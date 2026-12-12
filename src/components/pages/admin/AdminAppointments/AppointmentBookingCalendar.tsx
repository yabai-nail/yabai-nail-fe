import { useState } from "react";
import { Button, Calendar, I18nProvider } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { useLocale, useTranslations } from "next-intl";

export function AppointmentBookingCalendar({ value, min, max, onChange, isDisabled }: Readonly<{
  value: string; min: string; max: string; onChange: (value: string) => void; isDisabled: boolean;
}>) {
  const locale = useLocale();
  const t = useTranslations("admin.appointments");
  const selected = parseDate(value);
  const [focused, setFocused] = useState(selected);
  const today = parseDate(min);
  const tomorrow = today.add({ days: 1 });
  const tomorrowDisabled = isDisabled || tomorrow.toString() > max;
  function pick(value: typeof selected) {
    setFocused(value);
    onChange(value.toString());
  }
  return (
    <div className="space-y-2">
      <I18nProvider locale={locale}>
        <Calendar aria-label={t("form.date")} value={selected} focusedValue={focused} onFocusChange={setFocused}
          onChange={pick} minValue={today} maxValue={parseDate(max)} firstDayOfWeek="mon" isDisabled={isDisabled}
          className="w-full rounded-xl border border-admin-border bg-admin-surface p-3">
          <Calendar.Header>
            <Calendar.NavButton slot="previous" />
            <Calendar.Heading />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid>
            <Calendar.GridHeader>{(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}</Calendar.GridHeader>
            <Calendar.GridBody>{(day) => <Calendar.Cell date={day} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </I18nProvider>
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" className="flex-1 rounded-lg" isDisabled={isDisabled} onPress={() => pick(today)}>{t("booking.today")}</Button>
        <Button type="button" size="sm" variant="outline" className="flex-1 rounded-lg" isDisabled={tomorrowDisabled} onPress={() => pick(tomorrow)}>{t("booking.tomorrow")}</Button>
      </div>
    </div>
  );
}
