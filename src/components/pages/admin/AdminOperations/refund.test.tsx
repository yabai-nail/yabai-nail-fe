import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  failed: "",
  appointmentQueries: [] as unknown[][],
  branch: { timezone: "Asia/Tokyo" } as { timezone: string } | undefined,
  states: [] as unknown[],
  nextState: 0,
  refs: [] as Array<{ current: unknown }>,
  nextRef: 0,
  writes: [] as Array<{ slot: number; value: unknown }>,
  payment: vi.fn(),
  refund: vi.fn(),
  reload: vi.fn(),
}));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useState: (initial: unknown) => {
    const slot = harness.nextState++;
    const value = slot in harness.states ? harness.states[slot] : initial;
    return [value, (next: unknown) => harness.writes.push({ slot, value: next })];
  },
  // Refs outlive a render, as React's do: the same slot hands back the same object.
  useRef: (initial: unknown) => (harness.refs[harness.nextRef++] ??= { current: initial }),
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key, { has: () => false }),
  useFormatter: () => ({ dateTime: () => "time", number: String }),
}));
vi.mock("@heroui/react", () => ({ Button: "button", Card: "card", Chip: Object.assign("chip", { Label: "label" }) }));
vi.mock("@/components/blocks/admin/AdminPageLayout", () => ({ AdminPageLayout: "main" }));
vi.mock("@/components/blocks/admin/AdminPagination", () => ({ AdminPagination: "nav" }));
vi.mock("@/components/blocks/admin/AdminDateField", () => ({ AdminDateField: "date-field" }));
vi.mock("@/lib/app-toast", () => ({ notifySuccess: vi.fn() }));
vi.mock("@/service", () => ({
  ApiClientError: class extends Error {
    readonly status?: number;
    readonly code?: string;
    constructor(input: { message: string; status?: number; code?: string }) { super(input.message); this.status = input.status; this.code = input.code; }
  },
  adminService: { payment: harness.payment, refundPayment: harness.refund },
  useAdminBranch: () => ({ branchId: "branch" }),
  useAdminPermission: (permission: string) => permission === "refund.create.branch",
  useAdminBranchDetail: () => ({ error: harness.failed === "branch", data: harness.branch, isLoading: !harness.branch }),
  useAdminAppointments: (...args: unknown[]) => {
    harness.appointmentQueries.push(args);
    return { error: harness.failed === "appointments", data: { items: [{ id: "appointment", customerId: "customer", status: "COMPLETED", total: 6000, startsAt: "2026-12-01T05:00:00Z" }] } };
  },
  useAdminCustomers: () => ({ data: { items: [] } }),
  useAdminAppointmentPayments: () => ({ error: harness.failed === "payments", data: { items: [{ id: "capture", kind: "CAPTURE", status: "SUCCEEDED", method: "CASH", amount: 6000 }] }, mutate: harness.reload }),
  useAdminPaymentRefund: () => ({}),
}));

import { ApiClientError } from "@/service";
import { AdminOperationsComponent } from "./component";

type Element = ReactElement<{ children?: ReactNode; onPress?: () => void }>;

function find(node: ReactNode, predicate: (element: Element) => boolean): Element | undefined {
  if (Array.isArray(node)) {
    for (const child of node) { const found = find(child, predicate); if (found) return found; }
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as Element;
    return predicate(element) ? element : find(element.props.children, predicate);
  }
}

// RefundForm's useState order: 0 appointment, 1 payment, 2 amount, 3 reason, 4 refund target, 5 page,
// 6 chosen start day (null = the default); then useAction's 7 busy, 8 message, 9 error.
const FROM_SLOT = 6;
const ERROR_SLOT = 9;

/** Renders the refund card with the draft in its form fields; slots follow RefundForm's useState order. */
function form(amount = "3000", reason = "Khách đổi ý", from: string | null = null): ReactNode {
  harness.nextState = 0;
  harness.nextRef = 0;
  harness.states = ["appointment", "capture", amount, reason, null, 1, from, false, null, null];
  const card = find(AdminOperationsComponent(), (element) => typeof element.type === "function" && element.type.name === "RefundForm")!;
  return (card.type as (props: unknown) => ReactNode)(card.props);
}

