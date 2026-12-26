// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next-intl", async (load) => {
  const { createFormatter } = await load<typeof import("next-intl")>();
  return {
    useTranslations: () => (key: string) => key,
    useFormatter: () => createFormatter({ locale: "en", timeZone: "America/New_York" }),
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { toCustomerRow } from "./component";
import { CustomerDetailPanel } from "./CustomerDetailPanel";
import { CustomerTable } from "./CustomerTable";

afterEach(cleanup);

it("uses the branch day for visits and keeps birthdays as calendar dates", () => {
  const customer = toCustomerRow({ id: "a", displayName: "A", version: 1, lastVisitAt: "2026-01-01T16:30:00Z", birthday: "1998-02-03" }, "");
  const empty = toCustomerRow({ id: "b", displayName: "B", version: 1 }, "");
  render(<>
    <CustomerTable customers={[customer, empty]} timeZone="Asia/Ho_Chi_Minh" selectedId={null} onSelect={vi.fn()} />
    <CustomerDetailPanel customer={customer} />
    <CustomerDetailPanel customer={empty} />
  </>);
  expect(screen.getByText(/Jan 1, 2026.*11:30/)).toBeTruthy();
  expect(screen.getByText("Feb 3, 1998")).toBeTruthy();
  expect(screen.getAllByText("\u2014")).toHaveLength(2);
});

it("marks only a phone nobody has confirmed", () => {
  const row = (id: string, phoneVerified?: boolean | null) => toCustomerRow({ id, displayName: id, phone: "09******78", version: 1, phoneVerified }, "");
  // Null: no phone at all. Undefined: an API that does not send the state yet.
  render(<CustomerTable customers={[row("typed", false), row("confirmed", true), row("none", null), row("old")]} selectedId={null} onSelect={vi.fn()} />);
  expect(screen.getAllByText("phoneUnverified").map((mark) => mark.closest("tr")?.textContent)).toEqual([expect.stringContaining("typed")]);
});
