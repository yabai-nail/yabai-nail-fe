"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@heroui/react";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { AdminPageLayout } from "@/components/blocks/admin/AdminPageLayout";
import { formatMoney } from "@/lib/admin-format";
import { SALON_TIME_ZONE } from "@/lib/salon-date";
import { notifySuccess } from "@/lib/app-toast";
import { useApiErrorText } from "@/lib/api-error-text";
import { isStaleAppointmentRefusal } from "../AdminAppointments/status";
import {
  adminService,
  useAdminAppointment,
  useAdminAppointmentPayments,
  useAdminBranch,
  useAdminBranchDetail,
  useAdminCustomers,
  useAdminServices,
  useAdminServiceAddons,
  useAdminStaff,
  useAdminPermission,
  type AdminAppointment as ServerAppointment,
  type AdminCustomer,
  type AdminAppointmentPayment,
  type AdminServiceAddonConfiguration,
  type AdminServiceItem,
  type AdminStaffMember,
} from "@/service";
import { CashTenderPanel } from "./CashTenderPanel";
import { AmountReceivedPanel } from "./AmountReceivedPanel";
import { CustomerAppointmentPanel } from "./CustomerAppointmentPanel";
import type { Translator } from "@/i18n/config";
import { paymentMethodLabel, paymentStatusLabel, type CheckoutInvoice, type PaymentMethod, type PaymentServiceSnapshot } from "./data";
import { buildPaymentCaptureInput, calculateAmountReceivedState, calculateCashTenderState, calculatePaymentTotals, confirmPayment, setPaymentMethod, withPointRedemption } from "./payment-state";
import { InvoicePreviewModal, type PaymentSettlementSummary } from "./InvoicePreviewModal";
import { PaymentConfirmationDialog } from "./PaymentConfirmationDialog";
import { PaymentMethodPicker } from "./PaymentMethodPicker";
import { PaymentReviewDialog } from "./PaymentReviewDialog";
import { PaymentSummaryPanel } from "./PaymentSummaryPanel";
import { ServiceCheckoutPanel } from "./ServiceCheckoutPanel";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function toPaymentMethod(method: string | null | undefined): PaymentMethod | null {
  const normalized = method?.toLowerCase();
  return normalized === "cash" || normalized === "paypay" || normalized === "visa" ? normalized : null;
}

export function applyServerDiscounts(invoice: CheckoutInvoice, saved: Pick<ServerAppointment, "discount" | "benefitDiscount" | "manualDiscount" | "pointRedemptionIntent">): CheckoutInvoice {
  const benefitDiscount = saved.benefitDiscount ?? saved.discount;
  const manualDiscount = saved.manualDiscount ?? 0;
  return { ...invoice, benefitDiscount, manualDiscount, discount: benefitDiscount + manualDiscount, pointsRequested: saved.pointRedemptionIntent ?? invoice.pointsRequested };
}

export function buildPaymentSettlementSummary(
  payments: ReadonlyArray<AdminAppointmentPayment>,
): PaymentSettlementSummary {
  const capture = payments.find((payment) => payment.kind === "CAPTURE" && payment.status === "SUCCEEDED");
  if (!capture) return { status: "unpaid", paymentId: null, paidAt: null, method: null, capturedAmount: 0, refundedAmount: 0, netAmount: 0, cashTendered: null, cashChange: null };
  const refundedAmount = payments
    .filter((payment) => payment.kind === "REFUND" && payment.status === "SUCCEEDED" && (!payment.parentPaymentId || payment.parentPaymentId === capture.id))
    .reduce((total, payment) => total + payment.amount, 0);
  return {
    status: refundedAmount > 0 && refundedAmount >= capture.amount ? "refunded" : refundedAmount > 0 ? "partially_refunded" : "paid",
    paymentId: capture.id,
    paidAt: capture.paidAt ?? capture.createdAt ?? null,
    method: capture.method,
    capturedAmount: capture.amount,
    refundedAmount,
    netAmount: Math.max(0, capture.amount - refundedAmount),
    cashTendered: capture.cashTendered ?? null,
    cashChange: capture.cashChange ?? null,
  };
}

