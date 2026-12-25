// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ required: false, change: vi.fn(), logout: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/components/pages/admin/AdminLogin", () => ({ AdminLogin: () => null }));
vi.mock("@/service", () => ({
  authService: { changeAdminPassword: auth.change },
  useAuth: () => ({ status: "authenticated", permissions: [], user: { id: "u1", passwordChangeRequired: auth.required }, logout: auth.logout }),
}));

import { AdminAuthGate } from "./component";

beforeEach(() => { vi.clearAllMocks(); auth.change.mockResolvedValue(undefined); auth.logout.mockRejectedValue(new Error("session already revoked")); });
afterEach(cleanup);

describe("a console sign-in with a temporary password", () => {
  it("opens the console normally when no change is due", () => {
    auth.required = false;
    render(<AdminAuthGate>console</AdminAuthGate>);
    expect(screen.getByText("console")).toBeTruthy();
  });

  it("shows only the password form, then signs out so the new password is used", async () => {
    auth.required = true;
    render(<AdminAuthGate>console</AdminAuthGate>);
    expect(screen.queryByText("console")).toBeNull();
    fireEvent.change(screen.getByLabelText("currentPassword"), { target: { value: "abcd-efgh-2345" } });
    fireEvent.change(screen.getByLabelText("newPassword"), { target: { value: "After-123" } });
    fireEvent.change(screen.getByLabelText("confirmation"), { target: { value: "After-123" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "save" })); });
    expect(auth.change).toHaveBeenCalledWith({ currentPassword: "abcd-efgh-2345", newPassword: "After-123" });
    expect(auth.logout).toHaveBeenCalled();
  });
});
