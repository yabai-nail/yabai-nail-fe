// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import en from "../../../../../messages/en.json";
import ja from "../../../../../messages/ja.json";
import viMessages from "../../../../../messages/vi.json";

vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));

import { AdminTemporaryPasswordModal } from "./component";

const text = viMessages.admin.temporaryPassword;
const show = (issue: (input: { reason?: string }) => Promise<{ accountId: string; temporaryPassword?: string }>, onClose = vi.fn()) =>
  render(
    <NextIntlClientProvider locale="vi" timeZone="Asia/Tokyo" messages={viMessages}>
      <AdminTemporaryPasswordModal name="Lan" issue={issue} onClose={onClose} />
    </NextIntlClientProvider>,
  );
const press = (label: string) => act(async () => { fireEvent.click(screen.getByRole("button", { name: label })); });

afterEach(cleanup);

describe("temporary password dialog", () => {
  it("issues once and shows the password to hand over, with no SMS or email choice", async () => {
    const issue = vi.fn().mockResolvedValue({ accountId: "a1", temporaryPassword: "abcd-efgh-2345" });
    show(issue);
    expect(document.body.textContent).not.toMatch(/SMS|Email/);
    await press(text.submit);
    expect(issue).toHaveBeenCalledExactlyOnceWith({ reason: undefined });
    expect(screen.getByText("abcd-efgh-2345")).toBeTruthy();
    expect(screen.queryByRole("button", { name: text.submit })).toBeNull();
  });

  it("asks to issue again when the answer no longer carries the password", async () => {
    show(vi.fn().mockResolvedValue({ accountId: "a1" }));
    await press(text.submit);
    expect(screen.getByRole("alert").textContent).toBe(text.notShown);
    expect(screen.getByRole("button", { name: text.submit })).toBeTruthy();
  });

  it("has every sentence in each language", () => {
    for (const messages of [en, ja]) expect(Object.keys(messages.admin.temporaryPassword)).toEqual(Object.keys(text));
  });
});
