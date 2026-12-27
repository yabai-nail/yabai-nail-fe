import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSalesReport } from "@/service";

const harness = vi.hoisted(() => ({ draftKey: { current: null }, states: [] as unknown[], initials: [] as unknown[], next: 0, preview: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock("react", async (load) => ({ ...await load<typeof import("react")>(), useRef: () => harness.draftKey, useState: (initial: unknown) => { harness.initials.push(initial); return [harness.states[harness.next++], vi.fn()]; } }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@heroui/react", () => ({ Button: "button", Modal: Object.assign("dialog", { Backdrop: "backdrop", Container: "container", Dialog: "dialog", Header: "header", Heading: "h1", Body: "main", Footer: "footer" }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({ ApiClientError: class extends Error {}, adminService: { createSalesReport: harness.create, updateSalesReport: harness.update }, useAdminSalesReportPreview: harness.preview }));
import { ReportModal } from "./ReportModal";

type Element = ReactElement<{ children?: ReactNode; onPress?: () => void; isDisabled?: boolean; role?: string }>;
function find(node: ReactNode, predicate: (node: Element) => boolean): Element | undefined {
  if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
  if (node && typeof node === "object" && "props" in node) {
    const element = node as Element;
    return predicate(element) ? element : find(element.props.children, predicate);
  }
}
function render(edit: boolean, course: string, addon: string, status: AdminSalesReport["status"] = "PENDING") {
  harness.next = 0;
  harness.states = ["staff", "2026-09-26", "10:00", "HOT_PEPPER", course, addon, "CASH", "", false, null];
  return ReportModal({ report: edit ? { id: "report", staffId: "staff", version: 3, status } as AdminSalesReport : null, staffOptions: [{ id: "staff", name: "Staff" }], onClose: vi.fn(), onSaved: vi.fn() });
}
const text = (tree: ReactNode, value: string) => find(tree, (node) => node.props.children === value);
beforeEach(() => { vi.clearAllMocks(); harness.draftKey.current = null; harness.preview.mockReturnValue({ data: { grossAmount: 10000, platformFee: 500, staffAmount: 5000, salonAmount: 4500, staffRatePercent: 55 } }); harness.create.mockResolvedValue({}); harness.update.mockResolvedValue({}); });

it("reuses the report key only for retries of the same draft", async () => {
  harness.create.mockRejectedValueOnce(new Error("timeout")).mockRejectedValueOnce(new Error("timeout"));
  for (const course of ["8,000", "8000", "9000", "9000"]) {
    text(render(false, course, ""), "submit")!.props.onPress!();
    await Promise.resolve();
  }
  const [first, retry, changed, afterSuccess] = harness.create.mock.calls.map((call) => call[1]);
  expect(first).toEqual(expect.any(String));
  expect(retry).toBe(first);
  expect(changed).not.toBe(first);
  expect(afterSuccess).not.toBe(changed);
});

describe.each([false, true])("shared report form edit=%s", (edit) => {
  it.each([["-1", "2000"], ["1.5", "2000"], ["12abc", "2000"], ["8000", "-1"], ["8000", "2.5"], ["8000", "abc"]])("blocks invalid %s/%s at preview AND submit", async (course, addon) => {
    const tree = render(edit, course, addon), button = find(tree, (node) => node.props.children === (edit ? "save" : "submit"))!;
    expect(harness.preview).toHaveBeenLastCalledWith(null);
    expect(button.props.isDisabled).toBe(true);
    expect(find(tree, (node) => node.props.role === "alert")?.props.children).toBe("amountInvalid");
    button.props.onPress!(); // Guard must hold even if a disabled control's callback is invoked.
    await Promise.resolve();
    expect(harness.create).not.toHaveBeenCalled(); expect(harness.update).not.toHaveBeenCalled();
  });
  it.each([["8,000", "2.000", 8000, 2000], ["0", "", 0, 0]])("preserves valid %s/%s", async (course, addon, expectedCourse, expectedAddon) => {
    const tree = render(edit, course as string, addon as string), button = find(tree, (node) => node.props.children === (edit ? "save" : "submit"))!;
    expect(button.props.isDisabled).toBe(false);
    expect(harness.preview).toHaveBeenLastCalledWith(expect.objectContaining({ coursePrice: expectedCourse, accessoryAmount: expectedAddon }));
    button.props.onPress!(); await Promise.resolve();
    const payload = edit ? harness.update.mock.calls[0][1] : harness.create.mock.calls[0][0];
    expect(payload).toMatchObject({ coursePrice: expectedCourse, accessoryAmount: expectedAddon });
  });
  it("offers the hand-entry platforms but never APP, which only a recorded payment files", () => {
    const tree = render(edit, "8000", "");
    for (const code of ["NAILIE_NEW", "NAILIE_RETURNING", "MINIMO", "HOT_PEPPER"]) expect(text(tree, `platform.${code}`)).toBeDefined();
    expect(text(tree, "platform.APP")).toBeUndefined();
  });
});

describe("who the report is for (CLIENT-19)", () => {
  const open = (canReportForSelf: boolean) => {
    harness.next = 0;
    harness.initials = [];
    harness.states = [canReportForSelf ? "me" : "", "2026-09-26", "10:00", "HOT_PEPPER", "8000", "", "CASH", "", false, null];
    return ReportModal({ report: null, staffOptions: [{ id: "staff", name: "Staff" }], canReportForSelf, onClose: vi.fn(), onSaved: vi.fn() });
  };
  it("offers and starts on Me for a manager with a technician profile", () => {
    const tree = open(true);
    expect(harness.initials[0]).toBe("me");
    expect(text(tree, "me")).toBeDefined();
  });
  it("has no Me for a manager without one, and waits for a technician to be picked", () => {
    const tree = open(false);
    expect(harness.initials[0]).toBe("");
    expect(text(tree, "me")).toBeUndefined();
    expect(text(tree, "pickStaff")).toBeDefined();
    expect(harness.preview).toHaveBeenLastCalledWith(null);
  });
});

describe("an old hand-entered APP report", () => {
  const openApp = (edit: boolean) => {
    harness.next = 0;
    harness.states = ["staff", "2026-09-26", "10:00", "APP", "8000", "", "CASH", "", false, null];
    return ReportModal({ report: edit ? { id: "report", staffId: "staff", version: 3, status: "PENDING", platform: "APP" } as AdminSalesReport : null, staffOptions: [{ id: "staff", name: "Staff" }], onClose: vi.fn(), onSaved: vi.fn() });
  };
  it("opens with APP shown as its platform, read-only, next to the hand-entry ones", () => {
    const chip = find(openApp(true), (node) => node.props.children === "platform.APP") as ReactElement<{ disabled?: boolean; "aria-pressed"?: boolean }> | undefined;
    expect(chip?.props.disabled).toBe(true);
    expect(chip?.props["aria-pressed"]).toBe(true);
  });
  it("never offers APP on a new report", () => {
    expect(text(openApp(false), "platform.APP")).toBeUndefined();
  });
});

describe("editing a decided report", () => {
  it.each([["APPROVED", true], ["REJECTED", true], ["PENDING", false]] as const)("says saving a %s report sends it back for approval: %s", (status, shown) => {
    expect(Boolean(text(render(true, "8000", "", status), "backToPending"))).toBe(shown);
  });
  it("says nothing on a new report", () => {
    expect(text(render(false, "8000", ""), "backToPending")).toBeUndefined();
  });
});
