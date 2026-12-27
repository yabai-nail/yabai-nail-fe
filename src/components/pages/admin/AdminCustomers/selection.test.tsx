// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ branchId: "branch-1", customers: [] as Array<Record<string, unknown>>, update: vi.fn(), reset: vi.fn() }));

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
vi.mock("next-intl", () => { const t = (key: string) => key; return { useTranslations: () => t }; });
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  adminService: { updateCustomer: api.update, resetCustomerPassword: api.reset },
  useAdminBranch: () => ({ branchId: api.branchId }),
  useAdminBranchDetail: () => ({ data: undefined }),
  useAdminPermission: () => true,
  useAdminCustomers: () => ({ data: { items: api.customers }, isLoading: false, error: undefined, mutate: vi.fn() }),
  useAdminCustomer: () => ({ data: undefined, mutate: vi.fn() }),
}));
vi.mock("./CustomerTable", () => ({
  CustomerTable: ({ customers, onSelect }: { customers: ReadonlyArray<{ id: string }>; onSelect: (id: string) => void }) => (
    <ul>{customers.map((row) => <li key={row.id}><button onClick={() => onSelect(row.id)}>{`open ${row.id}`}</button></li>)}</ul>
  ),
}));
vi.mock("./CustomerDetailPanel", () => ({
  CustomerDetailPanel: function Panel({ customer, onEdit, onResetPassword }: { customer: { name: string }; onEdit?: () => void; onResetPassword?: () => void }) {
    const [note, setNote] = useState("");
    return (
      <section>
        <p data-testid="shown">{customer.name}</p>
        <input aria-label="note" value={note} onChange={(event) => setNote(event.target.value)} />
        <button onClick={onEdit}>edit</button>
        <button onClick={onResetPassword}>reset</button>
      </section>
    );
  },
}));
vi.mock("./CustomerEditModal", () => ({
  CustomerEditModal: ({ customer, onConfirm }: { customer: { name: string }; onConfirm: (patch: object) => void }) => (
    <button onClick={() => onConfirm({ displayName: "Tên mới" })}>{`save ${customer.name}`}</button>
  ),
}));

vi.mock("@/components/blocks/admin/AdminTemporaryPasswordModal", () => ({
  AdminTemporaryPasswordModal: ({ name, issue }: { name: string; issue: (input: object) => void }) => (
    <button onClick={() => issue({ reason: "quên" })}>{`issue ${name}`}</button>
  ),
}));

import { AdminCustomersComponent } from "./component";

const customer = (id: string, version = 1) => ({ id, displayName: `Khách ${id}`, phone: "0901234567", version, segment: "RETURNING" });
const open = (id: string) => act(async () => { fireEvent.click(screen.getByText(`open ${id}`)); });

beforeEach(() => {
  vi.clearAllMocks();
  api.branchId = "branch-1";
  api.customers = [customer("A"), customer("B", 7)];
  api.update.mockResolvedValue({});
});
afterEach(cleanup);

describe("the customer on screen follows the click, never the list", () => {
  it("shows nobody until a row is clicked", () => {
    render(<AdminCustomersComponent />);
    expect(screen.queryByTestId("shown")).toBeNull();
  });

  it("saves the customer whose form is open even after the list has moved on", async () => {
    const view = render(<AdminCustomersComponent />);
    await open("B");
    fireEvent.click(screen.getByText("edit"));
    api.customers = [customer("C"), customer("A")];
    await act(async () => { view.rerender(<AdminCustomersComponent />); });
    expect(screen.getByTestId("shown").textContent).toBe("Khách B");
    await act(async () => { fireEvent.click(screen.getByText("save Khách B")); });
    expect(api.update).toHaveBeenCalledWith("branch-1", "B", { displayName: "Tên mới" }, 7);
  });

  it("issues the temporary password to the customer it was opened for", async () => {
    const view = render(<AdminCustomersComponent />);
    await open("B");
    fireEvent.click(screen.getByText("reset"));
    api.customers = [customer("C"), customer("A")];
    await act(async () => { view.rerender(<AdminCustomersComponent />); });
    fireEvent.click(screen.getByText("issue Khách B"));
    expect(api.reset).toHaveBeenCalledExactlyOnceWith("branch-1", "B", { reason: "quên" });
  });

  it("does not carry a half-written note over to the next customer", async () => {
    render(<AdminCustomersComponent />);
    await open("A");
    fireEvent.change(screen.getByLabelText("note"), { target: { value: "dị ứng acetone" } });
    await open("B");
    expect(screen.getByLabelText<HTMLInputElement>("note").value).toBe("");
  });

  it("drops the selection when the branch changes", async () => {
    const view = render(<AdminCustomersComponent />);
    await open("A");
    api.branchId = "branch-2";
    api.customers = [customer("Z")];
    await act(async () => { view.rerender(<AdminCustomersComponent />); });
    expect(screen.queryByTestId("shown")).toBeNull();
  });
});
