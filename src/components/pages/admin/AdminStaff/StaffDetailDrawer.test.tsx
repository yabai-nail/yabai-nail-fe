// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import messages from "../../../../../messages/vi.json";
import type { StaffMember } from "./data";
import { StaffDetailDrawer } from "./StaffDetailDrawer";
import { AdminStaffComponent } from "./component";

const service = vi.hoisted(() => ({ mutate: vi.fn(), memberRead: vi.fn(), members: [] as { id: string; name: string }[], loading: false }));
vi.mock("@/service", () => ({
  adminService: { updateStaff: vi.fn() },
  useAdminBranch: () => ({ branchId: "branch-1", branchIds: ["branch-1"] }),
  useAdminBranchList: () => ({ data: { items: [{ id: "branch-1", name: "HIRO" }] } }),
  useAdminPermission: () => true,
  useAuth: () => ({ user: { role: "OWNER" } }),
  useAdminStaff: () => ({ data: service.loading ? undefined : { items: service.members.map((item) => ({
    id: item.id, displayName: item.name, phone: "0900000002", active: true,
    branchId: "branch-1", version: 1,
  })) }, isLoading: service.loading, mutate: service.mutate }),
  useAdminStaffMember: (id: string | null) => {
    service.memberRead(id);
    return { mutate: service.mutate };
  },
  useAdminStaffPerformance: () => ({}),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("./StaffCreateModal", () => ({ StaffCreateModal: () => null }));
vi.mock("./StaffEditModal", () => ({ StaffEditModal: ({ onClose }: { onClose: () => void }) => <button onClick={onClose}>Close edit</button> }));
vi.mock("./StaffDeleteModal", () => ({ StaffDeleteModal: ({ onDeleted, onClose }: { onDeleted: () => void; onClose: () => void }) => (
  <button onClick={() => { onDeleted(); onClose(); }}>Confirm deletion</button>
) }));

vi.mock("./StaffCompensationForm", () => ({ StaffCompensationForm: ({ staffId }: { staffId: string }) => <p>Compensation {staffId}</p> }));
vi.mock("./StaffSkillsPanel", () => ({ StaffSkillsPanel: ({ staffId }: { staffId: string }) => <p>Skills {staffId}</p> }));
vi.mock("./StaffShiftsPanel", () => ({ StaffShiftsPanel: ({ staffId }: { staffId: string }) => <p>Shifts {staffId}</p> }));
vi.mock("./StaffPerformancePanel", () => ({ StaffPerformancePanel: ({ staffId }: { staffId: string }) => <p>Performance {staffId}</p> }));
vi.mock("./RecentOrdersTable", () => ({ RecentOrdersTable: ({ staffId }: { staffId: string }) => <p>Orders {staffId}</p> }));
vi.mock("@/components/blocks/admin/AdminAvatarField", () => ({ AdminAvatarZoom: () => null }));

const member: StaffMember = {
  id: "staff-2", name: "Yuki", initials: "YU", phone: "0900000002", avatarUrl: null,
  status: "working", revenue: 35500, refundTotal: 5000, commissionAmount: 3050,
  commissionRate: 10, orders: 6, version: 1, branchId: "branch-1", branchName: "HIRO",
};
const members = [
  { id: "staff-3", name: "Zoe" },
  { id: member.id, name: member.name },
  { id: "staff-1", name: "Aki" },
];

beforeAll(() => {
  // jsdom has no layout observers or media queries; keep HeroUI's real dialog and tabs.
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    dispatchEvent: () => false,
  }));
});
beforeEach(() => {
  vi.clearAllMocks();
  service.members = [...members];
  service.loading = false;
});
afterAll(() => vi.unstubAllGlobals());

function mount(overrides: Partial<Parameters<typeof StaffDetailDrawer>[0]> = {}) {
  const props = {
    member, members, branchId: member.branchId, period: "2026-12",
    onSelect: vi.fn(), onClose: vi.fn(), onEdit: vi.fn(), onSkillsSaved: vi.fn(), ...overrides,
  };
  const view = render(<NextIntlClientProvider locale="vi" messages={messages}>
    <StaffDetailDrawer {...props} />
  </NextIntlClientProvider>);
  return { ...view, props };
}

afterEach(cleanup);

