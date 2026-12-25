"use client";

import { Button, Modal } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { notifySuccess } from "@/lib/app-toast";
import type { AdminTemporaryPassword } from "@/service";

/**
 * Issues a temporary password and shows it once, to be read out or handed over. It lives only in
 * this dialog: closing it is the last time anyone sees it. The holder must replace it at sign-in.
 */
export function AdminTemporaryPasswordModal({
  name,
  issue,
  onClose,
}: Readonly<{
  name: string;
  issue: (input: { reason?: string }) => Promise<AdminTemporaryPassword>;
  onClose: () => void;
}>) {
  const t = useTranslations("admin.temporaryPassword");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const issued = await issue({ reason: reason.trim() || undefined });
      // A repeated request is answered without the password: it was shown to the first one only.
      if (issued.temporaryPassword) setPassword(issued.temporaryPassword);
      else setError(t("notShown"));
    } catch (thrown) {
      setError(thrown instanceof Error && thrown.message ? thrown.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  const copy = () => void navigator.clipboard?.writeText(password ?? "").then(() => notifySuccess(t("copied")), () => undefined);

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      {/* A stray click outside would lose a password nobody has written down yet. */}
      <Modal.Backdrop isDismissable={!busy && password === null}>
        <Modal.Container size="md" placement="center" scroll="inside">
          <Modal.Dialog>
            <Modal.Header className="border-b border-admin-border px-5 py-4">
              <Modal.Heading className="text-base font-bold text-admin-ink">{t("title", { name })}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid gap-4 px-5 py-5 text-sm">
              {password ? (
                <>
                  <p className="text-admin-ink">{t("handOver", { name })}</p>
                  <output className="select-all rounded-lg border border-admin-border bg-admin-canvas px-4 py-3 text-center font-mono text-xl font-bold text-admin-ink">{password}</output>
                  <p className="text-admin-muted">{t("once")}</p>
                </>
              ) : (
                <>
                  <p className="text-admin-muted">{t("explain")}</p>
                  <label className="flex flex-col gap-2">
                    <span className="font-semibold text-admin-ink">{t("reason")}</span>
                    <input className="min-h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-admin-ink" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder={t("reasonPlaceholder")} autoFocus />
                  </label>
                </>
              )}
              {error ? <p className="text-admin-danger" role="alert">{error}</p> : null}
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
              {password ? (
                <>
                  <Button variant="outline" className="rounded-lg" onPress={copy}>{t("copy")}</Button>
                  <Button variant="primary" className="rounded-lg" onPress={onClose}>{t("done")}</Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" className="rounded-lg" isDisabled={busy} onPress={onClose}>{t("cancel")}</Button>
                  <Button variant="primary" className="rounded-lg" isDisabled={busy} onPress={() => void submit()}>{busy ? t("busy") : t("submit")}</Button>
                </>
              )}
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export const meta = { world: "pure", domain: "admin-temporary-password" } as const;
