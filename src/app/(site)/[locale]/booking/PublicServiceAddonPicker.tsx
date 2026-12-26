import { useTranslations } from "next-intl";

import { DataText } from "@/components/site";
import { pickLocalized } from "@/components/site/data";
import { formatPrice } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import type { BranchServiceAddonGroup } from "@/service";

import { minimumSelections, togglePublicAddonSelection } from "./public-booking-addons";

interface PublicServiceAddonPickerProps {
  readonly groups: ReadonlyArray<BranchServiceAddonGroup>;
  readonly selectedOptionIds: ReadonlyArray<string>;
  readonly disabled?: boolean;
  readonly onToggle: (groupCode: string, optionId: string) => void;
}

export function PublicServiceAddonPicker({
  groups,
  selectedOptionIds,
  disabled,
  onToggle,
}: PublicServiceAddonPickerProps) {
  const t = useTranslations("site.booking.addons");
  const locale = useSiteLocale();
  if (groups.length === 0) return null;
  const selected = new Set(selectedOptionIds);

  return (
    <section aria-label={t("label")} className="mt-8 space-y-6">
      <div>
        <h2 className="t-name">{t("heading")}</h2>
        <p className="t-body mt-2">{t("instructions")}</p>
      </div>
      {groups.map((group) => {
        const count = group.options.filter((option) => selected.has(option.id)).length;
        const minimum = minimumSelections(group);
        const incomplete = count < minimum;
        // Never the raw code (NAIL_REMOVAL): a group without names reads as the generic label.
        const groupName =
          pickLocalized(locale, { ja: [group.nameJa, group.nameVi], vi: [group.nameVi, group.nameJa] }) ??
          t("groupFallback");
        return (
          <fieldset key={group.code} className="site-rule-bottom min-w-0 pb-6">
            <legend className="t-body mb-3 font-medium">
              <DataText text={groupName} />
              {minimum > 0 ? (
                <span className={incomplete ? "text-danger" : "text-muted"}> *</span>
              ) : null}
            </legend>
            <p className="t-small mb-4 text-muted">
              {group.selectionMode === "SINGLE"
                ? t("chooseOne")
                : t("chooseRange", { minimum, maximum: group.maxSelections })}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.options.map((option) => {
                const active = selected.has(option.id);
                // At the limit, replacements (including "none") can still be valid.
                const blocked = !option.available || (
                  group.selectionMode === "MULTIPLE" && !active && count >= group.maxSelections &&
                  togglePublicAddonSelection([group], group.code, option.id, selectedOptionIds) === selectedOptionIds
                );
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={disabled || blocked}
                    aria-pressed={active}
                    onClick={() => onToggle(group.code, option.id)}
                    className={`site-chip min-h-12 flex-wrap justify-between gap-3 px-4 py-3 text-left ${
                      blocked
                        ? "cursor-not-allowed border-[var(--site-rule)] text-muted"
                        : active
                          ? "border-accent bg-accent-soft text-foreground"
                          : "border-[var(--site-rule)] text-foreground"
                    }`}
                  >
                    <span>
                      <DataText
                        text={
                          pickLocalized(locale, { ja: [option.nameJa, option.name], vi: [option.name, option.nameJa] }) ??
                          option.name
                        }
                        className="block font-medium"
                      />
                      {!option.available ? (
                        <span className="t-small mt-1 block">{t("unavailable")}</span>
                      ) : null}
                    </span>
                    <span className="t-small ml-auto shrink-0 whitespace-nowrap text-muted">
                      {t("priceDuration", { price: formatPrice(option.price, locale), minutes: option.durationMinutes })}
                    </span>
                  </button>
                );
              })}
            </div>
            {incomplete ? (
              <p role="alert" className="t-body mt-3 text-danger">
                {t("minimumRequired", { minimum })}
              </p>
            ) : null}
          </fieldset>
        );
      })}
    </section>
  );
}
