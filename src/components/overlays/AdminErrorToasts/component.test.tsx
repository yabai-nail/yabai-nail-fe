import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ notifier: null as ((error: unknown) => void) | null, toast: vi.fn() }));

vi.mock("react", async (load) => ({
  ...await load<typeof import("react")>(),
  useEffect: (effect: () => void) => { effect(); },
}));
vi.mock("next-intl", () => ({ useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}` }));
vi.mock("@/lib/app-toast", () => ({ notifyError: harness.toast }));
vi.mock("@/service", () => ({ setMutationErrorNotifier: (notifier: ((error: unknown) => void) | null) => { harness.notifier = notifier; } }));

import { AdminErrorToasts } from "./component";

beforeEach(() => { harness.notifier = null; harness.toast.mockReset(); });

describe("AdminErrorToasts (CLIENT-19)", () => {
  it("toasts a failed admin write in the reader's language, not the API's raw message", () => {
    AdminErrorToasts();
    harness.notifier!(Object.assign(new Error("Ca lam bi trung."), { code: "SHIFT_OVERLAP" }));
    expect(harness.toast).toHaveBeenCalledWith("admin.apiErrors.SHIFT_OVERLAP");
  });
});
