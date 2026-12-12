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
  await refreshOnce();
  expect(refreshAdminSession.mock.calls[0][0]).toBe("fresh-shared");
  expect(readAdminSession()?.refreshToken).toBe("next-token");
});
it("E3-WEB-7: retries a lost refresh response with the same replay key", async () => {
  writeAdminSession({ sessionId: "before-navigation", refreshToken: "spent-on-server" });
  refreshAdminSession.mockRejectedValueOnce(new Error("response lost on navigation"));
  await expect(refreshOnce()).rejects.toThrow("response lost");
  refreshAdminSession.mockResolvedValueOnce({ sessionId: "rotated", refreshToken: "rotated-token" });
  await refreshOnce();
  const firstKey = refreshAdminSession.mock.calls[0][1];
  expect(firstKey).toEqual(expect.any(String));
  expect(firstKey.length).toBeGreaterThanOrEqual(16);
  expect(refreshAdminSession.mock.calls[1][1]).toBe(firstKey);
  expect(readAdminSession()?.refreshToken).toBe("rotated-token");
});
it("E3-CO-6: serializes two documents and reads the token inside the origin lock", async () => {
  let queue = Promise.resolve();
  vi.stubGlobal("navigator", { locks: { request: (_name: string, work: () => Promise<unknown>) => {
    const next = queue.then(work);
    queue = next.then(() => undefined);
    return next;
  } } });
  writeAdminSession({ sessionId: "original", refreshToken: "original-token" });
  refreshAdminSession.mockResolvedValueOnce({ sessionId: "first", refreshToken: "first-token" });
  refreshAdminSession.mockResolvedValueOnce({ sessionId: "second", refreshToken: "second-token" });
  vi.resetModules();
  const firstDocument = await import("./context");
  vi.resetModules();
  const secondDocument = await import("./context");
  await Promise.all([firstDocument.refreshOnce(), secondDocument.refreshOnce()]);
  expect(refreshAdminSession.mock.calls.map(([token]) => token)).toEqual(["original-token", "first-token"]);
  expect(readAdminSession()?.refreshToken).toBe("second-token");
  vi.unstubAllGlobals();
});