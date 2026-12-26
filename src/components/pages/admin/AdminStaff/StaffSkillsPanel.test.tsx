import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  nextState: 0,
  preset: {} as Record<number, unknown>,
  writes: [] as Array<{ slot: number; value: unknown }>,
  setStaffSkills: vi.fn(),
  mutateSkills: vi.fn(),
  skillsVersion: 4,
  skillsError: false,
  skillsLoading: false,
  canWrite: true,
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.preset ? harness.preset[slot] : typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key}(${Object.entries(values).map(([name, value]) => `${name}=${String(value)}`).join(",")})` : key),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly code?: string;
    readonly status?: number;
    readonly affectedAppointmentIds?: ReadonlyArray<string>;
    constructor(input: { message: string; code?: string; status?: number; affectedAppointmentIds?: ReadonlyArray<string> }) {
      super(input.message);
      this.code = input.code;
      this.status = input.status;
      this.affectedAppointmentIds = input.affectedAppointmentIds;
    }
  },
  adminService: { setStaffSkills: harness.setStaffSkills },
  useAdminPermission: () => harness.canWrite,
  useAdminServices: () => ({ data: { items: [{ id: "gel", name: "Gel", active: true, durationMinutes: 90 }, { id: "old", name: "Old", active: false }] } }),
  useStaffSkills: () => ({ error: harness.skillsError, isLoading: harness.skillsLoading, data: { staffId: "s1", skills: [{ skillId: "gel" }, { skillId: "old" }], version: harness.skillsVersion }, mutate: harness.mutateSkills }),
}));

import { ApiClientError } from "@/service";
import { StaffSkillsPanel } from "./StaffSkillsPanel";

// useState order: 0 selected, 1 busy, 2 error, 3 bookings that still need a removed skill.
const ERROR_SLOT = 2;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function findButton(node: ReactNode, label: string): (() => void) | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = findButton(child, label); if (found) return found; }
    return undefined;
  }
  if (!node || typeof node !== "object" || !("props" in node)) return undefined;
  const props = (node as ReactElement<{ onPress?: () => void; children?: ReactNode }>).props;
  const children = Array.isArray(props.children) ? props.children : [props.children];
  if (props.onPress && children.includes(label)) return props.onPress;
  return findButton(props.children, label);
}
/** Where the links the refused bookings got point (Q11). */
function bookingLinks(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(bookingLinks);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as ReactElement<{ href?: string; children?: ReactNode }>;
  if (typeof element.type === "function" && element.type.name === "RefusedBookingLinks") {
    return bookingLinks((element.type as (props: unknown) => ReactNode)(element.props));
  }
  if (element.type === "a" && element.props.href) return [element.props.href];
  return bookingLinks(element.props.children);
}
const save = (props: { staffVersion?: number; onSaved?: () => void }) => {
  findButton(StaffSkillsPanel({ staffId: "s1", ...props }), "skills.submit")!();
};

beforeEach(() => {
  harness.nextState = 0;
  harness.preset = { 0: new Set(["gel"]) };
  harness.writes = [];
  harness.skillsVersion = 4;
  harness.skillsError = false;
  harness.skillsLoading = false;
  harness.canWrite = true;
  vi.clearAllMocks();
});

describe("saving skills (C3, CLIENT-21, CLIENT-25)", () => {
  it.each(["loading", "failed"])("blocks a pending edit while the skills read is %s", (state) => {
    harness.skillsError = state === "failed";
    harness.skillsLoading = state === "loading";
    const tree = StaffSkillsPanel({ staffId: "s1" });
    expect(JSON.stringify(tree)).toContain(harness.skillsError ? "error" : "compensation.loading");
    expect(findButton(tree, "skills.clearAll")).toBeUndefined();
    expect(findButton(tree, "skills.selectAll")).toBeUndefined();
    findButton(tree, "skills.submit")!();
    expect(harness.setStaffSkills).not.toHaveBeenCalled();
  });

  it("uses the translated service duration", () => {
    expect(JSON.stringify(StaffSkillsPanel({ staffId: "s1" }))).toContain("durationValue(minutes=90)");
  });

  it.each([
    ["unchanged", null, false, true],
    ["edited", new Set(["gel"]), false, true],
    ["saving", new Set(["gel"]), true, true],
    ["read only", null, false, false],
  ] as const)("keeps the save control after the entire service list when %s (R1)", (_state, selected, busy, canWrite) => {
    harness.preset = { 0: selected, 1: busy };
    harness.canWrite = canWrite;
    const tree = StaffSkillsPanel({ staffId: "s1" });
    const children = tree.props.children as ReactElement<{ children?: ReactNode; className?: string }>[];
    const listIndex = children.findIndex((child) => child?.type === "ul");
    expect(listIndex).toBeGreaterThanOrEqual(0);
    const list = children[listIndex];
    expect((list.props.children as ReactElement[]).map((row) => row.key)).toEqual(["gel", "old"]);
    const label = busy ? "compensation.saving" : "skills.submit";
    expect(findButton(list, label)).toBeUndefined();
    const saveBar = children.slice(listIndex + 1).find((child) => findButton(child, label) !== undefined);
    expect(saveBar).toBeDefined();
    expect(saveBar?.props.className?.split(/\s+/)).not.toContain("sticky");
  });

  it("sends active grants only, under the newest staff version, and reloads the staff reads after", async () => {
    harness.setStaffSkills.mockResolvedValue({ staffId: "s1", skills: [], version: 7 });
    const onSaved = vi.fn();
    save({ staffVersion: 6, onSaved });
    await flush();
    expect(harness.setStaffSkills).toHaveBeenCalledWith("s1", { skills: [{ skillId: "gel" }] }, 6, ["SKILL_IN_USE"]);
    expect(harness.mutateSkills).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it("uses the skill read's version when it is the newer one, e.g. right after its own save", async () => {
    harness.skillsVersion = 7;
    harness.setStaffSkills.mockResolvedValue({ staffId: "s1", skills: [], version: 8 });
    save({ staffVersion: 6 });
    await flush();
    expect(harness.setStaffSkills.mock.calls[0][2]).toBe(7);
  });

  it("says how many bookings still need a removed skill", async () => {
    harness.setStaffSkills.mockRejectedValue(new ApiClientError({ message: "x", code: "SKILL_IN_USE", status: 409, affectedAppointmentIds: ["a1", "a2"] }));
    save({ staffVersion: 4 });
    await flush();
    expect(harness.writes).toContainEqual({ slot: ERROR_SLOT, value: "skills.inUse(count=2)" });
  });

  it("links each booking that still needs a removed skill, so the manager can open it (Q11)", async () => {
    harness.setStaffSkills.mockRejectedValue(new ApiClientError({ message: "x", code: "SKILL_IN_USE", status: 409, affectedAppointmentIds: ["a1", "a2"] }));
    save({ staffVersion: 4 });
    await flush();
    harness.preset = Object.fromEntries(harness.writes.map(({ slot, value }) => [slot, value]));
    harness.nextState = 0;
    expect(bookingLinks(StaffSkillsPanel({ staffId: "s1", staffVersion: 4 }))).toEqual(["/admin/appointments?id=a1", "/admin/appointments?id=a2"]);
  });

  it("reloads both reads when the staff member changed elsewhere (412)", async () => {
    harness.setStaffSkills.mockRejectedValue(new ApiClientError({ message: "x", code: "VERSION_CONFLICT", status: 412 }));
    const onSaved = vi.fn();
    save({ staffVersion: 4, onSaved });
    await flush();
    expect(harness.mutateSkills).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });
});
