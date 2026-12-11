"use client";

import { useTranslations } from "next-intl";
import { Button } from "@heroui/react";
import { useMemo, useState } from "react";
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
  const explain = useApiErrorText();
  const canWrite = useAdminPermission("staff.skill.write.branch");
  const services = useAdminServices();
  const skills = useStaffSkills(staffId);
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
    <section aria-labelledby="staff-skills-heading" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="staff-skills-heading" className="text-sm font-bold text-admin-ink">{t("skills.heading")}</h3>
        {canWrite && allServiceIds.length > 0 ? (
          <Button
            size="sm"
            variant="ghost"
            className="rounded-lg"
            isDisabled={busy}
            onPress={() => setSelected(allChecked ? new Set() : new Set(allServiceIds))}
          >
            {allChecked ? t("skills.clearAll") : t("skills.selectAll")}
          </Button>
        ) : null}
      </div>

      {services.isLoading || skills.isLoading ? (
        <p className="text-xs text-admin-muted">{t("compensation.loading")}</p>
      ) : services.error ? (
        <p role="alert" className="text-xs text-admin-danger">{t("skills.loadFailed")}</p>
      ) : (
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-admin-border p-2 text-xs">
          {(services.data?.items ?? []).map((service) => (
            <li key={service.id}>
              <label className={`flex items-center gap-2 ${service.active ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
                <input
                  type="checkbox" className="accent-admin-accent"
                  checked={currentSet.has(service.id)}
                  disabled={!canWrite || !service.active}
                  onChange={() => toggle(service.id)}
                />
                <span className="flex-1 truncate text-admin-ink">{service.name}</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[0.6rem] font-semibold ${
                    service.active ? "bg-admin-success/15 text-admin-success" : "bg-admin-soft text-admin-muted"
                  }`}
                >
                  {service.active ? t("skills.active") : t("skills.inactive")}
                </span>
                {typeof service.durationMinutes === "number" ? (
                  <span className="text-[0.65rem] text-admin-muted">{service.durationMinutes}p</span>
                ) : null}
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="primary"
          className="rounded-lg"
          onPress={() => void submit()}
          isDisabled={!canWrite || !dirty || busy}
        >
          {busy ? t("compensation.saving") : t("skills.submit")}
        </Button>
      </div>
      {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
      {error ? <RefusedBookingLinks ids={needed} /> : null}
    </section>
  );
}
