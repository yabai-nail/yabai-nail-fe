import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  failed: "",
  busy: false,
  transactions: [] as unknown[],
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
    return { error: harness.failed === "appointments", data: { items: [{ id: "appointment", customerId: "customer", status: "COMPLETED", total: 6000, startsAt: "2026-12-01T05:00:00Z" },
      { id: "other-visit", customerId: "other", status: "COMPLETED", total: 5000, startsAt: "2026-12-01T06:00:00Z" }] } };
  },
  useAdminCustomers: () => ({ data: { items: [] } }),
  useAdminAppointmentPayments: () => ({ error: harness.failed === "payments", data: { items: harness.transactions }, mutate: harness.reload }),
  useAdminPaymentRefund: () => ({}),
}));

import { ApiClientError } from "@/service";
import { AdminOperationsComponent } from "./component";

type Element = ReactElement<{ children?: ReactNode; onPress?: () => void; onClick?: () => void; id?: string; isDisabled?: boolean }>;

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
  harness.states = ["appointment", "capture", amount, reason, null, 1, from, harness.busy, null, null];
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
  harness.busy = false;
  harness.transactions = [
    { id: "capture", kind: "CAPTURE", status: "SUCCEEDED", method: "CASH", amount: 6000 },
    { id: "other-payment", kind: "CAPTURE", status: "SUCCEEDED", method: "VISA", amount: 5000 },
  ];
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

describe("refund selection", () => {
  it.each(["other-visit", "other-payment"])("clears the draft and feedback on switching to %s", (key) => {
    const row = find(form(), (element) => element.key === key)!;
    row.props.onClick!();
    expect(harness.writes).toEqual(expect.arrayContaining([
      { slot: 2, value: "" }, { slot: 3, value: "" }, { slot: 4, value: null },
      { slot: 8, value: null }, { slot: ERROR_SLOT, value: null },
    ]));
  });

  it("locks both pickers during a refund", () => {
    harness.busy = true;
    const tree = form();
    for (const key of ["other-visit", "other-payment"]) {
      const row = find(tree, (element) => element.key === key)!;
      expect(find(row, (element) => element.type === "button")?.props.isDisabled).toBe(true);
      row.props.onClick?.();
    }
    const field = find(tree, (element) => element.type === "date-field")!;
    (field.props as { onChange: (day: string) => void }).onChange("2026-01-01");
    expect(harness.writes).toEqual([]);
  });
});

describe("zero-yen refunds", () => {
  const capture = { id: "capture", kind: "CAPTURE", status: "SUCCEEDED", method: "CASH", amount: 0 };
  const disabled = (tree: ReactNode) => find(tree, (element) => element.props.children === "refund.heading" && !!element.props.onPress)!.props.isDisabled;

  it("fixes the amount at zero and requires only the reason", async () => {
    harness.transactions = [capture];
    expect(disabled(form("", " "))).toBe(true);
    const tree = form("", "return points");
    expect(find(tree, (element) => element.props.id === "ops-refund-amount")?.props).toMatchObject({ value: "0", readOnly: true });
    expect(disabled(tree)).toBe(false);
    harness.refund.mockResolvedValue({ id: "refund" });
    await submit(tree);
    expect(harness.refund).toHaveBeenCalledWith("branch", "capture", { amount: 0, reasonCode: "return points" }, 7, expect.any(String));
  });

  it("checks for a prior refund on the selected zero-yen capture only", () => {
    expect(disabled(form("0"))).toBe(true);
    const refund = { ...capture, id: "refund", kind: "REFUND", parentPaymentId: "other-payment" };
    harness.transactions = [capture, refund];
    expect(disabled(form("0"))).toBe(false);
    harness.transactions = [capture, { ...refund, parentPaymentId: capture.id }];
    expect(disabled(form("0"))).toBe(true);
    expect(disabled(form("100"))).toBe(true);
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
