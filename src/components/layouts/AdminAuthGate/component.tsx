"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { AdminLogin } from "@/components/pages/admin/AdminLogin";
import { AccountSecuritySettings } from "@/components/pages/admin/AdminSettings/AccountSecuritySettings";
import { useAuth } from "@/service";

/**
 * Nothing under `/admin` renders until an admin session exists. The gate
 * swaps the whole shell for the sign-in form rather than redirecting, so a
 * session that expires on `/admin/payments` comes back to `/admin/payments`.
 */
export function AdminAuthGate({ children }: Readonly<{ children: ReactNode }>) {
  const { status, permissions, user, logout } = useAuth();
  const t = useTranslations("admin.auth");

  if (status === "restoring") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="admin-shell grid min-h-screen place-items-center bg-admin-canvas text-sm text-admin-muted"
      >
        {t("restoring")}
      </div>
    );
  }

  if (status === "anonymous") return <AdminLogin />;

  if (permissions === null) {
    return (
      <div role="status" className="admin-shell grid min-h-screen place-items-center bg-admin-canvas text-sm text-admin-muted">
        {t("restoring")}
      </div>
    );
  }

  // Signed in with a temporary password: the API refuses everything but replacing it. The change
  // ends every session, so the person then signs in with the new one.
  if (user?.passwordChangeRequired) {
    return (
      <div className="admin-shell grid min-h-screen place-items-center bg-admin-canvas px-4 py-10 text-admin-ink">
        <main className="w-full max-w-lg">
          <h1 className="text-xl font-bold">{t("temporaryPasswordTitle")}</h1>
          <p className="mt-1 text-sm leading-6 text-admin-muted">{t("temporaryPasswordDescription")}</p>
          <AccountSecuritySettings onChanged={() => void logout().catch(() => undefined)} />
        </main>
      </div>
    );
  }

  return <>{children}</>;
}

export const adminAuthGateMeta = { world: "connected", domain: "admin-shell" } as const;
