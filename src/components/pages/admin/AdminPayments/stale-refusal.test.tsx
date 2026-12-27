import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ reload: vi.fn(), adjust: vi.fn(), services: vi.fn(), quote: vi.fn(), record: vi.fn(), payments: vi.fn(), states: [] as unknown[], slot: 0, setters: [] as ReturnType<typeof vi.fn>[] }));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.slot++;
    const setter = vi.fn();
    harness.setters[slot] = setter;
    return [slot in harness.states ? harness.states[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial, setter];
  },
  useMemo: (compute: () => unknown) => compute(),
  useRef: (initial: unknown) => ({ current: initial }),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
  useFormatter: () => ({ dateTime: () => "10/12/2026" }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => "a1" }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  adminService: { requestAppointmentPaymentQuote: harness.quote, recordAppointmentPayment: harness.record, updateAppointmentCheckoutAdjustments: harness.adjust, setAppointmentActualServices: harness.services },
  useAdminAppointment: () => ({
    data: { id: "a1", customerId: "c1", branchId: "hiro", staffId: "s1", serviceIds: ["svc"], services: [{ serviceId: "svc", unitPrice: 8000 }], startsAt: "2026-12-10T01:00:00.000Z", endsAt: "2026-12-10T02:00:00.000Z", status: "AWAITING_PAYMENT", total: 8000, discount: 0, version: 5 },
    error: undefined,
    isLoading: false,
    mutate: harness.reload,
  }),
  useAdminAppointmentPayments: harness.payments,
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminBranchDetail: () => ({ data: { timezone: "Asia/Tokyo" } }),
  useAdminCustomers: () => ({ data: { items: [] }, mutate: vi.fn() }),
  useAdminServices: () => ({ data: { items: [] } }),
  useAdminServiceAddons: () => ({ data: undefined }),
  useAdminStaff: () => ({ data: { items: [] } }),
  useAdminPermission: () => true,
}));

import { AdminPaymentsComponent } from "./component";
import { initialCheckoutInvoice } from "./data";

type Props = Record<string, unknown>;

function find(node: ReactNode, name: string): ReactElement<Props> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, name); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<Props & { children?: ReactNode }>;
    if (typeof element.type === "function" && element.type.name === name) return element;
    return find(element.props.children, name);
  }
}

function checkout() {
  const screen = AdminPaymentsComponent() as ReactElement<Props>;
  return (screen.type as (props: Props) => ReactNode)(screen.props);
}

const changed = (status: number) => Object.assign(new Error("Du lieu da thay doi."), { code: status === 412 ? "PRECONDITION_FAILED" : "VERSION_CONFLICT", status });

beforeEach(() => {
  vi.clearAllMocks();
  harness.slot = 0;
  harness.states = [];
  harness.setters = [];
  harness.payments.mockReturnValue({ data: { items: [] }, mutate: vi.fn() });
});

it("withholds printing while the appointment total differs from the capture", () => {
  harness.states[3] = true;
  harness.payments.mockReturnValueOnce({ data: { items: [{ id: "paid", kind: "CAPTURE", status: "SUCCEEDED", amount: 7000, method: "VISA" }] } });
  const preview = find(checkout(), "InvoicePreviewModal")!.props;
  expect(preview.settlement).toBeNull();
  expect(preview.paymentsFailed).toBe(true);
});

it("keeps the just-captured points and balance during local refresh", () => {
  const invoice = find(checkout(), "PaymentSummaryPanel")!.props.invoice as typeof initialCheckoutInvoice;
  harness.states[0] = { appointmentId: "a1", payment: { id: "paid", kind: "CAPTURE", status: "SUCCEEDED", amount: 7500, method: "VISA" } };
  harness.states[1] = { ...invoice, status: "paid", paymentMethod: "visa", pointsRequested: 500, benefitDiscount: 500, discount: 500, customer: { ...invoice.customer, pointBalance: 100 } };
  harness.states[3] = true;
  harness.slot = 0;
  expect(find(checkout(), "InvoicePreviewModal")!.props).toMatchObject({
    invoice: { pointsRequested: 500, customer: { pointBalance: 100 } },
    totals: { grandTotal: 7500 },
    settlement: { capturedAmount: 7500 },
  });
});

it("drops local checkout edits when another device captures payment", () => {
  const { invoice } = find(checkout(), "PaymentSummaryPanel")!.props;
  harness.states[1] = { ...(invoice as typeof initialCheckoutInvoice), paymentMethod: "cash" };
  harness.states[3] = true;
  harness.states[7] = { appointmentId: "a1", value: 1000 };
  harness.states[8] = { appointmentId: "a1", value: 500 };
  harness.slot = 0;
  expect(find(checkout(), "InvoicePreviewModal")!.props.totals).toMatchObject({ grandTotal: 6500 });

  harness.payments.mockReturnValueOnce({ data: { items: [{ id: "paid", kind: "CAPTURE", status: "SUCCEEDED", amount: 8000, method: "VISA" }] } });
  harness.slot = 0;
  expect(find(checkout(), "InvoicePreviewModal")!.props).toMatchObject({
    invoice: { status: "paid", paymentMethod: "visa", manualDiscount: 0, pointsRequested: 0 },
    totals: { grandTotal: 8000, discount: 0 },
    settlement: { capturedAmount: 8000 },
  });
});

