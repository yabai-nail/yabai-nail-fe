// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { BranchModal } from "./BranchModal";
import { AdminBranchesComponent } from "./component";
import { adaptBranch } from "./data";
import type { AdminBranch } from "@/service";

const mocks = vi.hoisted(() => ({
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
  rows: [] as AdminBranch[],
}));
vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
}));
vi.mock("@heroui/react", () => {
  const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Button: ({ children, onPress, isDisabled, "aria-label": label }: { children: ReactNode; onPress?: () => void; isDisabled?: boolean; "aria-label"?: string }) => <button disabled={isDisabled} onClick={onPress} aria-label={label}>{children}</button>,
    Modal: Object.assign(Box, { Backdrop: Box, Container: Box, Dialog: Box, Header: Box, Heading: Box, Body: Box, Footer: Box }),
    Card: Object.assign(Box, { Content: Box, Footer: Box }),
  };
});
vi.mock("@/components/blocks/admin/AdminSelectField", () => ({
  AdminSelectField: ({ label, value, onChange, options, isInvalid, describedBy }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; isInvalid?: boolean; describedBy?: string }) => <select aria-label={label} aria-invalid={isInvalid} aria-describedby={describedBy} value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>,
}));
vi.mock("@/components/blocks/admin/AdminSearchField", () => ({ AdminSearchField: () => null }));
vi.mock("@/components/blocks/admin/AdminPagination", () => ({ AdminPagination: () => null }));
vi.mock("./BranchImageField", () => ({ BranchImageField: () => null }));
vi.mock("@/components/blocks/admin/AdminAvatarField", () => ({
  mediaIdFromPublicUrl: () => null,
  useAvatarField: () => ({ blocked: false, mode: "keep", resolve: async () => ({ uploadedMediaId: null, patch: {} }) }),
}));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  API_BASE_URL: "",
  adminMediaService: { deleteMedia: vi.fn() },
  adminService: mocks,
  useAdminPermission: () => true,
  useAdminBranchList: () => ({ data: { items: mocks.rows }, mutate: vi.fn() }),
  useAdminBranchDetail: (id: string | null) => ({ data: mocks.rows.find((row) => row.id === id), isLoading: false, mutate: vi.fn() }),
}));

const branch: AdminBranch = { id: "b1", name: "Test branch", address: "Main street", active: true, version: 3 };
const opens = () => screen.getByRole("combobox", { name: "modal.opensAt" }) as HTMLSelectElement;
const closes = () => screen.getByRole("combobox", { name: "modal.closesAt" }) as HTMLSelectElement;
const save = () => screen.getByRole("button", { name: "modal.save" }) as HTMLButtonElement;
function mount(value: AdminBranch | null = null) {
  const callbacks = { onClose: vi.fn(), onSaved: vi.fn() };
  render(<BranchModal branch={value ? adaptBranch(value) : null} {...callbacks} />);
  return callbacks;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.createBranch.mockResolvedValue(branch);
  mocks.updateBranch.mockResolvedValue(branch);
  mocks.rows = [];
});
afterEach(cleanup);

describe("branch opening hours", () => {
  it("defaults create to 09:00 / 23:00 and offers every quarter hour from 00:00 to 23:45", () => {
    mount();
    expect(opens().value).toBe("09:00");
    expect(closes().value).toBe("23:00");
    for (const select of [opens(), closes()]) {
      expect(select.options).toHaveLength(96);
      expect(select.options[0].value).toBe("00:00");
      expect(select.options[95].value).toBe("23:45");
      expect([...select.options].every((option) => /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(option.value))).toBe(true);
    }
  });

  it("creates a branch with the selected hours", async () => {
    const callbacks = mount();
    fireEvent.change(screen.getByLabelText("detail.name"), { target: { value: "New branch" } });
    fireEvent.change(screen.getByLabelText("columns.address"), { target: { value: "Main street" } });
    fireEvent.change(opens(), { target: { value: "10:15" } });
    fireEvent.change(closes(), { target: { value: "18:45" } });
    fireEvent.click(screen.getByRole("button", { name: "modal.add" }));
    await waitFor(() => expect(mocks.createBranch).toHaveBeenCalledWith(expect.objectContaining({ opensAt: "10:15", closesAt: "18:45" })));
    expect(callbacks.onSaved).toHaveBeenCalledOnce();
  });

  it("loads saved hours and includes changed hours in the versioned patch", async () => {
    mount({ ...branch, opensAt: "10:00", closesAt: "18:00" });
    expect(opens().value).toBe("10:00");
    expect(closes().value).toBe("18:00");
    fireEvent.change(closes(), { target: { value: "18:15" } });
    fireEvent.click(save());
    await waitFor(() => expect(mocks.updateBranch).toHaveBeenCalledWith("b1", expect.objectContaining({ opensAt: "10:00", closesAt: "18:15" }), 3));
  });

  it("defaults old API records and can save their hours", async () => {
    mount(branch);
    expect(opens().value).toBe("09:00");
    expect(closes().value).toBe("23:00");
    fireEvent.click(save());
    await waitFor(() => expect(mocks.updateBranch).toHaveBeenCalledWith("b1", expect.objectContaining({ opensAt: "09:00", closesAt: "23:00" }), 3));
  });

  it.each([
    ["", "23:00", "modal.hoursInvalid"],
    ["9:00", "23:00", "modal.hoursInvalid"],
    ["24:00", "23:00", "modal.hoursInvalid"],
    ["09:10", "23:00", "modal.hoursInvalid"],
    ["09:00", "23:10", "modal.hoursInvalid"],
    ["09:00", "09:00", "modal.hoursOrderInvalid"],
    ["23:00", "09:00", "modal.hoursOrderInvalid"],
  ])("rejects %s to %s before submitting", (opensAt, closesAt, error) => {
    mount({ ...branch, opensAt, closesAt });
    expect(screen.getByRole("alert").textContent).toBe(error);
    expect(opens().getAttribute("aria-invalid")).toBe("true");
    expect(closes().getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
    expect(save().disabled).toBe(true);
    fireEvent.click(save());
    expect(mocks.updateBranch).not.toHaveBeenCalled();
  });

  it("clears the ordering error after correcting the closing time", async () => {
    mount({ ...branch, opensAt: "10:00", closesAt: "18:00" });
    fireEvent.change(closes(), { target: { value: "10:00" } });
    expect(screen.getByRole("alert").textContent).toBe("modal.hoursOrderInvalid");
    expect(save().disabled).toBe(true);
    fireEvent.change(closes(), { target: { value: "10:15" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(save());
    await waitFor(() => expect(mocks.updateBranch).toHaveBeenCalledWith("b1", expect.objectContaining({ opensAt: "10:00", closesAt: "10:15" }), 3));
  });

  it.each([
    [{ ...branch, opensAt: "10:00", closesAt: "18:00" }, "10:00 – 18:00"],
    [branch, "09:00 – 23:00"],
  ])("shows hours in the list and detail, including old API records", (record, hours) => {
    mocks.rows = [record];
    render(<AdminBranchesComponent />);
    expect(screen.getByRole("columnheader", { name: "openingHours" })).toBeDefined();
    expect(within(screen.getByRole("table")).getByText(hours)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "detailAction" }));
    expect(screen.getAllByText(hours)).toHaveLength(2);
  });
});