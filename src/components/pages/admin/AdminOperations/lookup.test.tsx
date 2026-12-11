import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const grants = vi.hoisted(() => ({ current: new Set<string>() }));

vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
  useFormatter: () => ({ dateTime: () => "" }),
}));
vi.mock("@heroui/react", () => {
  const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { Card: Plain, Button: Plain, Chip: Object.assign(Plain, { Label: Plain }) };
});
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/blocks/admin/AdminPagination", () => ({ AdminPagination: () => null }));
vi.mock("@/service", () => ({
  adminService: {},
  useAdminBranch: () => ({ branchId: "branch" }),
  useAdminPermission: (...anyOf: string[]) => anyOf.some((permission) => grants.current.has(permission)),
}));

import { AdminOperationsComponent } from "./component";

const showsLookup = () => renderToStaticMarkup(<AdminOperationsComponent />).includes("customerLookup.heading");

beforeEach(() => {
  grants.current = new Set();
});

describe("Operations customer lookup (CLIENT-34)", () => {
  it("is offered to a technician who checks visits in", () => {
    grants.current = new Set(["appointment.checkin.branch"]);
    expect(showsLookup()).toBe(true);
  });

  it("is offered to whoever reads the branch's customers", () => {
    grants.current = new Set(["customer.read.branch"]);
    expect(showsLookup()).toBe(true);
  });

  it("is hidden from a login the lookup would refuse", () => {
    grants.current = new Set(["refund.read.branch"]);
    expect(showsLookup()).toBe(false);
  });
});
