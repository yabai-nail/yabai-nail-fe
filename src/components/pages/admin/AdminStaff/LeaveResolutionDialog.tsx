"use client";

import { Button, Modal, Radio, RadioGroup } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminSelectField } from "@/components/blocks/admin/AdminSelectField";
import { useApiErrorText } from "@/lib/api-error-text";
import { notifySuccess } from "@/lib/app-toast";
import { adminService, useAdminStaff } from "@/service";
import { RefusedBookingLinks } from "./RefusedBookingLinks";
import { LEAVE_HAS_STARTED_CODE, refusedBookings } from "./shift-refusals";

type Resolution = "REASSIGN" | "CANCEL";

/**
 * C4 / CLIENT-9: approving leave that overlaps the technician's bookings. The API refused the plain
 * approval and named them (there is no preview), so the manager moves them all to one replacement
 * or cancels them, which notifies the customers. A booking already checked in or in service cannot
 * be cancelled; once the API says so, only reassigning is left.
 */
export function LeaveResolutionDialog({
  branchId,
  staffId,
  requestId,
  affected,
  onClose,
  onDecided,
}: Readonly<{
  branchId: string;
  staffId: string;
  requestId: string;
  affected: number;
  onClose: () => void;
  onDecided: () => void;
}>) {
  const t = useTranslations("admin.staff.shifts");
  const tc = useTranslations("admin.common");
  const explain = useApiErrorText();
  const staff = useAdminStaff({ branchId, status: "ACTIVE", limit: 100 });
  const [action, setAction] = useState<Resolution>("REASSIGN");
  const [replacement, setReplacement] = useState("");
  const [started, setStarted] = useState<ReadonlyArray<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const replacements = (staff.data?.items ?? [])
    .filter((member) => member.id !== staffId)
    .map((member) => ({ value: member.id, label: member.displayName }));
  const canSubmit = !busy && (action === "CANCEL" ? started === null : replacement !== "");

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await adminService.decideLeaveRequest(
        branchId,
        requestId,
        {
          decision: "APPROVE",
          resolution: action === "CANCEL" ? { action } : { action, replacementStaffId: replacement },
        },
        undefined,
        [LEAVE_HAS_STARTED_CODE],
      );
      notifySuccess(tc("leaveApproved"));
      onDecided();
      onClose();
    } catch (thrown) {
      const inService = refusedBookings(thrown, LEAVE_HAS_STARTED_CODE);
      if (inService !== null) {
        setStarted(inService);
        setAction("REASSIGN");
        setError(t("resolution.started", { count: inService.length }));
      } else {
        setError(explain(thrown, t("decisionFailed")));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <Modal.Backdrop>
        <Modal.Container size="sm" placement="center" scroll="inside">
          <Modal.Dialog>
            <Modal.Header className="border-b border-admin-border px-5 py-4">
              <Modal.Heading className="text-base font-bold text-admin-ink">{t("resolution.title")}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid gap-4 px-5 py-4 text-sm">
              <p className="text-admin-ink">{t("resolution.affected", { count: affected })}</p>
              <RadioGroup
                aria-label={t("resolution.title")}
                value={action}
                onChange={(next) => setAction(next as Resolution)}
                isDisabled={busy}
                className="grid gap-2"
              >
                {(["REASSIGN", "CANCEL"] as const).map((option) => (
                  <Radio
                    key={option}
                    value={option}
                    isDisabled={option === "CANCEL" && started !== null}
                    className="rounded-lg border border-admin-border data-[selected=true]:border-admin-accent data-[selected=true]:bg-admin-soft"
                  >
                    <Radio.Content className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-sm font-semibold text-admin-ink">
                      <Radio.Control>
                        <Radio.Indicator />
                      </Radio.Control>
                      {option === "CANCEL" ? t("resolution.cancel", { count: affected }) : t("resolution.reassign")}
                    </Radio.Content>
                  </Radio>
                ))}
              </RadioGroup>
              {action === "REASSIGN" ? (
                replacements.length ? (
                  <AdminSelectField
                    label={t("resolution.replacement")}
                    value={replacement}
                    options={[{ value: "", label: t("resolution.pickReplacement") }, ...replacements]}
                    onChange={setReplacement}
                    fullWidth
                  />
                ) : (
                  <p className="text-xs text-admin-muted">{t("resolution.noReplacement")}</p>
                )
              ) : null}
              {error ? <p role="alert" className="text-xs text-admin-danger">{error}</p> : null}
              {started ? <RefusedBookingLinks ids={started} /> : null}
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2 border-t border-admin-border px-5 py-3">
              <Button variant="ghost" className="rounded-lg" isDisabled={busy} onPress={onClose}>{t("resolution.back")}</Button>
              <Button
                variant={action === "CANCEL" ? "danger" : "primary"}
                className="rounded-lg"
                isDisabled={!canSubmit}
                onPress={() => void submit()}
              >
                {busy ? t("saving") : t("resolution.confirm")}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
