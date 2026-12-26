"use client";

import { useTranslations } from "next-intl";
import { Button } from "@heroui/react";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import {
  adminService,
  ApiClientError,
  useAdminPermission,
  useAdminServices,
  useStaffSkills,
} from "@/service";
import { RefusedBookingLinks } from "./RefusedBookingLinks";
import { refusedBookings } from "./shift-refusals";

const SKILL_IN_USE_CODE = "SKILL_IN_USE";

// Reads the org service catalog and the staff's current skill grants,
// merges them into a checkbox list, and PUTs the whole set.
export function StaffSkillsPanel({
  staffId,
  staffVersion,
  onSaved,
}: Readonly<{ staffId: string; staffVersion?: number; onSaved?: () => void }>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const tRecord = useTranslations("admin.recordDetail");
  const tServices = useTranslations("admin.services.table");
  const explain = useApiErrorText();
  const canWrite = useAdminPermission("staff.skill.write.branch");
  const services = useAdminServices();
  const skills = useStaffSkills(staffId);
  const loadError = services.error || skills.error;
  const ready = !loadError && !services.isLoading && !skills.isLoading && !!services.data && !!skills.data;
  const grantedIds = useMemo<Set<string>>(
    // The endpoint answers { staffId, skills, version } — not the { items }
    // envelope the rest of the admin lists use — and each entry is keyed by
    // skillId. Reading `.items` and `.serviceId` meant the granted set was
    // always empty, so a staff member's existing skills never showed as ticked
    // and saving silently dropped every one of them.
    () => new Set((skills.data?.skills ?? []).map((skill) => skill.skillId)),
    [skills.data],
  );

  const [selected, setSelected] = useState<Set<string> | null>(null);
  const currentSet = selected ?? grantedIds;
  const dirty = selected !== null;
  // Only active services can be granted as skills — the backend rejects the whole set if any id
  // is an inactive (or unknown) service. So never list inactive ones, nor let "select all" tick them.
  const skillServices = useMemo(() => (services.data?.items ?? []).filter((service) => service.active), [services.data]);
  const allServiceIds = useMemo(() => skillServices.map((service) => service.id), [skillServices]);
  const allChecked = allServiceIds.length > 0 && allServiceIds.every((id) => currentSet.has(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needed, setNeeded] = useState<ReadonlyArray<string>>([]);

  function toggle(id: string) {
    const base = new Set(currentSet);
    if (base.has(id)) base.delete(id);
    else base.add(id);
    setSelected(base);
  }

  async function submit() {
    if (!ready || !canWrite || !dirty || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Only persist active services: a grant for a since-deactivated service is invisible in the
      // active-only list yet would fail the backend's active-services check and block every save.
      const activeIds = new Set(allServiceIds);
      // A grant for a paused service the list leaves out is kept by the API, with its level (CLIENT-25).
      await adminService.setStaffSkills(
        staffId,
        { skills: [...currentSet].filter((id) => activeIds.has(id)).map((skillId) => ({ skillId })) },
        // C3 / CLIENT-21: the skill set answers with the staff row's version, which every staff
        // write bumps. The higher of the two reads is the current one, whichever wrote last.
        Math.max(skills.data?.version ?? 0, staffVersion ?? 0) || undefined,
        [SKILL_IN_USE_CODE],
      );
      notifySuccess(tc("skillsSaved"));
      setSelected(null);
      void skills.mutate();
      onSaved?.();
    } catch (thrown) {
      const inUse = refusedBookings(thrown, SKILL_IN_USE_CODE);
      setNeeded(inUse ?? []);
      setError(inUse !== null ? t("skills.inUse", { count: inUse.length }) : explain(thrown, t("skills.saveFailed")));
      // Changed elsewhere: reload both reads so the next save carries the current version.
      if (thrown instanceof ApiClientError && thrown.status === 412) {
        void skills.mutate();
        onSaved?.();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="staff-skills-heading" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="staff-skills-heading" className="text-sm font-bold text-admin-ink">{t("skills.heading")}</h3>
        {ready && canWrite && allServiceIds.length > 0 ? (
          <Button
            size="sm"
            variant="ghost"
            className="min-h-11 rounded-lg px-4 text-sm"
            isDisabled={busy}
            onPress={() => setSelected(allChecked ? new Set() : new Set(allServiceIds))}
          >
            {allChecked ? t("skills.clearAll") : t("skills.selectAll")}
          </Button>
        ) : null}
      </div>

      {loadError ? (
        <p role="alert" className="text-sm text-admin-danger">{services.error ? t("skills.loadFailed") : tRecord("error")}</p>
      ) : !ready ? (
        <p className="text-sm text-admin-muted">{t("compensation.loading")}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
          {(services.data?.items ?? []).map((service) => (
            <li key={service.id} className="min-w-0 border-b border-admin-border">
              <label className={`grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2 ${service.active ? "cursor-pointer hover:bg-admin-soft" : "cursor-not-allowed opacity-60"}`}>
                <input
                  type="checkbox" className="size-5 accent-admin-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent"
                  checked={currentSet.has(service.id)}
                  disabled={!canWrite || !service.active}
                  onChange={() => toggle(service.id)}
                />
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 wrap-anywhere text-admin-ink">{service.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                      service.active ? "bg-admin-success/15 text-admin-success" : "bg-admin-soft text-admin-muted"
                    }`}
                  >
                    {service.active ? t("skills.active") : t("skills.inactive")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-right tabular-nums text-admin-muted">
                  {typeof service.durationMinutes === "number" ? (
                    <span className="min-w-8">{tServices("durationValue", { minutes: service.durationMinutes })}</span>
                  ) : null}
                  {typeof service.price === "number" ? (
                    <span className="min-w-16">{formatMoney(service.price)}</span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="flex w-full justify-end border-t border-admin-border bg-admin-surface py-4">
        <Button
          size="sm"
          variant="primary"
          className="min-h-11 w-full rounded-lg px-4 text-sm md:w-auto"
          onPress={() => void submit()}
          isDisabled={!ready || !canWrite || !dirty || busy}
        >
          {busy ? t("compensation.saving") : t("skills.submit")}
        </Button>
      </div>
      {error ? <p role="alert" className="text-sm text-admin-danger">{error}</p> : null}
      {error ? <RefusedBookingLinks ids={needed} /> : null}
    </section>
  );
}
