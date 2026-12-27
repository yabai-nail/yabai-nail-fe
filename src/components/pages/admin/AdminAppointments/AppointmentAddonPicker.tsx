"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@heroui/react";
import { formatMoney } from "@/lib/admin-format";
import { useAdminServiceAddons } from "@/service";
import type { AdminServiceAddonGroup, AdminServiceAddonRuleItem } from "@/service";

/**
 * Add-on ("dịch vụ bổ sung") selection for the appointment form. The customer booking flow
 * lets a base service carry add-ons; this brings the same to the admin counter form. Groups,
 * their rules (single/multiple, required, min/max) and per-branch price/duration come from
 * `GET /admin/services/{id}/add-ons`; the backend already accepts the resulting serviceIds and
 * prices them. Group and add-on names come from the config + locale, so no new i18n keys.
 */

export type AppointmentAddonSummary = Readonly<{
  ids: ReadonlyArray<string>;
  requiredSkillIds: ReadonlyArray<string>;
  addedMinutes: number;
  addedPrice: number;
  complete: boolean;
  loadFailed?: boolean;
  items?: ReadonlyArray<{ id: string; name: string; price: number; durationMinutes: number }>;
}>;

function branchConfig(item: AdminServiceAddonRuleItem, branchId: string | null) {
  return branchId ? item.branches.find((branch) => branch.branchId === branchId) : undefined;
}

function itemPrice(item: AdminServiceAddonRuleItem, branchId: string | null): number {
  return branchConfig(item, branchId)?.priceOverride ?? item.addon.price;
}

function itemMinutes(item: AdminServiceAddonRuleItem, branchId: string | null): number {
  return branchConfig(item, branchId)?.durationOverride ?? item.addon.durationMinutes;
}

// A required group must have at least one pick even when minSelections is 0.
function requiredMin(group: AdminServiceAddonGroup): number {
  return group.required ? Math.max(1, group.minSelections) : group.minSelections;
}

export function shouldKeepAddonGroup(group: AdminServiceAddonGroup): boolean {
  return group.items.length > 0 || requiredMin(group) > 0;
}

export function toggleAppointmentAddonSelection(
  group: AdminServiceAddonGroup,
  addonServiceId: string,
  current: ReadonlyArray<string>,
): ReadonlyArray<string> {
  const selected = new Set(current);
  const groupIds = group.items.map((item) => item.addonServiceId);
  if (group.selectionMode === "SINGLE") {
    const withoutGroup = current.filter((id) => !groupIds.includes(id));
    return selected.has(addonServiceId) ? withoutGroup : [...withoutGroup, addonServiceId];
  }
  if (selected.has(addonServiceId)) return current.filter((id) => id !== addonServiceId);
  const chosen = groupIds.filter((id) => selected.has(id)).length;
  return group.maxSelections && chosen >= group.maxSelections ? current : [...current, addonServiceId];
}

export function AppointmentAddonPicker({
  serviceId,
  branchId,
  initialIds = [],
  onChange,
}: Readonly<{
  serviceId: string;
  branchId: string | null;
  initialIds?: ReadonlyArray<string>;
  onChange: (summary: AppointmentAddonSummary) => void;
}>) {
  const locale = useLocale();
  const t = useTranslations("admin.services");
  const tAppointments = useTranslations("admin.appointments");
  const { data, error, mutate, isValidating } = useAdminServiceAddons(serviceId || null);
  const loadFailed = Boolean(error);
  const [selected, setSelected] = useState<ReadonlyArray<string>>(initialIds);

  // Keep an unavailable required group so the form remains incomplete instead of sending an invalid payload.
  const groups = useMemo(() => {
    const source = data?.groups ?? [];
    return source
      .map((group) => ({ ...group, items: group.items.filter((item) => item.addon.active && (branchConfig(item, branchId)?.enabled ?? true)) }))
      .filter(shouldKeepAddonGroup);
  }, [data, branchId]);

  const summarise = useCallback(
    (ids: ReadonlyArray<string>): AppointmentAddonSummary => {
      let addedMinutes = 0;
      let addedPrice = 0;
      for (const group of groups) {
        for (const item of group.items) {
          if (ids.includes(item.addonServiceId)) {
            addedMinutes += itemMinutes(item, branchId);
            addedPrice += itemPrice(item, branchId);
          }
        }
      }
      const complete = !loadFailed && Boolean(data) && groups.every((group) => {
        const count = group.items.filter((item) => ids.includes(item.addonServiceId)).length;
        const withinMax = group.maxSelections ? count <= group.maxSelections : true;
        return count >= requiredMin(group) && withinMax;
      });
      const requiredSkillIds = groups.flatMap((group) => group.items
        .filter((item) => ids.includes(item.addonServiceId) && !item.addon.representsNoSelection)
        .map((item) => item.addonServiceId));
      const items = groups.flatMap((group) => group.items.filter((item) => ids.includes(item.addonServiceId)).map((item) => ({
        id: item.addonServiceId, name: (locale === "ja" ? item.addon.nameJa : item.addon.name) || item.addon.name,
        price: itemPrice(item, branchId), durationMinutes: itemMinutes(item, branchId),
      })));
      return { ids, requiredSkillIds, addedMinutes, addedPrice, complete, loadFailed, items };
    },
    [groups, branchId, data, locale, loadFailed],
  );

  // Keep the form's duration/price/validity in step with the current choice. Choices are reset
  // when the base service changes by remounting via `key` in the form, so no reset effect here.
  useEffect(() => {
    onChange(summarise(selected));
  }, [selected, summarise, onChange]);

  if (loadFailed) {
    return (
      <div role="alert" className="space-y-2 rounded-lg border border-admin-border p-4 text-sm text-admin-danger">
        <p>{t("addons.loadFailed")}</p>
        <Button type="button" variant="outline" className="rounded-lg" isDisabled={isValidating} onPress={() => void mutate()}>{tAppointments("booking.retry")}</Button>
      </div>
    );
  }
  if (groups.length === 0) return null;

  const selectedSet = new Set(selected);

  const toggle = (group: (typeof groups)[number], addonServiceId: string) => {
    setSelected((current) => toggleAppointmentAddonSelection(group, addonServiceId, current));
  };

  const groupName = (group: (typeof groups)[number]) =>
    (locale === "ja" ? group.nameJa : group.nameVi) || group.nameVi || group.code;
  const addonName = (item: AdminServiceAddonRuleItem) =>
    (locale === "ja" ? item.addon.nameJa : item.addon.name) || item.addon.name;

  return (
    <div className="space-y-3 sm:col-span-2">
      {groups.map((group) => {
        const count = group.items.filter((item) => selectedSet.has(item.addonServiceId)).length;
        const unmet = count < requiredMin(group);
        return (
          <fieldset key={group.code} className="rounded-lg border border-admin-border p-3">
            <legend className="px-1 text-sm font-semibold text-admin-ink">
              {groupName(group)}
              {group.required ? <span className={unmet ? "text-admin-danger" : "text-admin-muted"}> *</span> : null}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.items.map((item) => {
                const active = selectedSet.has(item.addonServiceId);
                return (
                  <button
                    key={item.addonServiceId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggle(group, item.addonServiceId)}
                    className={[
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      active
                        ? "border-admin-accent bg-admin-soft text-admin-ink"
                        : "border-admin-border bg-admin-surface text-admin-ink hover:bg-admin-soft",
                    ].join(" ")}
                  >
                    <span className="min-w-0 flex-1 truncate font-normal">{addonName(item)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-admin-muted">
                      {formatMoney(itemPrice(item, branchId))} · {itemMinutes(item, branchId)}′
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
