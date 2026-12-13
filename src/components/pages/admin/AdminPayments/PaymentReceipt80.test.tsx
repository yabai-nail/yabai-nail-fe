// @vitest-environment jsdom
// QA: extra cases for the 80mm payment-history receipt, beyond PaymentHistoryReceipt.test.tsx.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import ja from "../../../../../messages/ja.json";
import vi_ from "../../../../../messages/vi.json";
import type { AdminBranch, AdminPaymentDetail } from "@/service";

const service = vi.hoisted(() => ({ payment: vi.fn(), branch: vi.fn() }));
vi.mock("@/service", () => ({ useAdminPayment: service.payment, useAdminBranchDetail: service.branch }));
import { PaymentHistoryDetailModal } from "./PaymentHistoryDetailModal";
import { PaymentReceipt } from "./PaymentReceipt";

const base: AdminPaymentDetail = {
  id: "abcdef12-3456-4789-8abc-def012345678",
  appointmentId: "appointment-11112222",
  kind: "CAPTURE",
  method: "VISA",
  amount: 12_000,
  cashTendered: null,
  cashChange: null,
  status: "SUCCEEDED",
  settlementStatus: "PAID",
  refundedAmount: 0,
  netAmount: 12_000,
  paidAt: "2026-12-13T14:30:00.000Z",
  createdAt: "2026-12-13T14:30:00.000Z",
  version: 1,
  customer: { id: "customer-1", displayName: "Nguyễn Văn An", phone: "09012345678" },
  staff: { id: "staff-1", displayName: "Thợ Mai" },
  services: [{ id: "service-1", name: "Gel tay", unitPrice: 12_000, durationMinutes: 60 }],
  appointment: { id: "appointment-11112222", startsAt: "2026-12-13T13:00:00.000Z", completedAt: null, subtotal: 12_000, benefitDiscount: 0, manualDiscount: 0, totalDiscount: 0, discountReason: "", checkoutNote: "Khách dặn riêng" },
  refunds: [],
  points: { redeemed: 0, earned: 0, reversed: 0 },
};
const branch: AdminBranch = { id: "branch-1", name: "HIRO", address: "広島市中区袋町 3番 11号", phone: "082-000-1111", timezone: "Asia/Tokyo", version: 1 };

