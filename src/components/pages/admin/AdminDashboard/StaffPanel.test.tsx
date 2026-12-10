import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  performanceQuery: undefined as Record<string, unknown> | undefined,
  shiftQuery: undefined as Record<string, unknown> | undefined,
  shifts: undefined as { items: unknown[] } | undefined,
}));

vi.mock("react", async (load) => ({ ...await load<typeof import("react")>(), useMemo: (compute: () => unknown) => compute() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/service", () => ({
  useAdminBranch: () => ({ branchId: "hiro" }),
  useAdminStaffPerformance: (_branchId: string, query: Record<string, unknown>) => {
    harness.performanceQuery = query;
    return {
      data: { branchTimeZone: "Asia/Tokyo", rows: [
        { staff: { id: "on", displayName: "Mai Linh" }, workingStatus: "ACTIVE" },
        { staff: { id: "rest", displayName: "Bao Ngoc" }, workingStatus: "ACTIVE" },
      ] },
      error: null,
      isLoading: false,
    };
  },
  useAdminStaffShifts: (_branchId: string, query: Record<string, unknown>) => {
    harness.shiftQuery = query;
    return { data: harness.shifts };
  },
}));

import { todayAtSalon } from "@/lib/salon-date";
import { StaffPanel } from "./StaffPanel";

function labels(node: ReactNode, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => labels(child, found));
  else if (node && typeof node === "object" && "props" in node) {
    const children = (node as ReactElement<{ children?: ReactNode }>).props.children;
    if (typeof children === "string" && (children === "staff.working" || children === "staff.off")) found.push(children);
    labels(children, found);
  }
  return found;
}

beforeEach(() => {
  harness.shifts = undefined;
});

describe("dashboard staff panel (CLIENT-43)", () => {
  it("asks for the API's largest page instead of its default 20 rows", () => {
    StaffPanel();
    expect(harness.performanceQuery).toMatchObject({ limit: 100 });
  });

  it("marks working only the technicians on today's roster in the branch's zone", () => {
    const today = todayAtSalon("Asia/Tokyo");
    harness.shifts = { items: [{ staffId: "on", localDate: today, type: "WORK" }] };
    const tree = StaffPanel();
    expect(harness.shiftQuery).toEqual({ from: today, to: today });
    expect(labels(tree)).toEqual(["staff.working", "staff.off"]);
  });

  it("shows no chip until today's roster is known", () => {
    expect(labels(StaffPanel())).toEqual([]);
  });
});
