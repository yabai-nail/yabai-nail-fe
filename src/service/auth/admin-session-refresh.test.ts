import { beforeEach, expect, it, vi } from "vitest";

const { refreshAdminSession } = vi.hoisted(() => ({ refreshAdminSession: vi.fn() }));
vi.mock("./service", () => ({ authService: { refreshAdminSession } }));
vi.mock("../api", () => ({ setAdminAccessToken: vi.fn(), setAdminTokenRefresher: vi.fn() }));
import { refreshOnce } from "./context";
import { readAdminSession, writeAdminSession } from "./admin-session-store";

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  } });
  refreshAdminSession.mockReset();
});

it("E3-CO-6: refreshes the shared token after another tab rotates, not the stale ref", async () => {
  writeAdminSession({ sessionId: "second-tab", refreshToken: "fresh-shared" });
  refreshAdminSession.mockResolvedValue({ sessionId: "next", refreshToken: "next-token" });
  await refreshOnce("spent-in-first-tab");
  expect(refreshAdminSession.mock.calls[0][0]).toBe("fresh-shared");
  expect(readAdminSession()?.refreshToken).toBe("next-token");
});