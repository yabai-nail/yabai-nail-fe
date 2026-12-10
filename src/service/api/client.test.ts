import { AxiosError, type AxiosAdapter } from "axios";
import { describe, expect, it, vi } from "vitest";

import { createApiClient, setMutationErrorNotifier } from "./client";

describe("createApiClient", () => {
  it("uses the backend URL and attaches the bearer token", async () => {
    const client = createApiClient({
      baseURL: "http://localhost:4000/api/v1",
      getAccessToken: () => "token-1",
    });
    const adapter: AxiosAdapter = async (config) => {
      expect(config.baseURL).toBe("http://localhost:4000/api/v1");
      expect(config.headers.get("Authorization")).toBe("Bearer token-1");
      return {
        config,
        data: { data: [], meta: { requestId: "request-1", serverTime: "now" } },
        headers: {},
        status: 200,
        statusText: "OK",
      };
    };

    await client.get("/branches", { adapter });
  });

  it("does not send the bearer token to an absolute external URL", async () => {
    const client = createApiClient({ getAccessToken: () => "token-1" });
    const adapter: AxiosAdapter = async (config) => {
      expect(config.headers.get("Authorization")).toBeUndefined();
      return {
        config,
        data: {},
        headers: {},
        status: 200,
        statusText: "OK",
      };
    };

    await client.get("https://example.com/data", { adapter });
  });

  it("does not refresh or leak an admin token when an external upload returns 401", async () => {
    const refreshAdminAccessToken = vi.fn().mockResolvedValue("fresh-admin-token");
    const client = createApiClient({
      getAccessToken: () => "admin-token",
      refreshAdminAccessToken,
    });
    const adapter: AxiosAdapter = async (config) => {
      throw new AxiosError(
        "Unauthorized",
        "ERR_BAD_REQUEST",
        config,
        undefined,
        { config, data: {}, headers: {}, status: 401, statusText: "Unauthorized" },
      );
    };

    await expect(client.request({
      url: "https://storage.example/signed-upload",
      method: "PUT",
      authScope: "admin",
      adapter,
    } as Parameters<typeof client.request>[0] & { authScope: "admin" })).rejects.toBeDefined();
    expect(refreshAdminAccessToken).not.toHaveBeenCalled();
  });

  describe("customer token refresh (CLIENT-53)", () => {
    const unauthorized = (config: Parameters<AxiosAdapter>[0]) =>
      new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
        config,
        data: { error: { code: "SESSION_EXPIRED", message: "Phien dang nhap da het han." } },
        headers: {},
        status: 401,
        statusText: "Unauthorized",
      });

    it("refreshes once when a signed-in customer's request expires, and retries it with the new token", async () => {
      let token = "expired-customer-token";
      const refreshCustomerAccessToken = vi.fn(async () => {
        token = "fresh-customer-token";
        return token;
      });
      const client = createApiClient({ getAccessToken: () => token, refreshCustomerAccessToken });
      const seen: Array<string | undefined> = [];
      const adapter: AxiosAdapter = async (config) => {
        const bearer = config.headers.get("Authorization") as string | undefined;
        seen.push(bearer);
        if (bearer === "Bearer expired-customer-token") throw unauthorized(config);
        return { config, data: { data: { appointment: { id: "a-1" } } }, headers: {}, status: 201, statusText: "Created" };
      };

      const response = await client.request({ url: "/appointments", method: "POST", adapter });
      expect(response.status).toBe(201);
      expect(refreshCustomerAccessToken).toHaveBeenCalledTimes(1);
      expect(seen).toEqual(["Bearer expired-customer-token", "Bearer fresh-customer-token"]);
    });

    it("lets the 401 through when the refresh cannot renew the session, without looping", async () => {
      const refreshCustomerAccessToken = vi.fn(async () => null);
      const client = createApiClient({ getAccessToken: () => "expired", refreshCustomerAccessToken });
      const adapter: AxiosAdapter = async (config) => {
        throw unauthorized(config);
      };

      await expect(client.request({ url: "/appointments", method: "POST", adapter })).rejects.toMatchObject({
        code: "SESSION_EXPIRED",
        status: 401,
      });
      expect(refreshCustomerAccessToken).toHaveBeenCalledTimes(1);
    });

    it("does not refresh an anonymous visitor or an auth route", async () => {
      const refreshCustomerAccessToken = vi.fn(async () => "fresh");
      const adapter: AxiosAdapter = async (config) => {
        throw unauthorized(config);
      };
      const anonymous = createApiClient({ getAccessToken: () => null, refreshCustomerAccessToken });
      await expect(anonymous.request({ url: "/appointments", method: "POST", adapter })).rejects.toBeDefined();
      const signedIn = createApiClient({ getAccessToken: () => "token", refreshCustomerAccessToken });
      await expect(
        signedIn.request({ url: "/auth/phone/challenges/c-1/verify", method: "POST", adapter }),
      ).rejects.toBeDefined();
      expect(refreshCustomerAccessToken).not.toHaveBeenCalled();
    });

    it("never sends the expired access token to the refresh route, which the API would 401", async () => {
      const client = createApiClient({ getAccessToken: () => "expired-customer-token" });
      const adapter: AxiosAdapter = async (config) => {
        expect(config.headers.get("Authorization")).toBeUndefined();
        return { config, data: {}, headers: {}, status: 201, statusText: "Created" };
      };

      await client.request({ url: "/auth/sessions/refresh", method: "POST", adapter });
    });
  });

  it("uses an explicit admin token for a shared media route", async () => {
    const client = createApiClient({
      getAccessToken: (_url, scope) => scope === "admin" ? "admin-token" : "customer-token",
    });
    const adapter: AxiosAdapter = async (config) => {
      expect(config.headers.get("Authorization")).toBe("Bearer admin-token");
      return { config, data: {}, headers: {}, status: 200, statusText: "OK" };
    };

    await client.request({
      url: "/media/uploads",
      method: "POST",
      authScope: "admin",
      adapter,
    } as Parameters<typeof client.request>[0] & { authScope: "admin" });
  });

  it("raises no error toast for a refusal the caller handles itself (CLIENT-20)", async () => {
    const notify = vi.fn();
    setMutationErrorNotifier(notify);
    const client = createApiClient({ getAccessToken: () => "admin-token" });
    const adapter: AxiosAdapter = async (config) => {
      throw new AxiosError("Conflict", "ERR_BAD_REQUEST", config, undefined, {
        config,
        data: { error: { code: "SHIFT_OVERLAP", message: "Ca lam bi trung." } },
        headers: {},
        status: 409,
        statusText: "Conflict",
      });
    };
    const request = { url: "/admin/branches/hiro/shifts", method: "post", adapter };
    try {
      await expect(client.request({ ...request, quietErrorCodes: ["SHIFT_OVERLAP"] } as Parameters<typeof client.request>[0])).rejects.toMatchObject({ code: "SHIFT_OVERLAP" });
      expect(notify).not.toHaveBeenCalled();
      await expect(client.request(request)).rejects.toMatchObject({ code: "SHIFT_OVERLAP" });
      expect(notify).toHaveBeenCalledTimes(1);
    } finally {
      setMutationErrorNotifier(null);
    }
  });
});