async function submit(tree = form()) {
  find(tree, (element) => element.props.children === "refund.heading" && Boolean(element.props.onPress))!.props.onPress!();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

const sentKeys = () => harness.refund.mock.calls.map((call) => call[4]);

beforeEach(() => {
  harness.branch = { timezone: "Asia/Tokyo" };
  harness.failed = "";
  harness.refs = [];
  harness.writes = [];
  vi.resetAllMocks();
  harness.payment.mockResolvedValue({ version: 7 });
  harness.reload.mockResolvedValue(undefined);
});

describe("refund picker (CLIENT-36)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["branch", "appointments", "payments"])("shows a %s failure and blocks refunds even with cached data", (failed) => {
    harness.failed = failed;
    const tree = form();
    const message = failed === "payments" ? "history.loadFailed" : "loadFailed";
    expect(find(tree, (element) => element.props.children === message)).toBeDefined();
    const button = find(tree, (element) => element.props.children === "refund.heading" && !!element.props.onPress);
    expect(button?.props).toMatchObject({ isDisabled: true });
  });

  it("E3-WEB-2: waits for the branch timezone before querying the refund window", () => {
    // Tokyo has reached the next day, while the branch in Ho Chi Minh has not.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T15:30:00Z"));
    harness.branch = undefined;
    harness.appointmentQueries = [];
    const pending = form();
    expect(harness.appointmentQueries.at(-1)?.[0]).toBeNull();
    expect(find(pending, (element) => element.props.children === "refund.loadingAppointments")).toBeDefined();

    harness.branch = { timezone: "Asia/Ho_Chi_Minh" };
    form();
    expect(harness.appointmentQueries.at(-1)).toEqual(["branch", {
      status: "COMPLETED", sort: "START_DESC", from: "2026-09-10T17:00:00.000Z",
    }]);
  });

  it("opens on completed visits from the salon's day 90 days back, newest first", () => {
    // 00:30 on 11/12 in Tokyo, while UTC is still on 10/12.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T15:30:00Z"));
    harness.appointmentQueries = [];
    form();
    expect(harness.appointmentQueries).toContainEqual(["branch", { status: "COMPLETED", sort: "START_DESC", from: "2026-09-11T15:00:00.000Z" }]);
  });

  it("reaches an older visit from a start day the reader picks, dropping the visit picked before", () => {
    const field = find(form(), (element) => element.type === "date-field")!;
    (field.props as unknown as { onChange: (day: string) => void }).onChange("2025-01-05");
    expect(harness.writes).toEqual(expect.arrayContaining([
      { slot: FROM_SLOT, value: "2025-01-05" },
      { slot: 0, value: "" },
      { slot: 1, value: "" },
    ]));
    harness.appointmentQueries = [];
    form("3000", "Khách đổi ý", "2025-01-05");
    expect(harness.appointmentQueries).toContainEqual(["branch", { status: "COMPLETED", sort: "START_DESC", from: "2025-01-04T15:00:00.000Z" }]);
  });
});

describe("refund idempotency", () => {
  it("sends the capture's current version and one key for every retry of the same draft", async () => {
    harness.refund.mockRejectedValueOnce(new Error("timeout")).mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({ id: "refund" });
    await submit();
    await submit();
    await submit();
    expect(harness.refund).toHaveBeenCalledTimes(3);
    expect(harness.refund.mock.calls[0]).toEqual(["branch", "capture", { amount: 3000, reasonCode: "Khách đổi ý" }, 7, expect.any(String)]);
    expect(new Set(sentKeys()).size).toBe(1);
  });

  it("starts a new key after a refund succeeds", async () => {
    harness.refund.mockResolvedValue({ id: "refund" });
    await submit();
    await submit();
    const [first, second] = sentKeys();
    expect(second).not.toBe(first);
  });

  it("starts a new key when the draft changes", async () => {
    harness.refund.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({ id: "refund" });
    await submit(form("3000"));
    await submit(form("2000"));
    const [first, second] = sentKeys();
    expect(second).not.toBe(first);
  });
});

describe("refund refused because the payment changed", () => {
  it.each([409, 412])("reloads the transactions and explains a %s", async (status) => {
    harness.refund.mockRejectedValueOnce(new ApiClientError({ message: "Du lieu da thay doi.", status }));
    await submit();
    expect(harness.reload).toHaveBeenCalled();
    expect(harness.writes).toContainEqual({ slot: ERROR_SLOT, value:"refund.conflict" });
  });

  it("reloads the balance and names a refused amount in the reader's language (REFUND_AMOUNT_INVALID)", async () => {
    harness.refund.mockRejectedValueOnce(new ApiClientError({ message: "So tien hoan khong hop le.", status: 422, code: "REFUND_AMOUNT_INVALID" }));
    await submit();
    expect(harness.reload).toHaveBeenCalled();
    expect(harness.writes).toContainEqual({ slot: ERROR_SLOT, value:"REFUND_AMOUNT_INVALID" });
  });

  it("shows any other failure as before, without a reload", async () => {
    harness.refund.mockRejectedValueOnce(new Error("timeout"));
    await submit();
    expect(harness.reload).not.toHaveBeenCalled();
    expect(harness.writes).toContainEqual({ slot: ERROR_SLOT, value:"timeout" });
  });
});
