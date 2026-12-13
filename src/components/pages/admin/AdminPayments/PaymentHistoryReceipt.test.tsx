// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/vi.json";
import type { AdminPaymentDetail } from "@/service";

const service = vi.hoisted(() => ({ payment: vi.fn(), branch: vi.fn() }));
vi.mock("@/service", () => ({ useAdminPayment: service.payment, useAdminBranchDetail: service.branch }));
import { PaymentHistoryDetailModal } from "./PaymentHistoryDetailModal";

const payment: AdminPaymentDetail = {
  id: "9f3c2a1b-7d4e-4c11-a2b3-0123456789ab",
  appointmentId: "appointment-87654321",
  kind: "CAPTURE",
  method: "CASH",
  amount: 9_500,
  cashTendered: 10_000,
  cashChange: 500,
  status: "SUCCEEDED",
  settlementStatus: "PARTIALLY_REFUNDED",
  refundedAmount: 1_000,
  netAmount: 8_500,
  paidAt: "2026-09-29T03:05:00.000Z",
  createdAt: "2026-09-29T03:05:00.000Z",
  version: 1,
  customer: { id: "customer-1", displayName: "Cao Thị Tâm", phone: "0914162253" },
  staff: { id: "staff-1", displayName: "Linh" },
  services: [
    { id: "service-1", name: "Gel dài móng", unitPrice: 8_000, durationMinutes: 90 },
    { id: "service-2", name: "Vẽ hoa", unitPrice: 3_000, durationMinutes: 30 },
  ],
  appointment: { id: "appointment-87654321", startsAt: "2026-09-29T01:00:00.000Z", completedAt: null, subtotal: 11_000, benefitDiscount: 1_000, manualDiscount: 500, totalDiscount: 1_500, discountReason: "", checkoutNote: "" },
  refunds: [{ id: "refund-1", amount: 1_000, status: "SUCCEEDED", createdAt: "2026-09-29T05:00:00.000Z" }],
  points: { redeemed: 200, earned: 85, reversed: 0 },
};
const branch = { id: "branch-1", name: "HIRO", address: "広島市中区袋町 3番 11号", phone: "082-000-1111", timezone: "Asia/Tokyo", version: 1 };

function open(detail: AdminPaymentDetail | null = payment, branchState: object = { data: branch, isLoading: false }) {
  service.payment.mockReturnValue({ data: detail ?? undefined, isLoading: !detail, error: undefined, mutate: vi.fn() });
  service.branch.mockReturnValue(branchState);
  render(<NextIntlClientProvider locale="vi" messages={messages} timeZone="Asia/Tokyo"><PaymentHistoryDetailModal branchId="branch-1" paymentId={payment.id} timeZone="Asia/Tokyo" onClose={() => {}} /></NextIntlClientProvider>);
}
const receipt = () => document.body.querySelector<HTMLElement>(":scope > .payment-receipt");
const printButton = () => screen.getByRole("button", { name: /In hóa đơn/ });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("payment history 80mm receipt", () => {
  it("renders the receipt as a direct child of body and prints it from the detail modal", () => {
    open();
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const text = receipt()?.textContent ?? "";
    expect(text).toContain("YABAI NAIL");
    expect(text).toContain("HIRO");
    expect(text).toContain("広島市中区袋町 3番 11号");
    expect(text).toContain("082-000-1111");
    expect(text).toContain("29/09/2026");
    expect(text).toContain("12:05");
    expect(text).toContain("9F3C2A1B");
    expect(text).toContain("Cao Thị Tâm");
    expect(text).toContain("Gel dài móng");
    expect(text).toContain("¥8.000");
    expect(text).toContain("Vẽ hoa");
    expect(text).toContain("¥11.000");
    expect(text).toContain("-¥1.000");
    expect(text).toContain("-¥500");
    expect(text).toContain("¥9.500");
    expect(text).toContain("¥8.500");
    expect(text).toContain("Tiền mặt");
    expect(text).toContain("¥10.000");
    expect(text).toContain("Tiền thối");
    expect(text).toContain("200");
    expect(text).toContain("+85");
    expect(text).toContain("Cảm ơn quý khách");
    fireEvent.click(printButton());
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("omits cash, refund and phone lines that do not apply", () => {
    open({ ...payment, method: "VISA", cashTendered: null, cashChange: null, refundedAmount: 0, netAmount: 9_500, settlementStatus: "PAID", refunds: [], points: { redeemed: 0, earned: 0, reversed: 0 } }, { data: { ...branch, phone: null }, isLoading: false });
    const text = receipt()?.textContent ?? "";
    expect(text).toContain("VISA");
    expect(text).not.toContain("Tiền khách đưa");
    expect(text).not.toContain("Tiền thối");
    expect(text).not.toContain("Thực thu");
    expect(text).not.toContain("ĐT");
    expect(text).not.toContain("Điểm đã dùng");
    expect(text).not.toContain("Điểm được cộng");
  });

  it("does not offer printing until the payment and its branch have loaded", () => {
    open(payment, { data: undefined, isLoading: true });
    expect(printButton()).toHaveProperty("disabled", true);
    expect(receipt()).toBeNull();
    cleanup();
    open(null);
    expect(printButton()).toHaveProperty("disabled", true);
    expect(receipt()).toBeNull();
  });

  it("removes the receipt from the page when the modal closes", () => {
    open();
    expect(receipt()).not.toBeNull();
    cleanup();
    expect(receipt()).toBeNull();
  });
});

describe("print stylesheet", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const print = css.slice(css.lastIndexOf("@media print"));

  it("prints only the 80mm receipt on its own zero-margin page, 72mm wide, black on white", () => {
    expect(css).toMatch(/@page payment-receipt\s*\{[^}]*margin: 0;/);
    // An invalid two-value size (80mm + auto) is dropped by browsers: the roll length comes from the printer.
    expect(css).not.toMatch(/size:\s*80mm\s+auto/);
    expect(css).toMatch(/\.payment-receipt\s*\{\s*display: none;/);
    expect(print).toContain("body:has(> .payment-receipt) > *:not(.payment-receipt)");
    expect(print).toMatch(/\.payment-receipt\s*\{[^}]*display: block !important;[^}]*page: payment-receipt;[^}]*width: 72mm;/);
    expect(print).toMatch(/\.payment-receipt \*\s*\{[^}]*color: #000 !important;[^}]*box-shadow: none !important;/);
  });

  it("sets the receipt in a 12px monospace stack so its columns line up on thermal paper", () => {
    expect(print).toMatch(/\.payment-receipt\s*\{[^}]*font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace;[^}]*font-size: 12px;/);
  });

  it("keeps the checkout invoice print rules intact", () => {
    expect(print).toContain("body:has(.invoice-print) *:not(:has(.invoice-print)):not(.invoice-print):not(.invoice-print *)");
    expect(print).toContain('.invoice-print [data-slot="modal-dialog"]');
    // The receipt's page size must not leak onto the checkout invoice's pages.
    expect(css).not.toMatch(/@page\s*\{/);
  });
});
