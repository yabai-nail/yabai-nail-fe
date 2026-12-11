import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  nextState: 0,
  writes: [] as Array<{ slot: number; value: unknown }>,
  create: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    return [typeof initial === "function" ? (initial as () => unknown)() : initial, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useRef: () => ({ current: null }),
  useEffect: () => undefined,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "vi" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    readonly details?: unknown;
    constructor(input: { message: string; code?: string; details?: unknown }) { super(input.message); this.code = input.code; this.details = input.details; }
  },
  adminService: { createSale: harness.create, updateSale: vi.fn() },
}));

import { ApiClientError } from "@/service";
import { newSaleForm } from "./data";
import { SaleForm } from "./SaleForm";

const NOW = new Date("2026-11-13T10:00:00+09:00");
// useState order in SaleForm: 0 form, 1 attempted, 2 serverField, 3 error.
const ERROR_SLOT = 3;

function findSubmit(node: ReactNode): ((event: { preventDefault: () => void }) => void) | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = findSubmit(child); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const props = (node as ReactElement<{ onSubmit?: (event: { preventDefault: () => void }) => void; children?: ReactNode }>).props;
    return props.onSubmit ?? findSubmit(props.children);
  }
}

beforeEach(() => {
  harness.nextState = 0;
  harness.writes = [];
  vi.clearAllMocks();
});

describe("saving a sale (C9)", () => {
  it("names a refused branch scope instead of a bare save failure: a sale covers every branch", async () => {
    harness.create.mockRejectedValue(new ApiClientError({ message: "Chuong trinh sale ap dung cho moi chi nhanh.", code: "SALE_BRANCH_SCOPE_UNSUPPORTED", details: { field: "branchIds" } }));
    const form = { ...newSaleForm(NOW), name: "Year end", ruleValue: "5000", designs: { mode: "ALL" as const, groupIds: [], itemIds: [] } };
    const tree = SaleForm({ sale: null, initial: form, designTargets: [], serviceTargets: [], tierGroups: [], categoryGroups: [], status: { preview: "ready" } as never, onClose: vi.fn(), onSaved: vi.fn(), onReload: vi.fn() });
    findSubmit(tree)!({ preventDefault: () => undefined });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(harness.create).toHaveBeenCalledWith(expect.not.objectContaining({ branchIds: expect.anything() }));
    expect(harness.writes).toContainEqual({ slot: ERROR_SLOT, value: "SALE_BRANCH_SCOPE_UNSUPPORTED" });
  });
});
