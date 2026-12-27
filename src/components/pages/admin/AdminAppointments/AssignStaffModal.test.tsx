import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialAppointments } from "./data";

const hooks = vi.hoisted(() => ({ candidates: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => Object.assign((key: string) => key, { rich: (key: string) => key }) }));
vi.mock("@heroicons/react/24/outline", () => ({ UserGroupIcon: () => null }));
vi.mock("@heroui/react", () => {
  const part = (tag: string) => function MockPart({ children }: { children?: ReactNode }) { return createElement(tag, null, children); };
  const Modal = Object.assign(part("dialog"), { Backdrop: part("div"), Container: part("div"), Dialog: part("div"), Header: part("header"), Heading: part("h1"), Body: part("main"), Footer: part("footer") });
  return { Button: ({ children, isDisabled }: { children?: ReactNode; isDisabled?: boolean }) => createElement("button", { disabled: isDisabled }, children), Modal };
});
vi.mock("@/service", () => ({ useAdminAppointmentAllocationCandidates: hooks.candidates }));
import { AssignStaffModal } from "./AssignStaffModal";

const appointment = initialAppointments[0];
const render = () => renderToStaticMarkup(createElement(AssignStaffModal, { branchId: "branch", appointment, onClose: vi.fn(), onConfirm: vi.fn() }));
const confirmDisabled = (html: string) => html.includes("disabled=\"\">assign.submit<");
const listing = (...ids: string[]) => hooks.candidates.mockReturnValue({ data: { items: ids.map((id) => ({ id, displayName: id })) }, isLoading: false, error: undefined });

beforeEach(() => {
  hooks.candidates.mockReset();
});

describe("reassign list (CLIENT-30)", () => {
  it("cannot confirm the current technician when the API no longer lists them", () => {
    listing("free-technician");
    const html = render();
    expect(html).toContain("free-technician");
    expect(confirmDisabled(html)).toBe(true);
  });

  it("says no one is free and cannot confirm when the list is empty", () => {
    listing();
    const html = render();
    expect(html).toContain("assign.empty");
    expect(confirmDisabled(html)).toBe(true);
  });

  it("blocks confirmation on load error even with a cached technician", () => {
    hooks.candidates.mockReturnValue({ data: { items: [{ id: appointment.staff.id }] }, error: new Error("Offline") });
    const html = render();
    expect(confirmDisabled(html)).toBe(true);
    expect(html).toContain("loadingFailed");
  });

  it("blocks confirmation while refreshing cached candidates", () => {
    hooks.candidates.mockReturnValue({ data: { items: [{ id: appointment.staff.id }] }, isValidating: true });
    expect(confirmDisabled(render())).toBe(true);
  });

  it("confirms a listed technician", () => {
    listing(appointment.staff.id, "free-technician");
    expect(confirmDisabled(render())).toBe(false);
  });
});
