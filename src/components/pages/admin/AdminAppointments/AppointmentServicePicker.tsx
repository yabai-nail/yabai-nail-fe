import { useRef, useState } from "react";
import { Button, ListBox, SearchField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { formatMoney } from "@/lib/admin-format";
import type { AppointmentService } from "./data";

/** Vietnamese d-with-stroke does not decompose with the combining accents. */
export function bookingSearchText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").replace(/\u0111/gi, "d").toLowerCase().trim();
}

export function AppointmentServicePicker({ services, value, onChange, isDisabled }: Readonly<{
  services: ReadonlyArray<AppointmentService>; value: string; onChange: (service: AppointmentService) => void; isDisabled: boolean;
}>) {
  const t = useTranslations("admin.appointments");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const categories = [...new Map(services.filter((service) => service.categoryId && service.categoryName)
    .map((service) => [service.categoryId!, service.categoryName!])).entries()];
  const filtered = services.filter((service) => (!category || service.categoryId === category)
    && bookingSearchText(service.name).includes(bookingSearchText(query)));
  return (
    <div className="space-y-3">
      <SearchField aria-label={t("booking.searchServices")} value={query} onChange={setQuery} isDisabled={isDisabled}>
        <SearchField.Group className="rounded-lg border border-admin-border bg-admin-surface">
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t("booking.searchServices")} onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const items = list.current?.querySelectorAll<HTMLElement>('[role="option"]');
              (event.key === "ArrowDown" ? items?.[0] : items?.[items.length - 1])?.focus();
            }
          }} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      {categories.length ? <div role="group" aria-label={t("booking.serviceCategories")} className="flex flex-wrap gap-2">
        {[["", t("booking.allCategories")], ...categories].map(([id, name]) => (
          <Button key={id} type="button" size="sm" variant={category === (id || null) ? "primary" : "outline"}
            aria-pressed={category === (id || null)} className="h-8 rounded-full px-3 text-xs" isDisabled={isDisabled} onPress={() => setCategory(id || null)}>{name}</Button>
        ))}
      </div> : null}
      <ListBox ref={list} aria-label={t("form.service")} selectionMode="single" selectionBehavior="replace" disallowEmptySelection
        selectedKeys={[value]} disabledKeys={isDisabled ? services.map((service) => service.id) : []}
        onSelectionChange={(keys) => {
          const selected = services.find((service) => keys !== "all" && keys.has(service.id));
          if (selected && selected.id !== value) onChange(selected);
        }} items={filtered} className="h-64 max-h-80 overflow-y-auto rounded-lg border border-admin-border bg-admin-surface p-1"
        renderEmptyState={() => <p role="status" className="p-4 text-sm text-admin-muted">{t("booking.noServiceResults")}</p>}>
        {(service) => <ListBox.Item id={service.id} textValue={service.name} className="flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 text-admin-ink data-[selected=true]:bg-admin-soft">
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{service.name}</span><span className="text-xs text-admin-muted">{t("booking.minutes", { count: service.durationMinutes })}</span></span>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(service.unitPrice ?? 0)}</span>
          <ListBox.ItemIndicator />
        </ListBox.Item>}
      </ListBox>
    </div>
  );
}
