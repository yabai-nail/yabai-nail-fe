"use client";

import { useTranslations } from "next-intl";
import { Button } from "@heroui/react";
import { useState } from "react";
import { formatMoney, parseWholeYen } from "@/lib/admin-format";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { todayAtSalon } from "@/lib/salon-date";
import {
  adminService,
  useAdminPermission,
  useStaffCompensation,
  type StaffCompensation,
} from "@/service";

export function StaffCompensationForm({ staffId }: Readonly<{ staffId: string }>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const canWrite = useAdminPermission("staff.compensation.write.branch");
  const query = useStaffCompensation(staffId);
  const compensation = query.data as StaffCompensation | undefined;

  const [baseSalary, setBaseSalary] = useState<string>("");
  const [rate, setRate] = useState<string>("");
  const [appRate, setAppRate] = useState<string>("");
  // The backend requires effectiveFrom and rejects the request outright without
  // it. The form never had this field, so saving a commission rate failed with
  // 422 every time and no staff member could ever be configured.
  const [effectiveFrom, setEffectiveFrom] = useState<string>(() => todayAtSalon());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initialBase = compensation?.baseSalary ?? 0;
  const initialRate = compensation?.commissionRate ?? 60;
  // APP jobs pay their own rate; until the salon sets one the API applies the base rate.
  const initialAppRate = compensation?.appCommissionRate ?? initialRate;
  const effectiveBase = baseSalary === "" ? initialBase : parseWholeYen(baseSalary);
  const effectiveRate = rate === "" ? initialRate : Number(rate);
  const effectiveAppRate = appRate === "" ? initialAppRate : Number(appRate);
  const canSubmit =
    !busy &&
    effectiveBase !== null &&
    Number.isFinite(effectiveBase) &&
    Number.isFinite(effectiveRate) &&
    Number.isFinite(effectiveAppRate) &&
    effectiveFrom !== "";

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await adminService.setStaffCompensation(
        staffId,
        {
          baseSalary: effectiveBase,
          commissionRate: effectiveRate,
          appCommissionRate: effectiveAppRate,
          effectiveFrom,
        },
        // The endpoint is version-checked; without If-Match it answers
        // "If-Match bat buoc." An unconfigured staff member reads back as
        // version 0, which is the correct first-write value.
        compensation?.version ?? 0,
      );
      notifySuccess(tc("compensationSaved"));
      setBaseSalary("");
      setRate("");
      setAppRate("");
      void query.mutate();
    } catch (thrown) {
      setError(explain(thrown, t("compensation.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="staff-compensation-heading" className="min-w-0 space-y-4">
      <h3 id="staff-compensation-heading" className="text-sm font-bold text-admin-ink">
        {t("compensation.heading")}
      </h3>

      {query.isLoading ? (
        <p className="text-xs text-admin-muted">{t("compensation.loading")}</p>
      ) : query.error ? (
        <p role="alert" className="text-xs text-admin-danger">{t("compensation.loadFailed")}</p>
      ) : (
        <dl className="grid grid-cols-1 gap-4 rounded-lg bg-admin-soft p-4 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-admin-muted">{t("compensation.baseSalary")}</dt>
            <dd className="mt-1 wrap-anywhere font-bold tabular-nums text-admin-ink">{formatMoney(initialBase)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-admin-muted">{t("compensation.commission")}</dt>
            <dd className="mt-1 wrap-anywhere font-bold tabular-nums text-admin-accent">{initialRate}%</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-admin-muted">{t("compensation.appCommission")}</dt>
            <dd className="mt-1 wrap-anywhere font-bold tabular-nums text-admin-ink">{initialAppRate}%</dd>
          </div>
        </dl>
      )}

      <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
        <label htmlFor={`${staffId}-base-salary`} className="flex min-w-0 flex-col justify-between gap-2">
          <span className="font-semibold text-admin-ink">{t("compensation.newBaseSalary")}</span>
          <input
            id={`${staffId}-base-salary`}
            inputMode="numeric"
            aria-invalid={effectiveBase === null}
            value={baseSalary}
            onChange={(event) => setBaseSalary(event.target.value)}
            placeholder={formatMoney(initialBase)}
            className="min-h-11 w-full min-w-0 rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-admin-ink"
          />
        </label>
        <label htmlFor={`${staffId}-commission-rate`} className="flex min-w-0 flex-col justify-between gap-2">
          <span className="font-semibold text-admin-ink">{t("compensation.commissionPercent")}</span>
          <input
            id={`${staffId}-commission-rate`}
            type="number"
            min={0}
            max={100}
            value={rate}
            onChange={(event) => setRate(event.target.value)}
            placeholder={`${initialRate}`}
            className="min-h-11 w-full min-w-0 rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-admin-ink"
          />
        </label>
        <label htmlFor={`${staffId}-app-commission-rate`} className="flex min-w-0 flex-col justify-between gap-2">
          <span className="font-semibold text-admin-ink">{t("compensation.appCommissionPercent")}</span>
          <input
            id={`${staffId}-app-commission-rate`}
            type="number"
            min={0}
            max={100}
            value={appRate}
            onChange={(event) => setAppRate(event.target.value)}
            placeholder={`${initialAppRate}`}
            className="min-h-11 w-full min-w-0 rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-admin-ink"
          />
        </label>
      </div>
      <label htmlFor={`${staffId}-effective-from`} className="flex min-w-0 flex-col gap-2 text-sm">
        <span className="font-semibold text-admin-ink">{t("compensation.effectiveFrom")}</span>
        <input
          id={`${staffId}-effective-from`}
          type="date"
          value={effectiveFrom}
          onChange={(event) => setEffectiveFrom(event.target.value)}
          className="min-h-11 w-full min-w-0 rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-admin-ink"
        />
        <span className="text-admin-muted">
          {t("compensation.effectiveHint")}
        </span>
      </label>
      <div className="flex justify-end border-t border-admin-border py-4">
        <Button
          size="sm"
          variant="primary"
          className="min-h-11 w-full rounded-lg px-4 text-sm sm:w-auto"
          onPress={() => void submit()}
          isDisabled={!canWrite || !canSubmit}
        >
          {busy ? t("compensation.saving") : t("compensation.submit")}
        </Button>
      </div>
      {effectiveBase === null ? <p role="alert" className="text-xs text-admin-danger">{t("compensation.salaryInvalid")}</p> : null}
      {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
    </section>
  );
}
