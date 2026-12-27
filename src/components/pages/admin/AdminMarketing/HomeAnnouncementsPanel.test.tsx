import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import messages from "../../../../../messages/en.json";
import { HomeAnnouncementsPanel } from "./HomeAnnouncementsPanel";

vi.mock("@/service", () => ({
  useAdminBranchList: () => ({ data: { items: [{ id: "known", name: "Central" }] } }),
  useAdminHomeAnnouncements: () => ({ data: { version: 1, items: [
    { id: "news", title: "Update", message: "", active: true, branchIds: ["known", "missing-id"] },
  ] } }),
}));

it("keeps known branch names and replaces unresolved announcement IDs", () => {
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="Asia/Tokyo" messages={messages}>
      <HomeAnnouncementsPanel canWrite={false} />
    </NextIntlClientProvider>,
  );
  expect(markup).toContain(`Central, ${messages.admin.auditLogs.unknownBranch}`);
  expect(markup).not.toContain("missing-id");
});
