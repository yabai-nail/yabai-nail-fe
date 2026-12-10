import { describe, expect, it, vi } from "vitest";

import { ApiClientError } from "../api";
import {
  createCustomerTokenRefresher,
  isCustomerSessionDead,
} from "./customer-token-refresher";
import type { CustomerSession } from "./types";

const session = (n: number): CustomerSession =>
  ({
    sessionId: `session-${n}`,
    accessToken: `access-${n}`,
    refreshToken: `refresh-${n}`,
    user: null,
  }) as unknown as CustomerSession;

describe("createCustomerTokenRefresher (CLIENT-53)", () => {
  it("rotates the session through the refresh endpoint and hands back the new access token", async () => {
    const refresh = vi.fn(async () => session(2));
    const adopt = vi.fn();
    const clear = vi.fn();
    const refresher = createCustomerTokenRefresher({ readRefreshToken: () => "refresh-1", adopt, clear, refresh });

    await expect(refresher()).resolves.toBe("access-2");
    expect(refresh).toHaveBeenCalledWith("refresh-1");
    // The rotated refresh token must replace the spent one, or the next refresh kills the family.
    expect(adopt).toHaveBeenCalledWith(session(2));
    expect(clear).not.toHaveBeenCalled();
  });

  it("shares one exchange between requests that expire together", async () => {
    let resolve!: (value: CustomerSession) => void;
    const refresh = vi.fn(() => new Promise<CustomerSession>((done) => (resolve = done)));
    const refresher = createCustomerTokenRefresher({
      readRefreshToken: () => "refresh-1",
      adopt: vi.fn(),
      clear: vi.fn(),
      refresh,
    });

    const both = Promise.all([refresher(), refresher()]);
    resolve(session(2));
    await expect(both).resolves.toEqual(["access-2", "access-2"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("signs the customer out only when the server says the session is gone", async () => {
    const clear = vi.fn();
    const dead = createCustomerTokenRefresher({
      readRefreshToken: () => "refresh-1",
      adopt: vi.fn(),
      clear,
      refresh: async () => {
        throw new ApiClientError({ code: "SESSION_EXPIRED", status: 401, message: "Het han" });
      },
    });
    await expect(dead()).resolves.toBeNull();
    expect(clear).toHaveBeenCalledTimes(1);

    const offlineClear = vi.fn();
    const offline = createCustomerTokenRefresher({
      readRefreshToken: () => "refresh-1",
      adopt: vi.fn(),
      clear: offlineClear,
      refresh: async () => {
        throw new ApiClientError({ message: "offline" });
      },
    });
    await expect(offline()).resolves.toBeNull();
    expect(offlineClear).not.toHaveBeenCalled();
  });

  it("does nothing for a visitor who is not signed in", async () => {
    const refresh = vi.fn(async () => session(2));
    const refresher = createCustomerTokenRefresher({ readRefreshToken: () => null, adopt: vi.fn(), clear: vi.fn(), refresh });
    await expect(refresher()).resolves.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("reads a dead session from the status or the code", () => {
    expect(isCustomerSessionDead(new ApiClientError({ status: 403, code: "FORBIDDEN", message: "" }))).toBe(true);
    expect(isCustomerSessionDead(new ApiClientError({ code: "SESSION_REUSE_DETECTED", message: "" }))).toBe(true);
    expect(isCustomerSessionDead(new ApiClientError({ status: 503, code: "DEPENDENCY_UNAVAILABLE", message: "" }))).toBe(false);
    expect(isCustomerSessionDead(new Error("boom"))).toBe(false);
  });
});
