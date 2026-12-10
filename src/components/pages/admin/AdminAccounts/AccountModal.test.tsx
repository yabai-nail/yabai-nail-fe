import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  nextState: 0,
  preset: {} as Record<number, unknown>,
  writes: [] as Array<{ slot: number; value: unknown }>,
  createAccount: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.preset ? harness.preset[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
}));
vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/blocks/admin/AdminAvatarField", () => ({
  AdminAvatarField: () => null,
  mediaIdFromPublicUrl: () => null,
  useAvatarField: () => ({ blocked: false, mode: "keep", resolve: async () => ({ uploadedMediaId: null, patch: {} }) }),
}));
vi.mock("@/service", () => ({
  API_BASE_URL: "",
  ApiClientError: class extends Error {
    readonly code?: string;
    constructor(input: { message: string; code?: string }) { super(input.message); this.code = input.code; }
  },
  adminMediaService: { deleteMedia: vi.fn() },
  adminService: { createAccount: harness.createAccount, createCustomer: vi.fn(), updateAccount: vi.fn() },
  useAdminBranchList: () => ({ data: { items: [{ id: "b1", name: "Shibuya" }, { id: "b2", name: "Ueno" }] } }),
}));

import { ApiClientError, type AdminStaffMember } from "@/service";
import { AccountModal } from "./AccountModal";

// useState order: 0 phone, 1 displayName, 2 role, 3 status, 4 password, 5 email, 6 username,
// 7 locale, 8 branchIds, 9 busy, 10 error, 11 staffId.
const S = { phone: 0, displayName: 1, role: 2, password: 4, branchIds: 8, error: 10, staffId: 11 };
const PROFILE = { id: "s1", displayName: "Lan", branchId: "b1", serviceIds: [], active: true, version: 2 } as AdminStaffMember;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
function find(node: ReactNode, match: (element: Element) => boolean): Element | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, match); if (found) return found; }
    return undefined;
  }
  if (!node || typeof node !== "object" || !("props" in node)) return undefined;
  return match(node as Element) ? node as Element : find((node as Element).props.children, match);
}
const open = () => AccountModal({ account: null, staffProfiles: [PROFILE], onClose: vi.fn(), onSaved: vi.fn() });
const submit = () => (find(open(), (element) => typeof element.props.onPress === "function" && element.props.variant === "primary")!.props.onPress as () => void)();

beforeEach(() => {
  harness.nextState = 0;
  harness.preset = { [S.phone]: "0901234567", [S.role]: "STAFF", [S.password]: "Abcdefg1" };
  harness.writes = [];
  vi.clearAllMocks();
});

describe("a STAFF login for an existing technician (C13, CLIENT-23)", () => {
  it("offers the technicians without a login, and picking one keeps its branch and name", () => {
    const select = find(open(), (element) => element.props.label === "modal.staffProfile")!;
    expect((select.props.options as Array<{ value: string }>).map(({ value }) => value)).toEqual(["", "s1"]);
    (select.props.onChange as (id: string) => void)("s1");
    expect(harness.writes).toContainEqual({ slot: S.staffId, value: "s1" });
    expect(harness.writes).toContainEqual({ slot: S.displayName, value: "Lan" });
    const branches = harness.writes.find(({ slot }) => slot === S.branchIds)!.value as (current: string[]) => string[];
    expect(branches(["b2"])).toEqual(["b2", "b1"]);
  });

  it("links the picked profile instead of provisioning a second one", async () => {
    Object.assign(harness.preset, { [S.displayName]: "Lan", [S.branchIds]: ["b1"], [S.staffId]: "s1" });
    harness.createAccount.mockResolvedValue({ id: "acc" });
    submit();
    await flush();
    expect(harness.createAccount).toHaveBeenCalledWith(expect.objectContaining({ role: "STAFF", staffId: "s1", branchIds: ["b1"] }));
  });

  it("sends no staffId for a new technician or another role", async () => {
    Object.assign(harness.preset, { [S.displayName]: "Mai", [S.branchIds]: ["b1"], [S.role]: "MANAGER", [S.staffId]: "s1" });
    harness.createAccount.mockResolvedValue({ id: "acc" });
    submit();
    await flush();
    expect(harness.createAccount.mock.calls[0][0]).not.toHaveProperty("staffId");
  });

  it("cannot save once the profile's branch is unticked", () => {
    Object.assign(harness.preset, { [S.displayName]: "Lan", [S.branchIds]: ["b2"], [S.staffId]: "s1" });
    expect(find(open(), (element) => element.props.variant === "primary" && typeof element.props.onPress === "function")!.props.isDisabled).toBe(true);
  });

  it("names a profile that already has a login", async () => {
    Object.assign(harness.preset, { [S.displayName]: "Lan", [S.branchIds]: ["b1"], [S.staffId]: "s1" });
    harness.createAccount.mockRejectedValue(new ApiClientError({ message: "x", code: "STAFF_ALREADY_HAS_ACCOUNT" }));
    submit();
    await flush();
    expect(harness.writes).toContainEqual({ slot: S.error, value: "STAFF_ALREADY_HAS_ACCOUNT" });
  });
});
