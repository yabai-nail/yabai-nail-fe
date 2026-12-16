"use client";

import { useFormatter, useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { formatMoney } from "@/lib/admin-format";
import type { AdminBranch, AdminPaymentDetail } from "@/service";
import { paymentMethodLabel } from "./data";

function Line({ label, value, strong = false }: { readonly label: string; readonly value: string; readonly strong?: boolean }) {
  return <div className={`flex justify-between gap-2 ${strong ? "font-bold" : ""}`}><dt>{label}</dt><dd className="whitespace-nowrap">{value}</dd></div>;
}

/**
 * The 80mm thermal receipt for one past payment. Hidden on screen; while it is mounted,
 * printing shows only this (see `.payment-receipt` in globals.css). It is portalled to
 * <body> so the modal's layers never clip or reposition it on paper.
 */
export function PaymentReceipt({ payment, branch, timeZone }: {
  readonly payment: AdminPaymentDetail;
  readonly branch: AdminBranch;
  readonly timeZone: string;
}) {
  const t = useTranslations("admin.payments.history");
  const tMethod = useTranslations("admin.paymentMethod");
  const format = useFormatter();
  const paidAt = format.dateTime(new Date(payment.paidAt), { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const { appointment, points } = payment;
  return createPortal(<section className="payment-receipt">
    <header className="text-center">
      <p className="text-[14px] font-bold tracking-[0.2em]">YABAI NAIL</p>
      <p className="font-bold">{branch.name}</p>
      {branch.address ? <p>{branch.address}</p> : null}
      {branch.phone ? <p>{t("receiptPhone")}: {branch.phone}</p> : null}
    </header>
    <p className="payment-receipt__block">{paidAt}</p>
    <dl>
      <Line label={t("transactionId")} value={payment.id.slice(0, 8).toUpperCase()} />
      <Line label={t("columns.customer")} value={payment.customer.displayName || "—"} />
    </dl>
    <ul className="payment-receipt__block">{payment.services.map((service) => <li key={service.id} className="flex justify-between gap-2"><span>{service.name}</span><span className="whitespace-nowrap">{formatMoney(service.unitPrice)}</span></li>)}</ul>
    <dl className="payment-receipt__block">
      <Line label={t("serviceSubtotal")} value={formatMoney(appointment.subtotal)} />
      {appointment.benefitDiscount ? <Line label={t("benefitDiscount")} value={`-${formatMoney(appointment.benefitDiscount)}`} /> : null}
      {appointment.manualDiscount ? <Line label={t("manualDiscount")} value={`-${formatMoney(appointment.manualDiscount)}`} /> : null}
      <Line label={t("totalPaid")} value={formatMoney(payment.amount)} strong />
      {payment.refundedAmount ? <>
        <Line label={t("summaryRefunded")} value={`-${formatMoney(payment.refundedAmount)}`} />
        <Line label={t("summaryNet")} value={formatMoney(payment.netAmount)} strong />
      </> : null}
    </dl>
    <dl className="payment-receipt__block">
      <Line label={t("methodLabel")} value={paymentMethodLabel(payment.method, tMethod)} />
      {payment.method === "CASH" && payment.cashTendered !== null && payment.cashTendered !== undefined ? <>
        <Line label={t("cashTendered")} value={formatMoney(payment.cashTendered)} />
        <Line label={t("cashChange")} value={formatMoney(payment.cashChange ?? 0)} />
      </> : null}
      {points.redeemed ? <Line label={t("pointsRedeemed")} value={String(points.redeemed)} /> : null}
      {points.earned ? <Line label={t("pointsEarned")} value={`+${points.earned}`} /> : null}
    </dl>
    <p className="payment-receipt__block text-center font-bold">{t("receiptThanks")}</p>
  </section>, document.body);
}