export function buildEffectivePaymentSettlementSummary(
  payments: ReadonlyArray<AdminAppointmentPayment>,
  latestCapture?: AdminAppointmentPayment | null,
): PaymentSettlementSummary {
  if (!latestCapture || payments.some((payment) => payment.id === latestCapture.id)) {
    return buildPaymentSettlementSummary(payments);
  }
  return buildPaymentSettlementSummary([
    { ...latestCapture, kind: latestCapture.kind ?? "CAPTURE" },
    ...payments,
  ]);
}

/**
 * Adapt a real appointment + its joined lookups into the fixture-shaped
 * CheckoutInvoice the checkout components already consume. Values the API
 * doesn't provide fall back to zeros / empty strings. Staff commission is
 * intentionally absent: the backend owns the rate per staff member and
 * recomputes it on capture.
 */
export function applyCustomerFacts(invoice: CheckoutInvoice, customer: AdminCustomer | undefined): CheckoutInvoice {
  if (!customer) return invoice;
  const segment = String(customer.segment ?? "").toUpperCase();
  return {
    ...invoice,
    customer: {
      ...invoice.customer,
      segment: segment === "NEW" ? "new" : segment === "LOYAL" ? "loyal" : segment ? "regular" : invoice.customer.segment,
      birthday: customer.birthday ?? "",
      visits: customer.visitCount ?? 0,
      totalSpend: customer.totalSpend ?? 0,
      pointBalance: customer.pointBalance ?? 0,
      preference: customer.preferenceSummary ?? "",
    },
  };
}

export function buildInvoiceFromServer(
  appointment: ServerAppointment,
  lookups: {
    readonly customers: Map<string, AdminCustomer>;
    readonly services: Map<string, AdminServiceItem>;
    readonly staff: Map<string, AdminStaffMember>;
  },
  t: Translator,
  formatDate: (value: Date, timeZone: string) => string,
  formatTime: (value: Date, timeZone: string) => string,
  branchTimeZone?: string,
): CheckoutInvoice {
  const customer = appointment.checkoutCustomer
    ? { ...lookups.customers.get(appointment.customerId), ...appointment.checkoutCustomer }
    : lookups.customers.get(appointment.customerId);
  const staff = appointment.checkoutStaff ?? lookups.staff.get(appointment.staffId);
  const orderedSnapshots = [...(appointment.services ?? [])].sort((left, right) => left.sortOrder - right.sortOrder);
  const primaryServiceId = orderedSnapshots[0]?.serviceId ?? appointment.serviceIds[0] ?? "unknown";
  const primaryService = lookups.services.get(primaryServiceId);
  const start = new Date(appointment.startsAt);
  const timeZone = appointment.branchTimeZone ?? branchTimeZone ?? SALON_TIME_ZONE;
  const date = formatDate(start, timeZone);
  const time = formatTime(start, timeZone);
  const customerName = customer?.displayName ?? customer?.name ?? t("fallback.customer");
  const staffName = staff?.displayName ?? t("fallback.staff");

  const asService = (serviceId: string) => {
    const snapshot = orderedSnapshots.find((item) => item.serviceId === serviceId);
    const server = lookups.services.get(serviceId);
    return {
      id: serviceId,
      name: snapshot?.serviceName ?? snapshot?.name ?? server?.name ?? t("fallback.service"),
      price: snapshot?.unitPrice ?? server?.price ?? 0,
    };
  };

  return applyCustomerFacts({
    id: appointment.id,
    customer: {
      id: appointment.customerId,
      name: customerName,
      initials: deriveInitials(customerName),
      avatarUrl: customer?.avatarUrl ?? null,
      phone: customer?.phone ?? "",
      birthday: "",
      visits: 0,
      totalSpend: 0,
      pointBalance: 0,
      preference: "",
    },
    appointment: {
      date,
      time,
      staffName,
      note: appointment.note ?? "",
    },
    bookedService: {
      id: primaryServiceId,
      name: orderedSnapshots[0]?.serviceName ?? orderedSnapshots[0]?.name ?? primaryService?.name ?? t("fallback.service"),
      price: orderedSnapshots[0]?.unitPrice ?? primaryService?.price ?? 0,
    },
    currentService: {
      id: primaryServiceId,
      name: orderedSnapshots[0]?.serviceName ?? orderedSnapshots[0]?.name ?? primaryService?.name ?? t("fallback.service"),
      price: orderedSnapshots[0]?.unitPrice ?? primaryService?.price ?? 0,
    },
    additionalItems: appointment.serviceIds.slice(1).map((serviceId) => ({
      ...asService(serviceId),
      note: "",
      source: "catalog" as const,
    })),
    discount: (appointment.benefitDiscount ?? appointment.discount) + (appointment.manualDiscount ?? 0),
    benefitDiscount: appointment.benefitDiscount ?? appointment.discount,
    manualDiscount: appointment.manualDiscount ?? 0,
    pointsRequested: appointment.pointRedemptionIntent ?? 0,
    discountReason: appointment.discountReason ?? appointment.manualDiscountReason ?? "",
    paymentMethod: toPaymentMethod(appointment.expectedPaymentMethod),
    orderNote: appointment.checkoutNote ?? "",
    status: ["PAID", "COMPLETED"].some((status) => appointment.status.toUpperCase().includes(status)) ? "paid" : "draft",
    paidAt: null,
  }, customer);
}

