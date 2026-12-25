import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useApiErrorText } from "@/lib/api-error-text";
import { adminService } from "@/service";

/**
 * Asks for the number the customer says, once. The customer typed the stored one themselves, so it
 * may be a stranger's; typing it again here is what tells the two apart.
 */
export function CustomerPhoneConfirm({ branchId, customerId, onConfirmed }: Readonly<{
  branchId: string;
  customerId: string;
  onConfirmed: () => void;
}>) {
  const t = useTranslations("admin.appointments");
  const explain = useApiErrorText();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminService.confirmCustomerPhone(branchId, customerId, phone.trim());
      onConfirmed();
    } catch (thrown) {
      setError(explain(thrown, t("phoneConfirm.failed")));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-admin-border bg-admin-soft p-3 text-sm text-admin-ink">
      <p>{t("phoneConfirm.explain")}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-xs font-semibold">
          {t("phoneConfirm.label")}
          <input
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            // Enter belongs to the booking form around this field.
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (phone.trim() && !busy) void confirm(); } }}
            className="mt-1 min-h-10 w-full rounded-lg border border-admin-border bg-admin-surface px-3 text-sm font-normal"
          />
        </label>
        <Button type="button" variant="primary" className="rounded-lg" isDisabled={busy || !phone.trim()} onPress={() => void confirm()}>{busy ? t("phoneConfirm.busy") : t("phoneConfirm.submit")}</Button>
      </div>
      {error ? <p role="alert" className="text-admin-danger">{error}</p> : null}
    </div>
  );
}
