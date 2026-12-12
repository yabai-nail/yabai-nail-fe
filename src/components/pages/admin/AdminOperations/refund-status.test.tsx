import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import ja from "../../../../../messages/ja.json";
import vn from "../../../../../messages/vi.json";

const state = vi.hoisted(() => ({ status: "SUCCEEDED" }));
vi.mock("@heroui/react", () => {
  const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { Card: Plain, Button: Plain, Chip: Object.assign(Plain, { Label: Plain }) };
});
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/blocks/admin/AdminDateField", () => ({ AdminDateField: () => null }));
vi.mock("@/service", () => ({
  adminService: {},
  useAdminBranch: () => ({ branchId: "branch" }),
  useAdminBranchDetail: () => ({ data: { timezone: "Asia/Tokyo" } }),
  useAdminPermission: (permission: string) => permission === "refund.create.branch",
  useAdminAppointments: () => ({ data: { items: [] } }),
  useAdminCustomers: () => ({ data: { items: [] } }),
  useAdminAppointmentPayments: () => ({ data: { items: [] } }),
  useAdminPaymentRefund: () => ({ data: { amount: 1000, status: state.status } }),
}));

import { AdminOperationsComponent } from "./component";

it.each([{ locale: "en", messages: en }, { locale: "ja", messages: ja }, { locale: "vi", messages: vn }])("E3-WEB-3: refund results use $locale status labels", ({ locale, messages }) => {
  for (const [status, label] of Object.entries(messages.admin.payments.status)) {
    state.status = status;
    const html = renderToStaticMarkup(<NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Tokyo"><AdminOperationsComponent /></NextIntlClientProvider>);
    expect(html).toContain(label);
    expect(html).not.toContain(status);
  }
});