export function checkoutAddonOptions(
  configuration: AdminServiceAddonConfiguration | undefined,
  branchId: string | null | undefined,
  selectedIds: ReadonlyArray<string>,
): ReadonlyArray<PaymentServiceSnapshot> {
  if (!configuration || !branchId) return [];
  const selected = new Set(selectedIds);
  return configuration.groups.flatMap((group) => {
    const selectedItems = group.items.filter((item) => selected.has(item.addonServiceId));
    if (selectedItems.length >= group.maxSelections) return [];
    const selectedNone = selectedItems.some((item) => item.addon.representsNoSelection);
    const selectedActual = selectedItems.some((item) => !item.addon.representsNoSelection);
    return group.items.flatMap((item) => {
      const branch = item.branches.find((candidate) => candidate.branchId === branchId);
      if (selected.has(item.addonServiceId) || !item.addon.active || branch?.enabled === false) return [];
      if (selectedNone && !item.addon.representsNoSelection || selectedActual && item.addon.representsNoSelection) return [];
      return [{
        id: item.addonServiceId,
        name: item.addon.name,
        price: item.addon.representsNoSelection ? 0 : branch?.priceOverride ?? item.addon.price,
      }];
    });
  });
}

export function lockedCheckoutAddonIds(
  configuration: AdminServiceAddonConfiguration | undefined,
  selectedIds: ReadonlyArray<string>,
): ReadonlySet<string> {
  const selected = new Set(selectedIds);
  return new Set(configuration?.groups.flatMap((group) => {
    const selectedInGroup = group.items.filter((item) => selected.has(item.addonServiceId));
    const minimum = group.required ? Math.max(1, group.minSelections) : group.minSelections;
    return selectedInGroup.length <= minimum ? selectedInGroup.map((item) => item.addonServiceId) : [];
  }) ?? []);
}

