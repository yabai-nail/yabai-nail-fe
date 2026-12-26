// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { CustomerAuthProvider, useCustomerAuth } from "./customer-context";
import { readCustomerSession, writeCustomerSession } from "./customer-session-store";
import { authService } from "./service";

vi.mock("./service", () => ({ authService: { refreshSession: vi.fn() } }));

const stored = { sessionId: "old", refreshToken: "token" };
const refresh = vi.mocked(authService.refreshSession);

afterEach(() => {
  cleanup();
  writeCustomerSession(null);
  refresh.mockReset();
});

it.each([
  ["online", new Error("offline")],
  ["focus", { status: 503 }],
] as const)("keeps a transiently failed session and retries on %s", async (event, error) => {
  writeCustomerSession(stored);
  refresh.mockRejectedValueOnce(error).mockResolvedValueOnce({
    sessionId: "new", refreshToken: "rotated", accessToken: "access", expiresIn: 3600,
  });
  const { result } = renderHook(useCustomerAuth, { wrapper: CustomerAuthProvider });
  await waitFor(() => expect(result.current.status).toBe("anonymous"));
  expect(readCustomerSession()).toEqual(stored);

  await act(async () => { window.dispatchEvent(new Event(event)); });
  expect(result.current.status).toBe("authenticated");
  expect(readCustomerSession()?.refreshToken).toBe("rotated");
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("clears a rejected session on boot", async () => {
  writeCustomerSession(stored);
  refresh.mockRejectedValueOnce({ code: "SESSION_EXPIRED" });
  const { result } = renderHook(useCustomerAuth, { wrapper: CustomerAuthProvider });
  await waitFor(() => expect(result.current.status).toBe("anonymous"));
  expect(readCustomerSession()).toBeNull();
});
