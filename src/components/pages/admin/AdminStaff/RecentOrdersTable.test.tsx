import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../../../../messages/ja.json";
import { RecentOrdersTable } from "./RecentOrdersTable";

vi.mock("@/service", () => ({
  useAdminAppointments: () => {
    const visit = { staffId: "staff", status: "COMPLETED", startsAt: "2026-09-26T16:30:00Z", serviceIds: [] };
    return { data: { items: [{ ...visit, id: "legacy" }, { ...visit, id: "frozen", branchTimeZone: "Asia/Tokyo" }] } };
  },
  useAdminCustomers: () => ({}),
  useAdminServices: () => ({}),
}));

it("shows the appointment's zone or the branch fallback in the reader's locale", () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="ja" messages={messages} timeZone="UTC">
      <RecentOrdersTable branchId="b" staffId="staff" staffName="Yuki" timeZone="Asia/Ho_Chi_Minh" />
    </NextIntlClientProvider>,
  );
  expect(html).toContain("09/26 23:30");
  expect(html).toContain("09/27 01:30");
});