function AdminCheckoutComponent({ appointmentId }: { readonly appointmentId: string }) {
  const t = useTranslations("admin.payments");
  const explain = useApiErrorText();
  const tMethod = useTranslations("admin.paymentMethod");
  const tRefund = useTranslations("admin.operations.refund");
  const format = useFormatter();
  const { branchId } = useAdminBranch();
  const hasServiceEditPermission = useAdminPermission("catalog.write.branch", "catalog.write.all");
  const canRecordAssignedPayment = useAdminPermission(
    "payment.create.assigned",
    "payment.create.branch",
  );
  const canAdjustPayment = useAdminPermission("payment.create.branch");
  const canCreateReview = useAdminPermission("review.create.branch");

  // Parallel joins — same shape as the appointments page.
  const {
    data: appointment,
    error: appointmentError,
    isLoading: appointmentLoading,
    mutate: mutateAppointment,
  } = useAdminAppointment(
    branchId,
    appointmentId,
  );
  const canReadBranch = useAdminPermission("branch.read.branch", "branch.read.all");
  const branch = useAdminBranchDetail(!canReadBranch || appointment?.branchTimeZone ? null : appointment?.branchId ?? branchId);
  const canReadCustomers = useAdminPermission("customer.read.branch");
  const canReadStaff = useAdminPermission("staff.read.branch");
  const { data: customersData, mutate: mutateCustomers } = useAdminCustomers(canReadCustomers ? branchId : null);
  const { data: staffData } = useAdminStaff(undefined, canReadStaff);
  const { data: servicesData } = useAdminServices({ branchId: branchId ?? undefined, status: "ACTIVE", limit: 100 });
  const payments = useAdminAppointmentPayments(branchId, appointmentId);
  const [latestCapture, setLatestCapture] = useState<{ appointmentId: string; payment: AdminAppointmentPayment } | null>(null);
  const settlement = useMemo(
    () => {
      // A payment just taken on this screen stays paid even when the list fails to reload.
      const captured = latestCapture?.appointmentId === appointmentId ? latestCapture.payment : null;
      if (!captured && (payments.error || payments.isLoading || !payments.data)) return null;
      return buildEffectivePaymentSettlementSummary(payments.data?.items ?? [], captured);
    },
    [appointmentId, latestCapture, payments.data, payments.error, payments.isLoading],
  );
  const lookups = useMemo(() => ({
    customers: new Map((customersData?.items ?? []).map((c) => [c.id, c] as const)),
    staff: new Map((staffData?.items ?? []).map((s) => [s.id, s] as const)),
    services: new Map((servicesData?.items ?? []).map((s) => [s.id, s] as const)),
  }), [customersData, staffData, servicesData]);

  // Session working copy: seeded from server on first render, then owned by
  // the checkout panels for the rest of the session. useMemo (not useState
  // + effect) keeps setState out of an effect — the panels' `onChange`
  // handlers hydrate the working state below.
  const seededInvoice = useMemo<CheckoutInvoice | null>(() => {
    if (appointment) {
      const invoice = buildInvoiceFromServer(
        appointment,
        lookups,
        t,
        (value, timeZone) => format.dateTime(value, { timeZone, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }),
        (value, timeZone) => format.dateTime(value, { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }),
        branch.data?.timezone,
      );
      if (settlement && settlement.status !== "unpaid") {
        return {
          ...invoice,
          paymentMethod: toPaymentMethod(settlement.method),
          status: "paid",
          paidAt: settlement.paidAt,
        };
      }
      return invoice;
    }
    return null;
  }, [appointment, branch.data?.timezone, format, lookups, settlement, t]);
  const [override, setOverride] = useState<CheckoutInvoice | null>(null);
  // A capture on another device supersedes the local checkout draft.
  const paidHere = override?.status === "paid" && latestCapture?.appointmentId === appointmentId && latestCapture.payment.id === settlement?.paymentId;
  const invoice = seededInvoice?.status === "paid" && !paidHere ? seededInvoice : override ?? seededInvoice;
  const canEditServices = hasServiceEditPermission && Boolean(appointment && ["IN_SERVICE", "AWAITING_PAYMENT"].includes(appointment.status));
  const addonConfiguration = useAdminServiceAddons(canEditServices ? invoice?.currentService.id ?? null : null);
  const setInvoice = (next: CheckoutInvoice | ((current: CheckoutInvoice) => CheckoutInvoice)) => {
    setOverride((current) => {
      const base = current ?? seededInvoice;
      if (!base) return current;
      return typeof next === "function" ? next(base) : next;
    });
  };

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [cashTendered, setCashTendered] = useState("");
  const [amountReceived, setAmountReceived] = useState("");
  const [draftDiscount, setDraftDiscount] = useState<{ appointmentId: string; value: number } | null>(null);
  const [draftPoints, setDraftPoints] = useState<{ appointmentId: string; value: number } | null>(null);
  const [cashResult, setCashResult] = useState<{ tendered: number; change: number } | null>(null);
  const paymentIdempotencyKey = useRef<string | null>(null);
  const reviewIdempotencyKey = useRef<string | null>(null);
  const paymentInvoice = useMemo(() => {
    if (!invoice || invoice.status === "paid") return invoice;
    const manualDiscount = draftDiscount?.appointmentId === appointmentId ? draftDiscount.value : invoice.manualDiscount;
    const pointsRequested = draftPoints?.appointmentId === appointmentId ? draftPoints.value : invoice.pointsRequested;
    const withPoints = withPointRedemption(invoice, pointsRequested);
    return { ...withPoints, manualDiscount, discount: withPoints.benefitDiscount + manualDiscount };
  }, [appointmentId, draftDiscount, draftPoints, invoice]);
  const totals = useMemo(() => paymentInvoice ? calculatePaymentTotals(paymentInvoice) : null, [paymentInvoice]);

  // The payment list can refresh before the appointment and its discounts.
  const receiptMismatch = Boolean(settlement && settlement.status !== "unpaid" && settlement.capturedAmount !== totals?.grandTotal);
  const isServerBacked = Boolean(appointmentId && branchId && appointment);
  const serviceCatalog = useMemo(() => (servicesData?.items ?? []).filter((service) => service.active && service.serviceType !== "ADD_ON").map((service) => ({ id: service.id, name: service.name, price: service.price })), [servicesData]);
  const selectedAddonIds = useMemo(() => invoice?.additionalItems.map((item) => item.id) ?? [], [invoice?.additionalItems]);
  const additionalServices = useMemo(() => checkoutAddonOptions(addonConfiguration.data, branchId, selectedAddonIds), [addonConfiguration.data, branchId, selectedAddonIds]);
  const lockedAdditionalItemIds = useMemo(() => addonConfiguration.data ? lockedCheckoutAddonIds(addonConfiguration.data, selectedAddonIds) : new Set(selectedAddonIds), [addonConfiguration.data, selectedAddonIds]);
  const canAdjust = canAdjustPayment && Boolean(appointment && ["IN_SERVICE", "AWAITING_PAYMENT"].includes(appointment.status));
  const canCreatePayment = canRecordAssignedPayment && appointment?.status === "AWAITING_PAYMENT";
  const cashState = invoice?.paymentMethod === "cash" && totals
    ? calculateCashTenderState(totals.grandTotal, cashTendered)
    : { cashTendered: null, cashChange: null, error: null };
  const amountReceivedState = invoice?.paymentMethod && invoice.paymentMethod !== "cash" && totals
    ? calculateAmountReceivedState(totals.grandTotal, amountReceived)
    : { amountReceived: null, error: null };
  const canConfirmPayment = Boolean(canCreatePayment && settlement?.status === "unpaid" && invoice?.paymentMethod && !cashState.error && !amountReceivedState.error);

  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const persistServices = async (nextInvoice: CheckoutInvoice): Promise<string | null> => {
    if (!branchId || !appointmentId || !appointment) return t("error.noAppointment");
    try {
      const saved = await adminService.setAppointmentActualServices(
        branchId,
        appointmentId,
        { serviceIds: [nextInvoice.currentService.id, ...nextInvoice.additionalItems.map((item) => item.id)] },
        appointment.version,
      );
      setInvoice(applyServerDiscounts(nextInvoice, saved));
      await mutateAppointment({ ...saved, checkoutCustomer: appointment.checkoutCustomer, checkoutStaff: appointment.checkoutStaff }, { revalidate: false });
      return null;
    } catch (thrown) {
      // Changed on another device (409/412): reload it so the next try uses its current version.
      if (isStaleAppointmentRefusal(thrown)) void mutateAppointment();
      return explain(thrown, t("error.services"));
    }
  };

  const persistAdjustments = async (manualDiscount: number, discountReason: string, checkoutNote: string, removeCoupon = false): Promise<string | null> => {
    if (!branchId || !appointmentId || !appointment) return t("error.noAppointment");
    try {
      const saved = await adminService.updateAppointmentCheckoutAdjustments(
        branchId,
        appointmentId,
        { manualDiscount, discountReason, checkoutNote, ...(removeCoupon ? { removeCoupon: true } : {}) },
        appointment.version,
        crypto.randomUUID(),
      );
      setInvoice((current) => ({
        ...current,
        benefitDiscount: saved.benefitDiscount,
        manualDiscount: saved.manualDiscount,
        discount: saved.totalDiscount,
        discountReason: saved.discountReason,
        orderNote: saved.checkoutNote ?? "",
      }));
      await mutateAppointment({
        ...appointment,
        couponId: saved.couponId === undefined ? appointment.couponId : saved.couponId,
        total: saved.subtotal,
        discount: saved.benefitDiscount,
        benefitDiscount: saved.benefitDiscount,
        manualDiscount: saved.manualDiscount,
        manualDiscountReason: saved.discountReason,
        discountReason: saved.discountReason,
        checkoutNote: saved.checkoutNote,
        version: saved.version,
      }, { revalidate: false });
      setDraftDiscount(null);
      return null;
    } catch (thrown) {
      // Changed on another device (409/412): reload it so the next try uses its current version.
      if (isStaleAppointmentRefusal(thrown)) void mutateAppointment();
      return explain(thrown, t("error.adjustments"));
    }
  };
  const prepareConfirmation = async (manualDiscount: number, discountReason: string, checkoutNote: string, pointsRequested: number): Promise<string | null> => {
    if (!invoice) return t("error.noAppointment");
    const changed = manualDiscount !== invoice.manualDiscount || discountReason !== invoice.discountReason || checkoutNote !== invoice.orderNote;
    if (changed) {
      const error = await persistAdjustments(manualDiscount, discountReason, checkoutNote);
      if (error) return error;
    }
    setDraftPoints(appointmentId ? { appointmentId, value: pointsRequested } : null);
    setCashResult(null);
    setIsConfirmOpen(true);
    return null;
  };
  const reloadCheckout = async () => {
    const fresh = await mutateAppointment();
    setOverride(fresh ? {
      ...buildInvoiceFromServer(fresh, lookups, t,
        (value, timeZone) => format.dateTime(value, { timeZone, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }),
        (value, timeZone) => format.dateTime(value, { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }), branch.data?.timezone),
      paymentMethod: paymentInvoice?.paymentMethod ?? null,
    } : null);
    setDraftDiscount(null);
    setDraftPoints(null);
    paymentIdempotencyKey.current = null;
  };

  const handleConfirm = (receivedAmount: number | null) => {
    if (!paymentInvoice || !totals) return;
    const paymentMethod = paymentInvoice.paymentMethod;
    if (!paymentMethod) {
      setConfirmError(t("state.methodRequired"));
      return;
    }
    // Local status change so the UI flips to paid immediately.
    const result = confirmPayment(paymentInvoice, new Date().toISOString());
    setIsConfirmOpen(false);
    if (!result.ok) {
      // The validation message used to be dropped on the floor: the dialog
      // closed, no request went out, nothing on screen changed, and the staff
      // member had every reason to believe the money was taken.
      setConfirmError(t(result.error));
      return;
    }
    if (!isServerBacked || !appointment) {
      setConfirmError(t("error.noAppointment"));
      return;
    }
    setConfirmPending(true);
    setConfirmError(null);
    // Quote first, then record. Both calls carry the same point intent so the
    // screen total and the atomically captured server total cannot diverge.
    void (async () => {
      try {
        const quote = await adminService.requestAppointmentPaymentQuote(
          branchId!,
          appointmentId!,
          { pointsRequested: paymentInvoice.pointsRequested },
          appointment?.version,
        );
        // The screen's own total is only ever a preview. If it disagrees with the
        // amount the backend is about to charge, stop and say so rather than
        // confirming a number the salon read off the screen and the till will
        // never see. The field is amountDue — an earlier version of this
        // check read quote.total, which the endpoint does not return, so the
        // comparison silently never ran.
        if (typeof quote.amountDue === "number" && quote.amountDue !== totals.grandTotal) {
          setConfirmError(
            t("error.amountMismatch", {
              screen: formatMoney(totals.grandTotal),
              server: formatMoney(quote.amountDue),
            }),
          );
          await reloadCheckout();
          return;
        }
        paymentIdempotencyKey.current ??= crypto.randomUUID();
        const capture = await adminService.recordAppointmentPayment(
          branchId!,
          appointmentId!,
          buildPaymentCaptureInput(paymentMethod, receivedAmount, paymentInvoice.pointsRequested),
          // Prefer the version returned with the authoritative quote. Only
          // trust it when the response actually contains a number.
          typeof quote.version === "number" ? quote.version : appointment?.version,
          paymentIdempotencyKey.current,
        );
        paymentIdempotencyKey.current = null;
        if (capture.payment.cashTendered !== null && capture.payment.cashTendered !== undefined) {
          setCashResult({ tendered: capture.payment.cashTendered, change: capture.payment.cashChange ?? 0 });
        }
        setLatestCapture({ appointmentId: appointmentId!, payment: capture.payment });
        notifySuccess(t("paymentRecorded"));
        const checkoutCustomer = appointment.checkoutCustomer ? { ...appointment.checkoutCustomer, pointBalance: capture.pointBalance } : undefined;
        setInvoice(applyCustomerFacts(result.value, checkoutCustomer));
        setDraftPoints(null);
        await mutateAppointment({ ...capture.appointment, checkoutCustomer, checkoutStaff: appointment.checkoutStaff }, { revalidate: false });
        const [, customerRefresh] = await Promise.allSettled([payments.mutate(), mutateCustomers()]);
        if (customerRefresh.status === "fulfilled") {
          const refreshedCustomer = customerRefresh.value?.items.find((customer) => customer.id === appointment.customerId);
          setInvoice((current) => applyCustomerFacts(current, refreshedCustomer));
        }
        if (canCreateReview) setIsReviewOpen(true);
      } catch (thrown) {
        setConfirmError(explain(thrown, t("error.record")));
        if (isStaleAppointmentRefusal(thrown)) await reloadCheckout().catch(() => undefined);
      } finally {
        setConfirmPending(false);
      }
    })();
  };

  const handleReviewSubmit = async (input: { rating: number; comment: string }) => {
    if (!branchId || !appointmentId) throw new Error(t("review.submitFailed"));
    reviewIdempotencyKey.current ??= crypto.randomUUID();
    await adminService.createAppointmentReview(branchId, appointmentId, input, reviewIdempotencyKey.current);
    reviewIdempotencyKey.current = null;
    notifySuccess(t("review.submitted"));
    setIsReviewOpen(false);
  };

  if (appointmentError) {
    return (
      <AdminPageLayout>
        <p role="alert" className="rounded-lg border border-admin-danger/40 bg-admin-surface px-4 py-8 text-center text-sm text-admin-danger">
          {t("loadFailed")}
        </p>
      </AdminPageLayout>
    );
  }
  if (appointmentLoading || !appointment || !invoice || !paymentInvoice || !totals) {
    return (
      <AdminPageLayout>
        <p className="rounded-lg border border-admin-border bg-admin-surface px-4 py-8 text-center text-sm text-admin-muted">
          {t("loading")}
        </p>
      </AdminPageLayout>
    );
  }

  return (
    <AdminPageLayout>
      {payments.data?.items.length ? (
        <div className="mb-4 rounded-lg border border-admin-border bg-admin-surface px-4 py-3">
          <p className="text-xs font-semibold text-admin-ink">{t("recorded")}</p>
          <ul className="mt-2 space-y-1 text-xs text-admin-muted">
            {payments.data.items.map((payment) => (
              <li key={payment.id}>
                {paymentMethodLabel(payment.method, tMethod)} · {payment.kind === "REFUND" ? `${tRefund("heading")} −${formatMoney(payment.amount)}` : formatMoney(payment.amount)} · {paymentStatusLabel(payment.status, t)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {confirmPending ? (
        <p className="mb-4 rounded-lg border border-admin-border bg-admin-surface px-4 py-2 text-xs text-admin-muted">
          {t("submitting")}
        </p>
      ) : null}
      {payments.error && !settlement ? <p role="alert" className="mb-4 text-sm text-admin-danger">{t("history.loadFailed")}</p> : null}
      {confirmError ? (
        <p role="alert" className="mb-4 rounded-lg border border-admin-danger/40 bg-admin-surface px-4 py-2 text-xs text-admin-danger">
          {confirmError}
        </p>
      ) : null}
      {appointment.couponId && canAdjust ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-admin-border bg-admin-surface px-4 py-3">
          <p className="text-sm text-admin-muted">{t("couponRemoval.description")}</p>
          <Button variant="secondary" isDisabled={confirmPending} onPress={() => void (async () => {
            setConfirmPending(true);
            setConfirmError(null);
            try { setConfirmError(await persistAdjustments(invoice.manualDiscount, invoice.discountReason, invoice.orderNote, true)); }
            finally { setConfirmPending(false); }
          })()}>{t("couponRemoval.action")}</Button>
        </div>
      ) : null}
      {cashResult ? (
        <p role="status" className="mb-4 rounded-lg border border-admin-accent/40 bg-admin-soft px-4 py-3 text-sm font-semibold text-admin-accent">
          {t("cashResult", { tendered: formatMoney(cashResult.tendered), change: formatMoney(cashResult.change) })}
        </p>
      ) : null}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17rem_minmax(28rem,1fr)_18rem]">
        <CustomerAppointmentPanel
          invoice={invoice}
          appointmentStatus={appointment.status}
        />
        <ServiceCheckoutPanel invoice={invoice} branchId={appointment.branchId} services={serviceCatalog} additionalServices={additionalServices} lockedAdditionalItemIds={lockedAdditionalItemIds} canEdit={canEditServices} onSave={persistServices}>
          <div className="border-t border-admin-border px-4 py-4"><div className="mb-3 flex items-center gap-2"><span className="grid size-6 place-items-center rounded-md border border-admin-accent text-xs font-bold text-admin-accent">3</span><h2 className="font-bold text-admin-ink">{t("step3")}</h2></div><PaymentMethodPicker value={invoice.paymentMethod} isDisabled={!canCreatePayment || invoice.status === "paid"} onChange={(method) => { const result = setPaymentMethod(invoice, method); if (result.ok) setInvoice(result.value); }} />{invoice.paymentMethod === "cash" && totals.grandTotal > 0 && invoice.status !== "paid" ? <CashTenderPanel amountDue={totals.grandTotal} value={cashTendered} disabled={!canCreatePayment} onChange={setCashTendered} /> : null}{invoice.paymentMethod && invoice.paymentMethod !== "cash" && totals.grandTotal > 0 && invoice.status !== "paid" ? <AmountReceivedPanel amountDue={totals.grandTotal} value={amountReceived} disabled={!canCreatePayment} onChange={setAmountReceived} /> : null}<div className="mt-4 flex items-center justify-between border-t border-admin-border pt-4"><span className="text-sm font-semibold text-admin-ink">{t("grandTotalLabel")}</span><strong className="text-xl text-admin-accent">{formatMoney(totals.grandTotal)}</strong></div></div>
        </ServiceCheckoutPanel>
        <PaymentSummaryPanel key={`${invoice.status}:${invoice.manualDiscount}:${invoice.discountReason}:${invoice.orderNote}`} invoice={paymentInvoice} totals={totals} canAdjust={canAdjust} canUsePoints={canCreatePayment} canConfirmPayment={canConfirmPayment && !confirmPending} canCreateReview={canCreateReview} onSaveAdjustments={persistAdjustments} onConfirm={prepareConfirmation} onDraftDiscountChange={(value) => setDraftDiscount(value === null || !appointmentId ? null : { appointmentId, value })} onDraftPointsChange={(value) => setDraftPoints(appointmentId ? { appointmentId, value } : null)} onPreview={() => setIsPreviewOpen(true)} onReview={() => setIsReviewOpen(true)} />
      </div>
      {isConfirmOpen && invoice.status !== "paid" ? <PaymentConfirmationDialog invoice={paymentInvoice} totals={totals} cashTendered={cashTendered} amountReceived={amountReceived} isServerBacked={isServerBacked} onClose={() => setIsConfirmOpen(false)} onConfirm={handleConfirm} /> : null}
      {isPreviewOpen ? <InvoicePreviewModal invoice={paymentInvoice} branchId={appointment.branchId} totals={totals} settlement={receiptMismatch ? null : settlement} paymentsFailed={Boolean(payments.error) || receiptMismatch} onClose={() => setIsPreviewOpen(false)} /> : null}
      {isReviewOpen ? <PaymentReviewDialog customer={invoice.customer} onClose={() => setIsReviewOpen(false)} onSubmit={handleReviewSubmit} /> : null}
    </AdminPageLayout>
  );
}

export function AdminPaymentsComponent() {
  const appointmentId = useSearchParams().get("appointmentId");
  return appointmentId ? <AdminCheckoutComponent appointmentId={appointmentId} /> : <PaymentHistoryScreen />;
}

export const meta = { world: "connected", domain: "admin-payments" } as const;
