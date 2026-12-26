import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import messages from "../../../../../messages/en.json";
import { CategoryTable } from "./CategoryTable";

vi.mock("@/service", () => ({
  useAdminBranchList: () => ({ data: { items: [{ id: "known", name: "Central" }] } }),
  useAdminServiceCategories: () => ({ data: { items: [
    { id: "cat", name: "Gel", code: "GEL", branchIds: ["missing-id"], serviceIds: [] },
  ] } }),
}));

it("shows the unknown branch label in the cell and tooltip even when counts match", () => {
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="Asia/Tokyo" messages={messages}>
      <CategoryTable services={[]} canWrite={false} />
    </NextIntlClientProvider>,
  );
  const label = messages.admin.auditLogs.unknownBranch;
  expect(markup).toContain(`title="${label}">${label}</td>`);
  expect(markup).not.toContain("missing-id");
});
