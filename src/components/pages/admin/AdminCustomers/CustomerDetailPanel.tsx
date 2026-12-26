import { useFormatter, useTranslations } from "next-intl";
import { CalendarDaysIcon, ChatBubbleLeftRightIcon, KeyIcon, PencilSquareIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { Avatar, Button, Card, Chip } from "@heroui/react";
import { getCustomerSegmentLabel } from "@/lib/admin-customer";
import { formatNumber, formatMoney } from "@/lib/admin-format";
import { CustomerLoyaltyPanel } from "./CustomerLoyaltyPanel";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { customerRankLabel, type Customer } from "./data";


export function CustomerDetailPanel({
  customer,
  branchId,
  onEdit,
  onResetPassword,
}: Readonly<{
  customer: Customer;
  /** Branch scope; when null the panel hides server-backed features. */
  branchId?: string | null;
  onEdit?: () => void;
  onResetPassword?: () => void;
}>) {
  const t = useTranslations("admin.customers");
  const router = useRouter();
  const format = useFormatter();
  const birthday = new Date(customer.birthday);
  return (
    <Card className="gap-0 rounded-lg border-admin-border bg-admin-surface p-0 shadow-none">
      <Card.Header className="flex flex-row items-center justify-between px-4 pt-4">
        <h2 className="font-bold">{t("detail.heading")}</h2>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          aria-label={t("detail.edit", { name: customer.name })}
          isDisabled={!onEdit}
          onPress={onEdit}
        >
          <PencilSquareIcon className="size-4" />
        </Button>
      </Card.Header>
      <Card.Content className="space-y-4 p-4">
        <div className="flex items-center gap-3">
          <Avatar size="lg" color="accent"><Avatar.Fallback>{customer.initials}</Avatar.Fallback></Avatar>
          <div><p className="font-bold">{customer.name}</p><Chip size="sm" color="accent" variant="soft"><Chip.Label>{getCustomerSegmentLabel(customer.segment)}</Chip.Label></Chip></div>
        </div>
        <dl className="space-y-2 text-sm">
          <div className="flex gap-2"><PhoneIcon className="size-4 shrink-0 text-admin-muted" /><dd>{customer.phone}{customer.phoneVerified === false ? <span className="ml-2 text-xs font-semibold text-admin-danger">{t("phoneUnverified")}</span> : null}</dd></div>
          <div className="flex gap-2"><CalendarDaysIcon className="size-4 shrink-0 text-admin-muted" /><dd>{Number.isNaN(birthday.getTime()) ? "\u2014" : format.dateTime(birthday, { dateStyle: "medium", timeZone: "UTC" })}</dd></div>
          <div><dt className="sr-only">{t("detail.social")}</dt><dd className="text-admin-muted">{customer.handle}</dd></div>
          <div><dt className="sr-only">{t("detail.preference")}</dt><dd>{customer.preference}</dd></div>
        </dl>
        <dl className="grid grid-cols-2 gap-3 border-y border-admin-border py-3 text-center text-xs sm:grid-cols-4 xl:grid-cols-2">
          <div><dt className="text-admin-muted">{t("detail.totalSpend")}</dt><dd className="mt-1 font-bold text-admin-accent">{formatMoney(customer.totalSpend)}</dd></div>
          <div><dt className="text-admin-muted">{t("detail.visits")}</dt><dd className="mt-1 font-bold">{customer.visits}</dd></div>
          <div><dt className="text-admin-muted">{t("detail.points")}</dt><dd className="mt-1 font-bold">{formatNumber(customer.points)}</dd></div>
          <div><dt className="text-admin-muted">{t("detail.rank")}</dt><dd className="mt-1 font-bold">{customerRankLabel(customer.rank, t)}</dd></div>
        </dl>
        {/* The real service history is rendered by CustomerLoyaltyPanel below
            from the nail-history read model; there is no second, local copy. */}
        <section aria-labelledby="customer-note-heading" className="border-t border-admin-border pt-3"><h3 id="customer-note-heading" className="text-sm font-bold">{t("detail.noteHeading")}</h3><p className="mt-2 text-xs leading-5 text-admin-muted">{customer.note}</p></section>
        {branchId && customer.version !== undefined ? (
          <>
            <CustomerNotesPanel branchId={branchId} customerId={customer.id} />
            <CustomerLoyaltyPanel branchId={branchId} customerId={customer.id} />
          </>
        ) : null}
        {/* fullWidth on both: each already owns a row of this grid, but a HeroUI
            button sizes itself to its label, so they came out 182px inside a
            286px cell and sat short of the edge with nothing beside them. */}
        <div className="grid gap-2">
          <Button fullWidth variant="primary" className="rounded-lg" isDisabled={!onEdit} onPress={onEdit}>
            <PencilSquareIcon className="size-4" />{t("detail.editAction")}
          </Button>
          <Button fullWidth variant="outline" className="rounded-lg border-admin-accent/30 text-admin-accent" onPress={() => router.push("/admin/messages")}>
            <ChatBubbleLeftRightIcon className="size-4" />{t("detail.messageAction")}
          </Button>
          {onResetPassword ? (
            <Button fullWidth variant="outline" className="rounded-lg border-admin-border" onPress={onResetPassword}>
              <KeyIcon className="size-4" />{t("detail.temporaryPasswordAction")}
            </Button>
          ) : null}
        </div>
      </Card.Content>
    </Card>
  );
}
