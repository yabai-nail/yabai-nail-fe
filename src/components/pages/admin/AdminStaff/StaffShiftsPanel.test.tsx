// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/vi.json";
import type { StaffMember } from "./data";
import { StaffDetailDrawer } from "./StaffDetailDrawer";

const service = vi.hoisted(() => ({ shiftsRead: vi.fn(), leaveRead: vi.fn(), mutate: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {},
  adminService: {},
  useAdminPermission: () => true,
  useAdminStaffShifts: (...args: unknown[]) => {
    service.shiftsRead(...args);
    return { data: { items: [{
      id: "shift-1", staffId: "staff-1", branchId: "branch-1", localDate: "2026-12-20",
      startLocalTime: "09:00:00", endLocalTime: "17:00:00", type: "WORK", approvalStatus: "APPROVED", version: 3,
    }] }, isLoading: false, error: null, mutate: service.mutate };
  },
  useAdminLeaveRequests: (...args: unknown[]) => {
    service.leaveRead(...args);
    return { data: { items: [{
      id: "leave-1", staffId: "staff-1", branchId: "branch-1", from: "2026-12-21", to: "2026-12-21", status: "PENDING",
    }] }, mutate: service.mutate };
  },
}));
vi.mock("@/lib/salon-date", () => ({ todayAtSalon: () => "2026-12-13" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/blocks/admin/AdminAvatarField", () => ({ AdminAvatarZoom: () => null }));
vi.mock("./StaffDetailPanel", () => ({ StaffDetailPanel: () => null }));
vi.mock("./StaffCompensationForm", () => ({ StaffCompensationForm: () => null }));
vi.mock("./StaffSkillsPanel", () => ({ StaffSkillsPanel: () => null }));
vi.mock("./StaffPerformancePanel", () => ({ StaffPerformancePanel: () => null }));
vi.mock("./RecentOrdersTable", () => ({ RecentOrdersTable: () => null }));

const member: StaffMember = {
  id: "staff-1", name: "Yuki", initials: "YU", phone: "0900000002", avatarUrl: null,
  status: "working", revenue: 35500, refundTotal: 5000, commissionAmount: 3050,
  commissionRate: 10, orders: 6, version: 1, branchId: "branch-1", branchName: "HIRO",
};

beforeAll(() => {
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
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);
afterAll(() => vi.unstubAllGlobals());

function viewToggle() {
  const name = "Chế độ xem ca";
  return screen.queryByRole("group", { name })
    ?? screen.queryByRole("radiogroup", { name })
    ?? screen.getByRole("tablist", { name });
}

function viewOption(name: string) {
  const toggle = within(viewToggle());
  return toggle.queryByRole("button", { name })
    ?? toggle.queryByRole("radio", { name })
    ?? toggle.getByRole("tab", { name });
}

describe("Ca làm drawer tab (revision 2)", () => {
  it("defaults to the month calendar and toggles to the existing list without losing pending requests", async () => {
    const user = userEvent.setup();
    render(<NextIntlClientProvider locale="vi" messages={messages}>
      <StaffDetailDrawer
        member={member} members={[member]} branchId={member.branchId} period="2026-12"
        onSelect={vi.fn()} onClose={vi.fn()} onSkillsSaved={vi.fn()}
      />
    </NextIntlClientProvider>);

    await user.click(screen.getByRole("tab", { name: "Ca làm" }));
    expect(screen.getByRole("grid", { name: /^Lịch ca tháng .*12.*2026$/ })).toBeDefined();
    expect(screen.getByRole("button", { name: "20/12 09:00–17:00" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Sửa ca ngày 20/12/2026" })).toBeNull();
    expect(screen.getByRole("button", { name: "Duyệt" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Từ chối" })).toBeDefined();

    await user.click(viewOption("Danh sách"));
    expect(screen.queryByRole("grid", { name: /^Lịch ca tháng / })).toBeNull();
    const edit = screen.getByRole("button", { name: "Sửa ca ngày 20/12/2026" });
    const row = edit.closest("li");
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain("09:00 → 17:00");
    expect(within(row!).getByRole("button", { name: "Xoá ca ngày 20/12/2026" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Duyệt" })).toBeDefined();

    await user.click(viewOption("Lịch"));
    expect(screen.getByRole("grid", { name: /^Lịch ca tháng .*12.*2026$/ })).toBeDefined();
    expect(service.shiftsRead.mock.calls.length).toBeGreaterThan(0);
    for (const args of service.shiftsRead.mock.calls) {
      expect(args).toEqual(["branch-1", { staffId: member.id }]);
    }
    expect(service.leaveRead).toHaveBeenCalledWith("branch-1");
  });
});
