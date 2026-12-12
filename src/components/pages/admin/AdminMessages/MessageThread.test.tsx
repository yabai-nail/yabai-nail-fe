import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import messages from "../../../../../messages/vi.json";
import { MessageThread } from "./MessageThread";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/service", () => ({ useAdminPermission: () => true }));

function render(phone: string) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="vi" timeZone="Asia/Ho_Chi_Minh" messages={messages}>
      <MessageThread
        customer={{ id: "customer-1", name: "Fixture customer", initials: "FC", phone }}
        messages={[{
          id: "message-1",
          kind: "booking-confirmation",
          sender: "system",
          sentAt: "2026-09-20T07:30:00.000Z",
          time: "14:30",
          booking: {
            appointmentId: "appointment-1",
            appointmentCode: "YN-00012345",
            branchId: "branch-1",
            customerName: "Fixture customer",
            customerPhone: phone,
            serviceName: "Fixture service",
            optionNames: [],
            staffName: "Fixture staff",
            startAt: "2026-09-20T07:30:00.000Z",
            durationMinutes: 60,
            totalJpy: 5_000,
            branchTimeZone: "Asia/Ho_Chi_Minh",
            note: "",
          },
        }]}
        draft=""
        onDraftChange={() => {}}
        onSend={() => {}}
        canWrite
      />
    </NextIntlClientProvider>,
  );
}

function callButtons(markup: string) {
  return (markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [])
    .filter((button) => button.replace(/<[^>]*>/g, "") === messages.admin.messages.call);
}

describe("MessageThread phone actions (E3-WEB-5)", () => {
  it.each(["08******04", "****"])("hides Call for the API-masked phone %s", (phone) => {
    const markup = render(phone);
    expect(markup).toContain(phone);
    expect(callButtons(markup)).toHaveLength(0);
    expect(markup).not.toContain('href="tel:');
  });

  it.each(["", "   "])("hides Call for an empty phone %j", (phone) => {
    const markup = render(phone);
    expect(callButtons(markup)).toHaveLength(0);
    expect(markup).not.toContain('href="tel:');
  });

  it.each(["08042411404", "+819012345678", "+84912345678"])("keeps Call enabled for the full OWNER/MANAGER phone %s", (phone) => {
    const markup = render(phone);
    expect(markup).toContain(phone);
    const buttons = callButtons(markup);
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).not.toMatch(/\sdisabled(?:=|\s|>)/);
  });

  it.each(["08******04", "****"])("keeps the booking receipt phone %s as text without a tel link", (phone) => {
    const receipt = render(phone).match(/<article\b[^>]*>[\s\S]*?<\/article>/)?.[0];
    expect(receipt).toBeDefined();
    expect(receipt).toContain(phone);
    expect(receipt).not.toContain('href="tel:');
  });
});