const catalogues = { vi: vi_, ja, en } as const;
function receiptText(payment: AdminPaymentDetail, options: { locale?: keyof typeof catalogues; timeZone?: string; branch?: AdminBranch } = {}) {
  const locale = options.locale ?? "vi";
  render(<NextIntlClientProvider locale={locale} messages={catalogues[locale]} timeZone="Asia/Tokyo"><PaymentReceipt payment={payment} branch={options.branch ?? branch} timeZone={options.timeZone ?? "Asia/Tokyo"} /></NextIntlClientProvider>);
  const node = document.body.querySelector<HTMLElement>(":scope > .payment-receipt");
  if (!node) throw new Error("receipt not portalled to body");
  return { node, text: node.textContent ?? "" };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("80mm receipt content by payment kind", () => {
  it("card: names the method and never prints cash lines, even if the API sent cash fields", () => {
    const { text } = receiptText({ ...base, method: "VISA", cashTendered: 20_000, cashChange: 8_000 });
    expect(text).toContain("VISA");
    expect(text).not.toContain(vi_.admin.payments.history.cashTendered);
    expect(text).not.toContain(vi_.admin.payments.history.cashChange);
    expect(text).not.toContain("¥20.000");
  });

  it("cash: prints tendered and change", () => {
    const { text } = receiptText({ ...base, method: "CASH", cashTendered: 15_000, cashChange: 3_000 });
    expect(text).toContain("Tiền mặt");
    expect(text).toContain(`${vi_.admin.payments.history.cashTendered}¥15.000`);
    expect(text).toContain(`${vi_.admin.payments.history.cashChange}¥3.000`);
  });

  it("cash with no tendered amount recorded: no tendered/change lines", () => {
    const { text } = receiptText({ ...base, method: "CASH", cashTendered: null, cashChange: null });
    expect(text).toContain("Tiền mặt");
    expect(text).not.toContain(vi_.admin.payments.history.cashTendered);
  });

  it("fully refunded: shows the refund and a zero net", () => {
    const { text } = receiptText({ ...base, settlementStatus: "REFUNDED", refundedAmount: 12_000, netAmount: 0, refunds: [{ id: "r1", amount: 12_000, status: "SUCCEEDED", createdAt: "2026-12-13T15:00:00.000Z" }] });
    expect(text).toContain(`${vi_.admin.payments.history.totalPaid}¥12.000`);
    expect(text).toContain(`${vi_.admin.payments.history.summaryRefunded}-¥12.000`);
    expect(text).toContain(`${vi_.admin.payments.history.summaryNet}¥0`);
  });

  it("not refunded: no refund or net lines", () => {
    const { text } = receiptText(base);
    expect(text).not.toContain(vi_.admin.payments.history.summaryRefunded);
    expect(text).not.toContain(vi_.admin.payments.history.summaryNet);
  });

  it.each([
    { name: "benefit only", benefit: 1_000, manual: 0 },
    { name: "manual only", benefit: 0, manual: 700 },
    { name: "both", benefit: 1_000, manual: 700 },
  ])("discounts ($name): only the non-zero discount lines, and subtotal − discounts = total paid", ({ benefit, manual }) => {
    const subtotal = 12_000, amount = subtotal - benefit - manual;
    const { text } = receiptText({ ...base, amount, netAmount: amount, appointment: { ...base.appointment, subtotal, benefitDiscount: benefit, manualDiscount: manual, totalDiscount: benefit + manual } });
    const h = vi_.admin.payments.history;
    expect(text).toContain(`${h.serviceSubtotal}¥12.000`);
    if (benefit) expect(text).toContain(`${h.benefitDiscount}-¥1.000`); else expect(text).not.toContain(h.benefitDiscount);
    if (manual) expect(text).toContain(`${h.manualDiscount}-¥700`); else expect(text).not.toContain(h.manualDiscount);
    expect(text).toContain(`${h.totalPaid}¥${amount.toLocaleString("vi-VN")}`);
  });

  it("prints points only when used or earned", () => {
    const h = vi_.admin.payments.history;
    expect(receiptText(base).text).not.toContain(h.pointsRedeemed);
    cleanup();
    const { text } = receiptText({ ...base, points: { redeemed: 300, earned: 0, reversed: 0 } });
    expect(text).toContain(`${h.pointsRedeemed}300`);
    expect(text).not.toContain(h.pointsEarned);
  });
});

describe("80mm receipt layout and privacy", () => {
  it("keeps a long service name whole and its price unbroken on the same row", () => {
    const long = "Combo chăm sóc móng tay cao cấp: gel ombré + đính đá Swarovski + vẽ hoa 3D + dưỡng paraffin";
    const { node } = receiptText({ ...base, services: [{ id: "s-long", name: long, unitPrice: 25_000, durationMinutes: 150 }] });
    const row = [...node.querySelectorAll("li")].find((li) => li.textContent?.includes("Swarovski"));
    expect(row?.textContent).toBe(`${long}¥25.000`);
    const [name, price] = [...(row?.children ?? [])] as HTMLElement[];
    expect(name.className).not.toMatch(/truncate|line-clamp|whitespace-nowrap/);
    expect(price.className).toContain("whitespace-nowrap");
    // The print stylesheet lets long words break inside the 72mm column.
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toMatch(/\.payment-receipt\s*\{[^}]*overflow-wrap: anywhere;/);
  });

  it("prints a short transaction id, never the full id, the customer phone, staff or internal note", () => {
    const { text } = receiptText(base);
    expect(text).toContain("ABCDEF12");
    expect(text).not.toContain(base.id);
    expect(text).not.toContain(base.appointmentId);
    expect(text).not.toContain("09012345678");
    expect(text).not.toContain("Khách dặn riêng");
  });

  it("falls back to a dash for a customer without a name", () => {
    const { text } = receiptText({ ...base, customer: { ...base.customer, displayName: "" } });
    expect(text).toContain(`${vi_.admin.payments.history.columns.customer}—`);
  });

  it("omits the address line when the branch has none", () => {
    const { node } = receiptText(base, { branch: { ...branch, address: undefined, phone: null } });
    expect(node.querySelectorAll("header p")).toHaveLength(2); // YABAI NAIL + branch name
  });

  it("prints the time in the given salon zone, not the browser's", () => {
    // 14:30Z = 23:30 Tokyo on 13/12, 21:30 Ho Chi Minh.
    expect(receiptText(base).text).toContain("23:30");
    cleanup();
    expect(receiptText(base, { timeZone: "Asia/Ho_Chi_Minh" }).text).toContain("21:30");
  });

  it.each(["ja", "en"] as const)("translates every label (%s)", (locale) => {
    const h = catalogues[locale].admin.payments.history;
    const { text } = receiptText({ ...base, method: "CASH", cashTendered: 13_000, cashChange: 1_000, refundedAmount: 1_000, netAmount: 11_000, points: { redeemed: 10, earned: 5, reversed: 0 } }, { locale });
    for (const key of ["transactionId", "serviceSubtotal", "totalPaid", "summaryRefunded", "summaryNet", "methodLabel", "cashTendered", "cashChange", "pointsRedeemed", "pointsEarned", "receiptThanks", "receiptPhone"] as const) expect(text).toContain(h[key]);
    expect(text).toContain(h.columns.customer);
    expect(text).not.toContain("Cảm ơn quý khách");
  });
});

describe("only the receipt is in the print area", () => {
  it("is a sibling of the modal under <body>, with none of the modal's chrome inside it", () => {
    service.payment.mockReturnValue({ data: base, isLoading: false, error: undefined, mutate: vi.fn() });
    service.branch.mockReturnValue({ data: branch, isLoading: false });
    render(<NextIntlClientProvider locale="vi" messages={vi_} timeZone="Asia/Tokyo"><PaymentHistoryDetailModal branchId="branch-1" paymentId={base.id} onClose={() => {}} /></NextIntlClientProvider>);
    const receipts = document.body.querySelectorAll(".payment-receipt");
    expect(receipts).toHaveLength(1);
    const receipt = receipts[0] as HTMLElement;
    expect(receipt.parentElement).toBe(document.body);
    expect(receipt.querySelector("button, [role='dialog']")).toBeNull();
    expect(receipt.textContent).not.toContain(vi_.admin.payments.history.detailTitle);
    expect(receipt.textContent).not.toContain(vi_.admin.payments.history.close);
    // And the modal's dialog is not inside the receipt (the print rule hides every other body child).
    expect(document.querySelector("[role='dialog']")?.closest(".payment-receipt")).toBeNull();
  });

  it("does not render a receipt for another branch's cached detail", () => {
    service.payment.mockReturnValue({ data: base, isLoading: false, error: undefined, mutate: vi.fn() });
    service.branch.mockReturnValue({ data: { ...branch, id: "other-branch" }, isLoading: false });
    render(<NextIntlClientProvider locale="vi" messages={vi_} timeZone="Asia/Tokyo"><PaymentHistoryDetailModal branchId="branch-1" paymentId={base.id} onClose={() => {}} /></NextIntlClientProvider>);
    expect(document.body.querySelector(".payment-receipt")).toBeNull();
  });
});
