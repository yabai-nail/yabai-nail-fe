// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { toCustomerRow } from "./component";
import { CustomerTable } from "./CustomerTable";

afterEach(cleanup);

it("marks only a phone nobody has confirmed", () => {
  const row = (id: string, phoneVerified?: boolean | null) => toCustomerRow({ id, displayName: id, phone: "09******78", version: 1, phoneVerified }, "");
  // Null: no phone at all. Undefined: an API that does not send the state yet.
  render(<CustomerTable customers={[row("typed", false), row("confirmed", true), row("none", null), row("old")]} selectedId={null} onSelect={vi.fn()} />);
  expect(screen.getAllByText("phoneUnverified").map((mark) => mark.closest("tr")?.textContent)).toEqual([expect.stringContaining("typed")]);
});
