import { DataText } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";
import type { BranchServiceAddonGroup } from "@/service";

import { minimumSelections } from "./public-booking-addons";

interface PublicServiceAddonPickerProps {
  readonly groups: ReadonlyArray<BranchServiceAddonGroup>;
  readonly selectedOptionIds: ReadonlyArray<string>;
  readonly onToggle: (groupCode: string, optionId: string) => void;
}

export function PublicServiceAddonPicker({
  groups,
  selectedOptionIds,
  onToggle,
}: PublicServiceAddonPickerProps) {
  if (groups.length === 0) return null;
  const selected = new Set(selectedOptionIds);

  return (
    <section aria-label="Tùy chọn dịch vụ" className="mt-8 space-y-6">
      <div>
        <h2 className="t-name">Tùy chọn dịch vụ</h2>
        <p className="t-body mt-2">Chọn đủ các mục bắt buộc trước khi chọn giờ.</p>
      </div>
      {groups.map((group) => {
        const count = group.options.filter((option) => selected.has(option.id)).length;
        const minimum = minimumSelections(group);
        const incomplete = count < minimum;
        const groupName = group.nameVi || group.nameJa || group.code;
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
                ? "Chọn một"
                : `Chọn từ ${minimum} đến ${group.maxSelections}`}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.options.map((option) => {
                const active = selected.has(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={!option.available}
                    aria-pressed={active}
                    onClick={() => onToggle(group.code, option.id)}
                    className={`site-chip min-h-12 flex-wrap justify-between gap-3 px-4 py-3 text-left ${
                      !option.available
                        ? "cursor-not-allowed border-[var(--site-rule)] text-muted"
                        : active
                          ? "border-accent bg-accent-soft text-foreground"
                          : "border-[var(--site-rule)] text-foreground"
                    }`}
                  >
                    <span>
                      <DataText text={option.name} className="block font-medium" />
                      {!option.available ? (
                        <span className="t-small mt-1 block">Hiện không khả dụng</span>
                      ) : null}
                    </span>
                    <span className="t-small ml-auto shrink-0 whitespace-nowrap text-muted">
                      {formatMoney(option.price)} · {option.durationMinutes} phút
                    </span>
                  </button>
                );
              })}
            </div>
            {incomplete ? (
              <p role="alert" className="t-body mt-3 text-danger">
                Vui lòng chọn ít nhất {minimum} tùy chọn.
              </p>
            ) : null}
          </fieldset>
        );
      })}
    </section>
  );
}
