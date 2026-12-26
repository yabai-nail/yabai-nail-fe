// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { notifyError, notifySuccess } from "@/lib/app-toast";
import { MessageActionsMenu } from "./MessageActionsMenu";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/app-toast", () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("reports denied clipboard access and keeps the trigger visible on touch devices", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const user = userEvent.setup();
  const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
  render(<MessageActionsMenu
    message={{ id: "m1", kind: "text", sender: "customer", content: "Hello", time: "09:59", sentAt: "2026-09-26T09:59:00Z" }}
    onAction={vi.fn()}
  />);
  const trigger = screen.getByRole("button", { name: "menu" });
  expect(trigger.className).toContain("any-pointer-coarse:opacity-100");
  await user.click(trigger);
  await user.click(await screen.findByText("copy"));
  expect(write).toHaveBeenCalledWith("Hello");
  expect(notifyError).toHaveBeenCalledWith("copy", "failed");
  expect(notifySuccess).not.toHaveBeenCalled();
});
