import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  query: "",
  lookups: [] as unknown[][],
  found: [] as Array<{ id: string }>,
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: () => [harness.query, vi.fn()],
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/service", () => ({
  useAdminCustomerLookup: (...args: unknown[]) => {
    harness.lookups.push(args);
    return { data: args[0] ? { items: harness.found } : undefined };
  },
}));

import { AppointmentCustomerPicker, serverPhoneQuery } from "./AppointmentCustomerPicker";

const CUSTOMERS = [
  { id: "c1", name: "Aoi", phone: "09******78" },
  { id: "c2", name: "Mika", phone: "08******11" },
];

function listed(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(listed);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as ReactElement<{ role?: string; children?: ReactNode }>;
  return element.props.role === "radio" ? [String(element.key)] : listed(element.props.children);
}
const render = () => AppointmentCustomerPicker({ branchId: "b1", customers: CUSTOMERS as never, value: "", onChange: vi.fn() });

beforeEach(() => {
  harness.lookups = [];
  harness.found = [];
});

describe("finding a walk-in by phone at the counter (CLIENT-35)", () => {
  it("asks the server only for a complete number", () => {
    expect(serverPhoneQuery("090-1234-5678")).toBe("09012345678");
    expect(serverPhoneQuery("0901")).toBeNull();
    expect(serverPhoneQuery("Aoi 0901234567")).toBeNull();
  });

  it("lists the customer the server matched, although their phone shows masked", () => {
    harness.query = "0901234578";
    harness.found = [{ id: "c1" }];
    expect(listed(render())).toEqual(["c1"]);
    expect(harness.lookups).toContainEqual(["b1", { q: "0901234578" }]);
  });

  it("stays local for a name", () => {
    harness.query = "mika";
    expect(listed(render())).toEqual(["c2"]);
    expect(harness.lookups).toEqual([[null, null]]);
  });
});
