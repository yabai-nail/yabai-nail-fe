// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  conversations: [] as Array<Record<string, unknown>>,
  update: vi.fn(),
  send: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next-intl", () => {
  const t = Object.assign((key: string) => key, { has: () => true });
  const format = { dateTime: () => "10:00" };
  return { useTranslations: () => t, useFormatter: () => format, useLocale: () => "vi" };
});
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {},
  adminMediaService: { uploadFile: vi.fn(), deleteMedia: vi.fn() },
  adminService: { updateConversation: api.update, sendConversationMessage: api.send },
  useAdminPermission: () => true,
  useAdminConversations: () => ({ data: { items: api.conversations }, error: undefined, mutate: api.refresh }),
  useAdminConversationMessages: () => ({ data: { items: [] }, error: undefined, mutate: vi.fn() }),
}));
vi.mock("./ConversationList", () => ({
  ConversationList: ({ conversations, onSelect }: { conversations: ReadonlyArray<{ id: string }>; onSelect: (id: string) => void }) => (
    <ul>{conversations.map((row) => <li key={row.id}><button onClick={() => onSelect(row.id)}>{`open ${row.id}`}</button></li>)}</ul>
  ),
}));
vi.mock("./MessageThread", () => ({
  MessageThread: ({ customer, draft, onDraftChange, onSend, sendError }: { customer: { name: string }; draft: string; onDraftChange: (value: string) => void; onSend: () => void; sendError: string | null }) => (
    <section>
      <h2>{customer.name}</h2>
      <input aria-label="draft" value={draft} onChange={(event) => onDraftChange(event.target.value)} />
      <button onClick={onSend}>send</button>
      <p data-testid="send-error">{sendError}</p>
    </section>
  ),
}));

import { AdminMessagesComponent } from "./component";

const conversation = (id: string, unreadCount = 0, version = 1) => ({ id, status: unreadCount ? "UNREAD" : "READ", unreadCount, version, customer: { id: `customer-${id}`, displayName: `Khách ${id}` } });
const openName = () => screen.queryByRole("heading", { level: 2 })?.textContent;
const draft = () => screen.getByLabelText<HTMLInputElement>("draft");
const open = (id: string) => act(async () => { fireEvent.click(screen.getByText(`open ${id}`)); });

beforeEach(() => {
  vi.clearAllMocks();
  api.update.mockImplementation(async (id: string) => conversation(id, 0, 2));
  api.send.mockResolvedValue({});
});
afterEach(cleanup);

describe("the open conversation follows the staff member's click, never the list", () => {
  it("opens and marks nothing read until someone clicks", async () => {
    api.conversations = [conversation("A", 2), conversation("B", 1)];
    await act(async () => { render(<AdminMessagesComponent />); });
    expect(screen.queryByLabelText("draft")).toBeNull();
    expect(api.update).not.toHaveBeenCalled();
    await open("B");
    expect(api.update.mock.calls.map((call) => call[0])).toEqual(["B"]);
  });

  it("stays on the same customer, with the typed text, when that conversation leaves the list", async () => {
    api.conversations = [conversation("A", 1), conversation("B", 1)];
    const view = render(<AdminMessagesComponent />);
    await open("A");
    fireEvent.change(draft(), { target: { value: "Gửi chị A" } });
    // Marking A read drops it from the "unread" list; the poll also reorders what is left.
    api.conversations = [conversation("C", 3), conversation("B", 1)];
    await act(async () => { view.rerender(<AdminMessagesComponent />); });
    expect(openName()).toBe("Khách A");
    expect(draft().value).toBe("Gửi chị A");
    expect(api.update.mock.calls.map((call) => call[0])).toEqual(["A"]);
    await act(async () => { fireEvent.click(screen.getByText("send")); });
    expect(api.send).toHaveBeenCalledWith("A", { content: "Gửi chị A" });
  });

  it("keeps each customer's unsent text with that customer", async () => {
    api.conversations = [conversation("A"), conversation("B")];
    render(<AdminMessagesComponent />);
    await open("A");
    fireEvent.change(draft(), { target: { value: "Gửi chị A" } });
    await open("B");
    expect(draft().value).toBe("");
    await open("A");
    expect(draft().value).toBe("Gửi chị A");
  });

  it("returns a failed message to the customer it was written for", async () => {
    let fail: (error: Error) => void = () => undefined;
    api.send.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
    api.conversations = [conversation("A"), conversation("B")];
    render(<AdminMessagesComponent />);
    await open("A");
    fireEvent.change(draft(), { target: { value: "Gửi chị A" } });
    await act(async () => { fireEvent.click(screen.getByText("send")); });
    await open("B");
    await act(async () => { fail(new Error("mất mạng")); });
    expect(draft().value).toBe("");
    expect(screen.getByTestId("send-error").textContent).toBe("");
    await open("A");
    expect(draft().value).toBe("Gửi chị A");
    expect(screen.getByTestId("send-error").textContent).toBe("mất mạng");
  });
});