it.each([false, true])("allows a valid cash payment only when confirmation is idle (pending: %s)", (pending) => {
  harness.states[1] = { ...initialCheckoutInvoice, status: "draft", paymentMethod: "cash", pointsRequested: 0 };
  harness.states[5] = "50000";
  harness.states[11] = pending;
  expect(find(checkout(), "PaymentSummaryPanel")!.props.canConfirmPayment).toBe(!pending);
});

it.each([
  { isLoading: true, error: undefined, data: undefined },
  { isLoading: false, error: new Error("failed"), data: { items: [] } },
])("withholds settlement from the preview while loading or after a failed refresh", (payments) => {
  harness.states[3] = true;
  harness.payments.mockReturnValueOnce(payments);
  const preview = find(checkout(), "InvoicePreviewModal")!.props;
  expect(preview.settlement).toBeNull();
  expect(preview.paymentsFailed).toBe(Boolean(payments.error));
});

it.each([
  { isLoading: true, error: undefined, data: undefined },
  { isLoading: false, error: new Error("failed"), data: undefined },
])("does not allow a payment while the visit's payments are unknown", (payments) => {
  harness.states[1] = { ...initialCheckoutInvoice, status: "draft", paymentMethod: "cash", pointsRequested: 0 };
  harness.states[5] = "50000";
  harness.payments.mockReturnValueOnce(payments);
  expect(find(checkout(), "PaymentSummaryPanel")!.props.canConfirmPayment).toBe(false);
});

it("E3-CO-7: checkout contains no developer banner", () => {
  function text(node: ReactNode): string {
    if (typeof node === "string") return node;
    if (Array.isArray(node)) return node.map(text).join(" ");
    if (node && typeof node === "object" && "props" in node) return text((node as ReactElement<{ children?: ReactNode }>).props.children);
    return "";
  }
  expect(text(checkout())).not.toContain("serverBackedNote");
});

describe("checkout writes refused because the appointment changed elsewhere (CLIENT-32)", () => {
  it.each([409, 412])("discount and note: reloads the appointment after a %s and explains it", async (status) => {
    harness.adjust.mockRejectedValueOnce(changed(status));
    const save = find(checkout(), "PaymentSummaryPanel")!.props.onSaveAdjustments as (discount: number, reason: string, note: string) => Promise<string | null>;
    expect(await save(500, "Regular", "")).toBe(status === 412 ? "PRECONDITION_FAILED" : "VERSION_CONFLICT");
    expect(harness.adjust).toHaveBeenCalledWith("hiro", "a1", expect.anything(), 5, expect.any(String));
    expect(harness.reload).toHaveBeenCalledWith();
  });

  it.each([409, 412])("services: reloads the appointment after a %s", async (status) => {
    harness.services.mockRejectedValueOnce(changed(status));
    const panel = find(checkout(), "ServiceCheckoutPanel")!.props;
    const save = panel.onSave as (invoice: unknown) => Promise<string | null>;
    await save(panel.invoice);
    expect(harness.reload).toHaveBeenCalledWith();
  });

  it("keeps the appointment for a refusal that says nothing about its version", async () => {
    harness.adjust.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "VALIDATION_FAILED", status: 422 }));
    const save = find(checkout(), "PaymentSummaryPanel")!.props.onSaveAdjustments as (discount: number, reason: string, note: string) => Promise<string | null>;
    await save(500, "Regular", "");
    expect(harness.reload).not.toHaveBeenCalled();
  });
});

it.each(["amount", "409", "412"])("E3-CO-2: reloads and discards stale working amounts after %s refusal", async (kind) => {
  harness.states[1] = { ...initialCheckoutInvoice, status: "draft", paymentMethod: "cash", pointsRequested: 0 };
  harness.states[2] = true;
  const dialog = find(checkout(), "PaymentConfirmationDialog")!.props;
  const total = (dialog.totals as { grandTotal: number }).grandTotal;
  harness.quote.mockResolvedValueOnce({ amountDue: kind === "amount" ? total - 500 : total, version: 5 });
  if (kind !== "amount") harness.record.mockRejectedValueOnce(changed(Number(kind)));
  (dialog.onConfirm as (amount: number) => void)(total);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(harness.quote).toHaveBeenCalled();
  if (kind === "amount") expect(harness.record).not.toHaveBeenCalled();
  else expect(harness.record).toHaveBeenCalled();
  expect(harness.reload).toHaveBeenCalledWith();
  expect(harness.setters[1]).toHaveBeenCalledWith(null);
});
