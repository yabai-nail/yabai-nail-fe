"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeftIcon, ChevronRightIcon, PencilSquareIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Button, Chip, Drawer, Tabs } from "@heroui/react";
import { AdminAvatarZoom } from "@/components/blocks/admin/AdminAvatarField";
import { RecentOrdersTable } from "./RecentOrdersTable";
import { StaffCompensationForm } from "./StaffCompensationForm";
import { StaffDetailPanel } from "./StaffDetailPanel";
import { StaffPerformancePanel } from "./StaffPerformancePanel";
import { StaffShiftsPanel } from "./StaffShiftsPanel";
import { StaffSkillsPanel } from "./StaffSkillsPanel";
import type { StaffMember } from "./data";
import styles from "./StaffDetailDrawer.module.css";

const TAB_IDS = ["overview", "compensation", "skills", "shifts", "performance", "orders"] as const;
type DetailTab = typeof TAB_IDS[number];

function TabIndicator() {
  const indicatorRef = useRef<HTMLSpanElement>(null);
  // One underline travels by transform; its width and the panel height never animate.
  useLayoutEffect(() => {
    const indicator = indicatorRef.current;
    const list = indicator?.parentElement;
    if (!list || !indicator) return;
    const update = () => {
      const selected = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (selected) {
        indicator.style.transform = `translateX(${selected.offsetLeft}px) scaleX(${selected.offsetWidth})`;
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(list);
    // React Aria may finish the tab collection after the drawer portal mounts.
    // Observe that mount as well as selection changes, so the first underline is positioned too.
    const selectionObserver = new MutationObserver(update);
    selectionObserver.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
    return () => { observer.disconnect(); selectionObserver.disconnect(); };
  }, []);

  return <span ref={indicatorRef} aria-hidden className={styles.indicator} />;
}

export function StaffDetailDrawer({
  member,
  branchId,
  timeZone,
  period,
  members,
  onSelect,
  onClose,
  onEdit,
  onSkillsSaved,
}: Readonly<{
  member: StaffMember;
  branchId?: string;
  timeZone?: string;
  period: string;
  members: readonly { id: string; name: string }[];
  onSelect: (id: string) => void;
  onClose: () => void;
  onEdit?: () => void;
  onSkillsSaved: () => void;
}>) {
  const t = useTranslations("admin.staff");
  const [tab, setTab] = useState<DetailTab>("overview");
  const activeTab = !branchId && (tab === "shifts" || tab === "performance") ? "overview" : tab;
  const tabs = TAB_IDS.filter((id) => branchId || (id !== "shifts" && id !== "performance"));
  const index = members.findIndex(({ id }) => id === member.id);
  const previous = index > 0 ? members[index - 1] : undefined;
  const next = index >= 0 ? members[index + 1] : undefined;
  const bodyRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [activeTab, member.id]);

  return (
    <Drawer.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }} className={`admin-shell ${styles.backdrop}`} isDismissable>
      <Drawer.Content placement="right">
        <Drawer.Dialog
          className={styles.dialog}
          // Header and tabs do not initiate HeroUI's drag gesture; touch can scroll the tab strip.
          onPointerDown={() => {}}
          style={{ touchAction: "auto" }}
        >
          <Drawer.Header className={styles.header}>
            <div className="flex min-w-0 items-center gap-3">
              <AdminAvatarZoom src={member.avatarUrl} name={member.name} size="lg" />
              <div className="min-w-0">
                <Drawer.Heading className="break-words text-base font-bold text-admin-ink">{member.name}</Drawer.Heading>
                <Chip size="sm" variant="soft" color={member.status === "working" ? "success" : "default"}>
                  <Chip.Label>{member.status === "working" ? t("tabs.working") : t("tabs.off")}</Chip.Label>
                </Chip>
              </div>
            </div>
            <div className={styles.actions}>
              <Button variant="outline" className="rounded-lg border-admin-border" isDisabled={!onEdit} onPress={onEdit}>
                <PencilSquareIcon aria-hidden className="size-4" />{t("editAction")}
              </Button>
              <Button isIconOnly variant="ghost" className="rounded-lg" aria-label={t("drawer.previous")} isDisabled={!previous} onPress={() => { if (previous) onSelect(previous.id); }}>
                <ChevronLeftIcon aria-hidden className="size-5" />
              </Button>
              <Button isIconOnly variant="ghost" className="rounded-lg" aria-label={t("drawer.next")} isDisabled={!next} onPress={() => { if (next) onSelect(next.id); }}>
                <ChevronRightIcon aria-hidden className="size-5" />
              </Button>
              <Button isIconOnly variant="ghost" className="rounded-lg" aria-label={t("drawer.close")} onPress={onClose}>
                <XMarkIcon aria-hidden className="size-5" />
              </Button>
            </div>
          </Drawer.Header>
          <Tabs selectedKey={activeTab} onSelectionChange={(key) => setTab(String(key) as DetailTab)} keyboardActivation="manual" variant="secondary" className={styles.tabs}>
            <div className={styles.tabStrip}>
              <div className={styles.tabTrack}>
                <Tabs.List aria-label={t("drawer.tabsLabel")} className={styles.tabList}>
                  {tabs.map((id) => <Tabs.Tab key={id} id={id} className={styles.tab}>{t(`drawer.tabs.${id}`)}</Tabs.Tab>)}
                </Tabs.List>
                <TabIndicator />
              </div>
            </div>
            <Drawer.Body ref={bodyRef} className={styles.body} style={{ touchAction: "auto" }}>
              {/* Keep the existing reads and drafts mounted while changing tabs. A new person
                  gets fresh form state, so an unsaved salary or service choice cannot carry over. */}
              <div key={member.id}>
                <Tabs.Panel id="overview" hidden={activeTab !== "overview"} shouldForceMount className={styles.panel}>
                  <StaffDetailPanel member={member} period={period} />
                </Tabs.Panel>
                <Tabs.Panel id="compensation" hidden={activeTab !== "compensation"} shouldForceMount className={styles.panel}>
                  <StaffCompensationForm staffId={member.id} />
                </Tabs.Panel>
                <Tabs.Panel id="skills" hidden={activeTab !== "skills"} shouldForceMount className={styles.panel}>
                  <StaffSkillsPanel staffId={member.id} staffVersion={member.version} onSaved={onSkillsSaved} />
                </Tabs.Panel>
                {branchId ? (
                  <>
                    <Tabs.Panel id="shifts" hidden={activeTab !== "shifts"} shouldForceMount className={styles.panel}>
                      <StaffShiftsPanel branchId={branchId} staffId={member.id} />
                    </Tabs.Panel>
                    <Tabs.Panel id="performance" hidden={activeTab !== "performance"} shouldForceMount className={styles.panel}>
                      <StaffPerformancePanel branchId={branchId} timeZone={timeZone} staffId={member.id} />
                    </Tabs.Panel>
                  </>
                ) : null}
                <Tabs.Panel id="orders" hidden={activeTab !== "orders"} shouldForceMount className={styles.panel}>
                  <RecentOrdersTable branchId={member.branchId} timeZone={timeZone} staffId={member.id} staffName={member.name} />
                </Tabs.Panel>
              </div>
            </Drawer.Body>
          </Tabs>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
