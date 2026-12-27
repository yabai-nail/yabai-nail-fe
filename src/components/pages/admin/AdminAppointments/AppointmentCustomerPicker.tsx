"use client";

import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useAdminCustomerLookup } from "@/service";
import type { AppointmentCustomer } from "./data";

/**
 * CLIENT-35: the customer list masks phones for everyone but the owner, so a full number typed at
 * the counter never matches locally. The customer lookup matches it against the stored number,
 * and only a complete one (BR-46), so a full number also asks the lookup which customers it finds.
 */
export function serverPhoneQuery(query: string): string | null {
  const digits = query.replace(/\D/g, "");
  return /^[\d\s()+-]+$/.test(query.trim()) && digits.length >= 10 ? digits : null;
}

/**
 * Customer chooser for the appointment form, shown as a searchable table of name + phone
 * rather than a name-only dropdown: two customers can share a name, so the phone is what tells
 * them apart. Search matches the name or the phone (digits only, so spacing/format never hides
 * a match). Selection is the same customer id the old select produced.
 */
export function AppointmentCustomerPicker({
  branchId = null,
  customers,
  value,
  onChange,
  isInvalid,
  describedBy,
}: Readonly<{
  branchId?: string | null;
  customers: ReadonlyArray<AppointmentCustomer>;
  value: string;
  onChange: (id: string) => void;
  isInvalid?: boolean;
  describedBy?: string;
}>) {
  const t = useTranslations("admin.appointments");
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  const phoneQuery = serverPhoneQuery(query);
  const found = useAdminCustomerLookup(phoneQuery ? branchId : null, phoneQuery ? { q: phoneQuery } : null);

  const filtered = useMemo(() => {
    if (!term) return customers;
    const foundIds = new Set((found.data?.items ?? []).map((customer) => customer.id));
    return customers.filter((customer) => {
      const byName = customer.name.toLowerCase().includes(term);
      const byPhone = digits.length > 0 && customer.phone.replace(/\D/g, "").includes(digits);
      return byName || byPhone || foundIds.has(customer.id);
    });
  }, [customers, term, digits, found.data]);

  return (
    <div
      aria-describedby={describedBy}
      className={["overflow-hidden rounded-lg border", isInvalid ? "border-admin-danger" : "border-admin-border"].join(" ")}
    >
      <div className="flex items-center gap-2 border-b border-admin-border bg-admin-surface px-3 py-2">
        <MagnifyingGlassIcon className="size-4 shrink-0 text-admin-muted" />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (value) onChange("");
          }}
          placeholder={t("form.customerSearch")}
          aria-label={t("form.customerSearch")}
          className="min-w-0 flex-1 bg-transparent text-sm font-normal text-admin-ink outline-none placeholder:text-admin-muted"
        />
      </div>
      {term && !value ? <p role="status" className="px-3 py-2 text-xs text-admin-muted">{t("validation.customer")}</p> : null}
      <div role="radiogroup" aria-label={t("form.customer")} className="max-h-56 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs font-normal text-admin-muted">{t("form.customerEmpty")}</p>
        ) : (
          filtered.map((customer) => {
            const active = customer.id === value;
            return (
              <button
                key={customer.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(customer.id)}
                className={[
                  "flex w-full items-center justify-between gap-3 border-b border-admin-border px-3 py-2 text-left transition-colors last:border-b-0",
                  active ? "bg-admin-soft" : "bg-admin-surface hover:bg-admin-soft",
                ].join(" ")}
              >
                <span className="min-w-0 flex-1 truncate text-sm font-normal text-admin-ink">{customer.name}</span>
                {customer.phoneVerified === false ? <span className="shrink-0 text-xs font-semibold text-admin-danger">{t("phoneUnverified")}</span> : null}
                <span className="shrink-0 text-xs tabular-nums text-admin-muted">{customer.phone || "—"}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
