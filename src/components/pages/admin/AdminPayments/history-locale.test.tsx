import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import ja from "../../../../../messages/ja.json";
import vn from "../../../../../messages/vi.json";

const state = vi.hoisted(() => ({ payment: {
  id: "capture", appointmentId: "appointment", kind: "CAPTURE" as const, method: "CASH", amount: 6000,
  status: "SUCCEEDED", settlementStatus: "PAID" as const, refundedAmount: 0, netAmount: 6000,
  paidAt: "2026-12-10T01:00:00Z", createdAt: "2026-12-10T01:00:00Z", version: 1,
  customer: { id: "c1", displayName: "Customer", phone: "0900000000" }, staff: { id: "s1", displayName: "Technician" },
  services: [], appointment: { subtotal: 6000 }, points: { redeemed: 0, earned: 60 }, refunds: [],
} }));
vi.mock("@heroui/react", () => {
  const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { Button: Plain, Card: Object.assign(Plain, { Footer: Plain }), Modal: Object.assign(Plain, { Backdrop: Plain, Container: Plain, Dialog: Plain, Header: Plain, Heading: Plain, Body: Plain, Footer: Plain }) };
});
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/blocks/admin/AdminSearchField", () => ({ AdminSearchField: () => null }));
vi.mock("@/components/blocks/admin/AdminPagination", () => ({ AdminPagination: () => null }));
vi.mock("@/components/blocks/admin/AdminSelectField", () => ({ AdminSelectField: ({ options }: { options: Array<{ value: string; label: string }> }) => <select>{options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select> }));
vi.mock("@/service", () => ({
  useAdminBranch: () => ({ branchId: "branch" }),
  useAdminBranchDetail: () => ({ data: { timezone: "Asia/Tokyo" } }),
  useAdminPermission: () => true,
  useAdminPayments: () => ({ data: { items: [] } }),
  useAdminPayment: () => ({ data: state.payment }),
  useAdminReportExport: () => ({ data: undefined }),
}));

import { PaymentHistoryTable } from "./PaymentHistoryTable";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { PaymentHistoryDetailModal } from "./PaymentHistoryDetailModal";

it.each([{ locale: "en", messages: en }, { locale: "ja", messages: ja }, { locale: "vi", messages: vn }])("E3-CO-4: history table, mobile card, detail and filter use $locale method labels", ({ locale, messages }) => {
  const render = (node: ReactNode) => renderToStaticMarkup(<NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Tokyo">{node}</NextIntlClientProvider>);
  for (const method of ["CASH", "PAYPAY", "VISA", "NO_CHARGE"]) {
    state.payment.method = method;
    const label = messages.admin.paymentMethod[method.toLowerCase() as keyof typeof messages.admin.paymentMethod];
    const table = render(<PaymentHistoryTable items={[state.payment]} onSelect={vi.fn()} />);
    expect(table.split(label)).toHaveLength(3); // Desktop row and mobile card.
    expect(render(<PaymentHistoryDetailModal branchId="branch" paymentId="capture" onClose={vi.fn()} />)).toContain(label);
    if (method !== "NO_CHARGE") expect(render(<PaymentHistoryScreen />)).toContain(`value="${method}">${label}</option>`);
  }
});