describe("StaffDetailDrawer", () => {
  it("opens a dialog labelled by the member and starts on overview", () => {
    mount();
    const dialog = screen.getByRole("dialog", { name: member.name });
    expect(within(dialog).getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
    expect(within(dialog).getByRole("tabpanel").textContent).toContain(member.phone);
  });

  it("renders the tabs in the specified order", () => {
    mount();
    const tablist = screen.getByRole("tablist", { name: "Thông tin nhân viên" });
    expect(within(tablist).getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Tổng quan", "Lương & hoa hồng", "Dịch vụ", "Ca làm", "Hiệu suất", "Đơn gần đây",
    ]);
  });

  it.each([
    ["Lương & hoa hồng", "Compensation"], ["Dịch vụ", "Skills"], ["Ca làm", "Shifts"],
    ["Hiệu suất", "Performance"], ["Đơn gần đây", "Orders"],
  ])("shows the matching panel when selecting %s", async (label, panel) => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("tab", { name: label }));
    expect(screen.getByRole("tabpanel").textContent).toContain(`${panel} ${member.id}`);
    expect(screen.getByRole("tab", { name: label }).getAttribute("aria-selected")).toBe("true");
  });

  it("selects neighbours in the supplied page order and keeps the tab when the member changes", async () => {
    const user = userEvent.setup();
    const { props, rerender } = mount();
    await user.click(screen.getByRole("tab", { name: "Dịch vụ" }));
    await user.click(screen.getByRole("button", { name: "Nhân viên trước" }));
    expect(props.onSelect).toHaveBeenLastCalledWith("staff-3");
    rerender(<NextIntlClientProvider locale="vi" messages={messages}>
      <StaffDetailDrawer {...props} member={{ ...member, ...members[0] }} />
    </NextIntlClientProvider>);
    expect(screen.getByRole("tab", { name: "Dịch vụ" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toContain("Skills staff-3");
    await user.click(screen.getByRole("button", { name: "Nhân viên sau" }));
    expect(props.onSelect).toHaveBeenLastCalledWith(member.id);
  });

  it.each([[0, "Nhân viên trước"], [2, "Nhân viên sau"]] as const)("disables navigation at page end %s", async (index, label) => {
    const user = userEvent.setup();
    const { props } = mount({ member: { ...member, ...members[index] } });
    const button = screen.getByRole("button", { name: label }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it("closes with the named close button", async () => {
    const user = userEvent.setup();
    const { props } = mount();
    await user.click(screen.getByRole("button", { name: "Đóng" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const { props } = mount();
    await user.keyboard("{Escape}");
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("opens the existing edit action", async () => {
    const user = userEvent.setup();
    const { props } = mount();
    await user.click(screen.getByRole("button", { name: messages.admin.staff.editAction }));
    expect(props.onEdit).toHaveBeenCalledTimes(1);
  });

  it("hides shifts and performance without a branch", () => {
    mount({ branchId: undefined });
    expect(screen.queryByRole("tab", { name: "Ca làm" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Hiệu suất" })).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
  });
});

function pageElement(initialSelectedId = "") {
  return <NextIntlClientProvider locale="vi" messages={messages}>
    <AdminStaffComponent initialSelectedId={initialSelectedId} />
  </NextIntlClientProvider>;
}

function mountPage(initialSelectedId = "") {
  return render(pageElement(initialSelectedId));
}

describe("AdminStaff drawer selection", () => {
  it("loads the roster without opening a drawer or rendering inline details", () => {
    mountPage();
    expect(screen.getByRole("table", { name: messages.admin.staff.table.caption })).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(messages.admin.staff.noSelectionTitle)).toBeNull();
    expect(screen.queryByText(messages.admin.staff.noSelectionDescription)).toBeNull();
    expect(screen.queryByText(/^Orders staff-/)).toBeNull();
    expect(service.memberRead).toHaveBeenLastCalledWith(null);
  });

  it("opens the clicked row and marks it selected", async () => {
    const user = userEvent.setup();
    mountPage();
    const row = screen.getByRole("row", { name: /Yuki/ });
    await user.click(row);
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
    expect(row.classList.contains("bg-admin-soft")).toBe(true);
  });

  it.each(["pointer", "keyboard"])("opens overview from the row edit action with %s without opening the edit modal", async (input) => {
    const user = userEvent.setup();
    mountPage();
    const row = screen.getByRole("row", { name: /Yuki/ });
    const edit = within(row).getByRole("button", { name: messages.admin.staff.editAction });
    if (input === "keyboard") {
      edit.focus();
      await user.keyboard("{Enter}");
    } else {
      await user.click(edit);
    }
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
    expect(screen.getByRole("tab", { name: messages.admin.staff.drawer.tabs.overview }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Close edit")).toBeNull();

    await user.click(screen.getByRole("tab", { name: messages.admin.staff.drawer.tabs.skills }));
    await user.click(screen.getByRole("button", { name: messages.admin.staff.drawer.close }));
    await user.click(edit);
    expect(screen.getByRole("tab", { name: messages.admin.staff.drawer.tabs.overview }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Close edit")).toBeNull();
  });

  it("opens the existing edit modal from the drawer header", async () => {
    const user = userEvent.setup();
    mountPage();
    await user.click(screen.getByRole("row", { name: /Yuki/ }));
    const dialog = screen.getByRole("dialog", { name: member.name });
    await user.click(within(dialog).getByRole("button", { name: messages.admin.staff.editAction }));
    expect(screen.getByText("Close edit")).toBeDefined();
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
  });

  it("opens the member selected by a deep link", () => {
    mountPage(member.id);
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
    expect(service.memberRead).toHaveBeenLastCalledWith(member.id);
  });

  it("closes on Escape and restores focus to the clicked row", async () => {
    const user = userEvent.setup();
    mountPage();
    const row = screen.getByRole("row", { name: /Yuki/ });
    await user.click(row);
    const dialog = screen.getByRole("dialog", { name: member.name });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement === row || row.contains(document.activeElement)).toBe(true));
  });

  it("starts on overview when reopened from the table", async () => {
    const user = userEvent.setup();
    mountPage();
    await user.click(screen.getByRole("button", { name: /^Yuki/ }));
    await user.click(screen.getByRole("tab", { name: "Dịch vụ" }));
    await user.click(screen.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: /^Yuki/ }));
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
  });

  it("closes the drawer when deletion of the open member succeeds", async () => {
    const user = userEvent.setup();
    mountPage();
    const deleteButton = screen.getByRole("button", { name: messages.admin.staff.delete.ariaLabel.replace("{name}", member.name) });
    await user.click(screen.getByRole("row", { name: /Yuki/ }));
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
    // Exercise the page's existing row-delete callback while a member is selected.
    fireEvent.click(deleteButton);
    fireEvent.click(screen.getByRole("button", { name: "Confirm deletion", hidden: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(service.mutate).toHaveBeenCalled();
    expect(service.memberRead).toHaveBeenLastCalledWith(null);
  });
});

function useLongRoster() {
  service.members = Array.from({ length: 12 }, (_, index) => ({
    id: `staff-${index + 1}`,
    name: `Member ${String(index + 1).padStart(2, "0")}`,
  }));
}

function selectedTableRow(name: string) {
  // The modal makes the table inert to assistive technology while it remains visible behind it.
  return screen.getByRole("row", { name: new RegExp(name), hidden: true });
}

describe("staff drawer selection across roster updates", () => {
  it("moves a page-two deep link into view and enables navigation", () => {
    useLongRoster();
    mountPage("staff-11");
    expect(screen.getByRole("dialog", { name: "Member 11" })).toBeDefined();
    expect(selectedTableRow("Member 11").classList.contains("bg-admin-soft")).toBe(true);
    expect((screen.getByRole("button", { name: messages.admin.staff.drawer.previous }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: messages.admin.staff.drawer.next }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("navigates across a page boundary in both directions while keeping the tab", async () => {
    const user = userEvent.setup();
    useLongRoster();
    mountPage("staff-10");
    await user.click(screen.getByRole("tab", { name: messages.admin.staff.drawer.tabs.skills }));
    await user.click(screen.getByRole("button", { name: messages.admin.staff.drawer.next }));
    expect(screen.getByRole("dialog", { name: "Member 11" })).toBeDefined();
    expect(selectedTableRow("Member 11").classList.contains("bg-admin-soft")).toBe(true);
    expect(screen.getByRole("tabpanel").textContent).toContain("Skills staff-11");
    await user.click(screen.getByRole("button", { name: messages.admin.staff.drawer.previous }));
    expect(screen.getByRole("dialog", { name: "Member 10" })).toBeDefined();
    expect(selectedTableRow("Member 10").classList.contains("bg-admin-soft")).toBe(true);
    expect(screen.getByRole("tabpanel").textContent).toContain("Skills staff-10");
  });

  it("follows the selected member onto another page after a name edit re-sorts the roster", async () => {
    const user = userEvent.setup();
    useLongRoster();
    const view = mountPage();
    await user.click(screen.getByRole("button", { name: messages.admin.staff.table.staff }));
    await user.click(screen.getByRole("button", { name: /^Member 01/ }));
    service.members = service.members.map((entry) => entry.id === "staff-1" ? { ...entry, name: "Zed" } : entry);
    view.rerender(pageElement());
    expect(screen.getByRole("dialog", { name: "Zed" })).toBeDefined();
    expect(selectedTableRow("Zed").classList.contains("bg-admin-soft")).toBe(true);
    expect((screen.getByRole("button", { name: messages.admin.staff.drawer.previous }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: messages.admin.staff.drawer.next }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("forgets a selection removed by the current search so clearing the search cannot reopen it", async () => {
    const user = userEvent.setup();
    const view = mountPage();
    const search = screen.getByRole("searchbox", { name: messages.admin.staff.searchLabel });
    await user.type(search, "Yuki");
    await user.click(screen.getByRole("button", { name: /^Yuki/ }));
    service.members = service.members.map((entry) => entry.id === member.id ? { ...entry, name: "Renamed" } : entry);
    view.rerender(pageElement());
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.clear(search);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(service.memberRead).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("row", { name: /Renamed/ }).classList.contains("bg-admin-soft")).toBe(false);
  });

  it("keeps an initial deep link until the roster has loaded", () => {
    service.loading = true;
    const view = mountPage(member.id);
    expect(screen.queryByRole("dialog")).toBeNull();
    service.loading = false;
    view.rerender(pageElement(member.id));
    expect(screen.getByRole("dialog", { name: member.name })).toBeDefined();
  });
});
