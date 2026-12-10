"use client";

import { useTranslations } from "next-intl";
import { Button, Modal } from "@heroui/react";
import { useMemo, useState } from "react";
import { API_BASE_URL, adminMediaService, adminService, useAdminBranch, useAuth, type AdminBranch } from "@/service";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { AdminAvatarField, mediaIdFromPublicUrl, useAvatarField } from "@/components/blocks/admin/AdminAvatarField";
import { StaffBranchField } from "./StaffBranchField";
import { staffSaveErrorKey, type StaffMember } from "./data";

// Small modal for the base staff row: displayName, branch and active. Skills /
// shifts / compensation each have their own surface.
export function StaffEditModal({
  member,
  branches,
  onClose,
  onSaved,
}: Readonly<{
  member: StaffMember;
  /** The admin branch list the page already holds; the modal never fetches its own. */
  branches: ReadonlyArray<AdminBranch>;
  onClose: () => void;
  onSaved: () => void;
}>) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const { branchIds } = useAdminBranch();
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState(member.name);
  const [branchId, setBranchId] = useState(member.branchId);
  const [active, setActive] = useState(member.status === "working");
  const avatar = useAvatarField(member.avatarUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only branches this admin may assign to, mirroring the API's own scope rule: an owner may
  // assign anywhere in the chain (and is stored with an empty branchIds on purpose, so that
  // list must not be used as their scope), while a manager's scope is exactly branchIds. The
  // API refuses anything else with a 403, so nobody is offered a branch only to be told no.
  const isOwner = user?.role === "OWNER";
  const assignableBranches = useMemo(
    () =>
      branches
        .filter((branch) => branch.active !== false && (isOwner || branchIds.includes(branch.id)))
        .map((branch) => ({ id: branch.id, name: branch.name })),
    [branches, branchIds, isOwner],
  );

  const canSubmit = displayName.trim().length > 0 && branchId !== "" && !avatar.blocked && !busy;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    let uploadedMediaId: string | null = null;
    try {
      const resolved = await avatar.resolve();
      uploadedMediaId = resolved.uploadedMediaId;
      await adminService.updateStaff(
        member.id,
        {
          displayName: displayName.trim(),
          status: active ? "ACTIVE" : "INACTIVE",
          // Sent only when it changed: the API treats a branch move as a transfer and refuses
          // it while the staff member still has open appointments, and that refusal must not
          // fire on a save that only renamed someone.
          ...(branchId !== member.branchId ? { branchId } : {}),
          ...resolved.patch,
        },
        member.version,
      );
      // The photo the row had before is replaced or cleared here, so its media record is now an
      // orphan. Best-effort: the save has already succeeded regardless.
      if (avatar.mode !== "keep") {
        const previous = mediaIdFromPublicUrl(member.avatarUrl, API_BASE_URL);
        if (previous) {
          try {
            await adminMediaService.deleteMedia(previous);
          } catch {
            // Cleanup is best-effort; the sweep can catch it later.
          }
        }
      }
      // The list behind the modal is filtered to the current branch, so a moved staff member
      // vanishes from it the moment this succeeds. Say where they went, or the move reads as
      // a deletion.
      const movedTo = branchId !== member.branchId
        ? assignableBranches.find((branch) => branch.id === branchId)?.name
        : undefined;
      notifySuccess(movedTo ? t("edit.movedTo", { branch: movedTo }) : tc("staffUpdated"));
      onSaved();
      onClose();
    } catch (thrown) {
      if (uploadedMediaId) {
        try {
          await adminMediaService.deleteMedia(uploadedMediaId);
        } catch {
          // Keep the actionable save error; the orphan upload can be swept up later.
        }
      }
      if (staffSaveErrorKey(thrown) === "openAppointments") {
        setError(t("edit.openAppointments"));
      } else {
        setError(explain(thrown, t("edit.failed")));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Backdrop>
        <Modal.Container size="md" placement="center" scroll="inside">
          <Modal.Dialog>
            <Modal.Header className="border-b border-admin-border px-5 py-4">
              <Modal.Heading className="text-base font-bold text-admin-ink">{t("edit.title")}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid gap-3 px-5 py-4 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-admin-ink">{t("edit.name")}</span>
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  className="min-h-10 rounded-lg border border-admin-border bg-admin-surface px-3 text-admin-ink"
                />
              </label>
              <AdminAvatarField field={avatar} name={displayName} busy={busy} />
              {/* The shared field, fed only the branches this admin may assign to: an owner the
                  whole chain, a manager exactly their own. The API refuses anything else with
                  a 403, so nobody is offered a branch only to be told no. */}
              <StaffBranchField
                branches={assignableBranches}
                disabled={busy}
                hint={t("edit.branchHint")}
                label={t("edit.branch")}
                onChange={setBranchId}
                value={branchId}
              />
              <label className="flex items-center gap-2 text-xs text-admin-ink">
                <input
                  type="checkbox" className="accent-admin-accent"
                  checked={active}
                  onChange={(event) => setActive(event.target.checked)}
                />
                {t("edit.active")}
              </label>
              {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
              <Button variant="ghost" className="rounded-lg" onPress={onClose} isDisabled={busy}>{t("edit.cancel")}</Button>
              <Button
                variant="primary"
                className="rounded-lg"
                onPress={() => void submit()}
                isDisabled={!canSubmit}
              >
                {busy ? t("edit.saving") : t("edit.save")}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
