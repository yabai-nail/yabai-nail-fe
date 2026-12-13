// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/vi.json";
import type { AdminStaffShift } from "@/service";
import { StaffShiftsPanel } from "./StaffShiftsPanel";
import type { StaffMember } from "./data";
import { StaffDetailDrawer } from "./StaffDetailDrawer";

const service = vi.hoisted(() => ({
  shiftsRead: vi.fn(), leaveRead: vi.fn(), mutate: vi.fn(),
  updateStaffShift: vi.fn(), deleteStaffShift: vi.fn(), createStaffShift: vi.fn(),
  shifts: [] as AdminStaffShift[], today: "2026-12-13", canWrite: true,
}));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {},
  adminService: service,
  useAdminPermission: (permission: string) => permission === "staff.schedule.write.branch" ? service.canWrite : true,
  useAdminStaffShifts: (...args: unknown[]) => {
    service.shiftsRead(...args);
    return { data: { items: service.shifts }, isLoading: false, error: null, mutate: service.mutate };
  },
  useAdminLeaveRequests: (...args: unknown[]) => {
    service.leaveRead(...args);
    return { data: { items: [{
      id: "leave-1", staffId: "staff-1", branchId: "branch-1", from: "2026-12-21", to: "2026-12-21", status: "PENDING",
    }] }, mutate: service.mutate };
  },
}));
vi.mock("@/lib/salon-date", () => ({ todayAtSalon: () => service.today }));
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
beforeEach(() => {
  vi.clearAllMocks();
  service.today = "2026-12-13";
  service.canWrite = true;
  service.shifts = [{
    id: "shift-1", staffId: "staff-1", branchId: "branch-1", localDate: "2026-12-20",
    startLocalTime: "09:00:00", endLocalTime: "17:00:00", type: "WORK", approvalStatus: "APPROVED", version: 3,
  }];
  service.updateStaffShift.mockResolvedValue({});
  service.deleteStaffShift.mockResolvedValue({});
  service.createStaffShift.mockResolvedValue({});
});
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

function panel() {
  return <NextIntlClientProvider locale="vi" messages={messages}>
    <StaffShiftsPanel branchId="branch-1" staffId="staff-1" />
  </NextIntlClientProvider>;
}

describe("one shift dialog", () => {
  it("opens editable hours directly, keeps edits when going back from delete, and saves", async () => {
    const user = userEvent.setup();
    render(panel());
    await user.click(screen.getByRole("button", { name: "20/12 09:00–17:00" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa giờ ca làm" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.click(within(dialog).getByRole("button", { name: "Bắt đầu" }));
    await user.click(screen.getByRole("button", { name: "10:00" }));
    await user.click(within(dialog).getByRole("button", { name: "Xoá ca" }));
    expect(screen.getByRole("dialog", { name: "Xoá ca làm" })).toBe(dialog);
    expect(within(dialog).queryByRole("button", { name: "Bắt đầu" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Xác nhận xóa" })).toBeDefined();
    expect(service.deleteStaffShift).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    expect(screen.getByRole("dialog", { name: "Sửa giờ ca làm" })).toBe(dialog);
    expect(within(dialog).getByRole("button", { name: "Bắt đầu" }).textContent).toContain("10:00");
    expect(within(dialog).getByRole("button", { name: "Huỷ" })).toBeDefined();
    for (const button of within(dialog).getAllByRole("button")) {
      expect(button.classList.contains("max-md:min-h-11")).toBe(true);
    }
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(service.updateStaffShift).toHaveBeenCalledExactlyOnceWith(
      "branch-1", "shift-1", { startLocalTime: "10:00", endLocalTime: "17:00" }, 3, ["SHIFT_HAS_APPOINTMENTS"],
    );
    expect(service.deleteStaffShift).not.toHaveBeenCalled();
    expect(service.mutate).toHaveBeenCalled();
  });

  it("confirms deletion inside the same dialog before calling the API", async () => {
    const user = userEvent.setup();
    render(panel());
    await user.click(screen.getByRole("button", { name: "20/12 09:00–17:00" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa giờ ca làm" });
    await user.click(within(dialog).getByRole("button", { name: "Xoá ca" }));
    expect(screen.getAllByRole("dialog")).toEqual([dialog]);
    expect(service.deleteStaffShift).not.toHaveBeenCalled();
    for (const button of within(dialog).getAllByRole("button")) {
      expect(button.classList.contains("max-md:min-h-11")).toBe(true);
    }
    await user.click(within(dialog).getByRole("button", { name: "Xác nhận xóa" }));
    expect(service.deleteStaffShift).toHaveBeenCalledExactlyOnceWith("branch-1", "shift-1", 3, ["SHIFT_HAS_APPOINTMENTS"]);
    expect(service.updateStaffShift).not.toHaveBeenCalled();
    expect(service.mutate).toHaveBeenCalled();
  });

  it("opens the list delete action directly in confirmation mode", async () => {
    const user = userEvent.setup();
    render(panel());
    await user.click(viewOption("Danh sách"));
    await user.click(screen.getByRole("button", { name: "Xoá ca ngày 20/12/2026" }));
    const dialog = screen.getByRole("dialog", { name: "Xoá ca làm" });
    expect(within(dialog).getByRole("button", { name: "Xác nhận xóa" })).toBeDefined();
    expect(service.deleteStaffShift).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Quay lại" }));
    expect(screen.getByRole("dialog", { name: "Sửa giờ ca làm" })).toBe(dialog);
  });

  it.each(["no permission", "leave"])("keeps shift details read only for %s", async (reason) => {
    const user = userEvent.setup();
    service.canWrite = reason !== "no permission";
    if (reason === "leave") service.shifts = [{ ...service.shifts[0], type: "LEAVE" }];
    render(panel());
    await user.click(screen.getByRole("button", { name: reason === "leave" ? "20/12 Nghỉ" : "20/12 09:00–17:00" }));
    const dialog = screen.getByRole("dialog", { name: "Ca ngày 20/12/2026" });
    expect(within(dialog).queryByRole("button", { name: "Bắt đầu" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Xoá ca" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Lưu" })).toBeNull();
    expect(service.updateStaffShift).not.toHaveBeenCalled();
    expect(service.deleteStaffShift).not.toHaveBeenCalled();
  });

  it.each(["past", "taken"])("prefills a valid empty day but blocks saving if it becomes %s", async (reason) => {
    const user = userEvent.setup();
    const view = render(panel());
    await user.click(screen.getByRole("button", { name: "Thêm ca ngày 15/12" }));
    const dialog = screen.getByRole("dialog", { name: "Thêm ca làm" });
    const save = within(dialog).getByRole("button", { name: "Thêm 1 ca" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    if (reason === "past") service.today = "2026-12-16";
    else service.shifts = [...service.shifts, { ...service.shifts[0], id: "another-shift", localDate: "2026-12-15" }];
    view.rerender(panel());
    expect(save.disabled).toBe(true);
    await user.click(save);
    expect(service.createStaffShift).not.toHaveBeenCalled();
  });
});
