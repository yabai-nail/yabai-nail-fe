"use client";

import { useTranslations } from "next-intl";

/**
 * Q10, Q11, CLIENT-9: the bookings the API named when it refused a change, one link each to the
 * appointment, which opens its detail on its day. A new tab keeps the dialog that listed them.
 */
export function RefusedBookingLinks({ ids }: Readonly<{ ids: ReadonlyArray<string> }>) {
  const t = useTranslations("admin.staff.shifts");
  if (!ids.length) return null;
  return (
    <ul className="grid gap-1 text-xs">
      {ids.map((id) => (
        <li key={id}>
          <a
            href={`/admin/appointments?id=${encodeURIComponent(id)}`}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-admin-accent underline underline-offset-2"
          >
            {t("openBooking", { ref: id.slice(0, 8) })}
          </a>
        </li>
      ))}
    </ul>
  );
}
