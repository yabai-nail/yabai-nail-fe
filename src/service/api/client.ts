import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";

import { getAccessTokenForUrl } from "./auth-token";
import type { AuthScope } from "./auth-token";
import { normalizeApiError } from "./contracts";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

// A one-shot retry flag rides on the request config so a refreshed retry never loops.
type RetryableConfig = InternalAxiosRequestConfig & {
  __retried?: boolean;
  authScope?: AuthScope;
  /** Refusal codes the caller handles itself, so they raise no global error toast. */
  quietErrorCodes?: ReadonlyArray<string>;
};

interface CreateApiClientOptions {
  readonly baseURL?: string;
  readonly getAccessToken?: (url: string, scope?: AuthScope) => string | null;
  /**
   * Called once when an admin request comes back 401. Resolve to a fresh
   * access token to have the request retried, or null to let the 401 through.
   * Injected rather than imported so the client stays free of the auth module.
   */
  readonly refreshAdminAccessToken?: () => Promise<string | null>;
  /** The customer twin: called once when a customer request that carried a bearer comes back 401. */
  readonly refreshCustomerAccessToken?: () => Promise<string | null>;
}

// AuthProvider registers the real refresher at mount. Module-level because the
// shared `apiClient` below is built once, before any React tree exists.
let adminTokenRefresher: (() => Promise<string | null>) | null = null;
// CustomerAuthProvider registers the customer refresher the same way.
let customerTokenRefresher: (() => Promise<string | null>) | null = null;

/**
 * The refresh route is anonymous: the refresh token is the credential. The API
 * answers 401 to any request whose bearer has expired, this route included, so
 * the expired access token it is replacing must never ride along.
 */
const isSessionRefreshUrl = (url: string) => url.endsWith("/auth/sessions/refresh");

// The toast layer registers this so admin write failures surface as a notification, not just
// an inline message a user can miss. Injected (not imported) to keep this client UI-agnostic.
let mutationErrorNotifier: ((error: unknown) => void) | null = null;

export function setMutationErrorNotifier(
  notifier: ((error: unknown) => void) | null,
): void {
  mutationErrorNotifier = notifier;
}

function isRelativeBackendUrl(url: string): boolean {
  return !/^[a-z][a-z\d+.-]*:\/\//i.test(url);
}

export function setAdminTokenRefresher(
  refresher: (() => Promise<string | null>) | null,
): void {
  adminTokenRefresher = refresher;
}

export function setCustomerTokenRefresher(
  refresher: (() => Promise<string | null>) | null,
): void {
  customerTokenRefresher = refresher;
}

export function createApiClient({
  baseURL = API_BASE_URL,
  getAccessToken: resolveAccessToken = getAccessTokenForUrl,
  refreshAdminAccessToken = () => adminTokenRefresher?.() ?? Promise.resolve(null),
  refreshCustomerAccessToken = () => customerTokenRefresher?.() ?? Promise.resolve(null),
}: CreateApiClientOptions = {}): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: 10_000,
    headers: { Accept: "application/json" },
  });

  client.interceptors.request.use((config) => {
    const url = config.url ?? "";
    const targetsBackend = isRelativeBackendUrl(url);
    const token = targetsBackend && !isSessionRefreshUrl(url)
      ? resolveAccessToken(url, (config as RetryableConfig).authScope)
      : null;
    if (token && targetsBackend) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }
    return config;
  });
  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      // An hour into a shift the access token expires. Refresh once and replay
      // the request so the admin does not get thrown back to the sign-in form
      // mid-checkout. `__retried` keeps a still-401 retry from looping.
      const config = axios.isAxiosError(error)
        ? (error.config as (RetryableConfig & { url?: string }) | undefined)
        : undefined;
      const isAdminRequest =
        isRelativeBackendUrl(config?.url ?? "") &&
        (config?.authScope === "admin" || (config?.url ?? "").includes("/admin/"));
      // A signed-in customer's token expires after an hour too (CLIENT-53). Only a
      // request that carried a bearer has a session to renew; auth routes (OTP,
      // refresh, sign-out) answer 401 for their own reasons and are left alone.
      const isCustomerRequest =
        !isAdminRequest &&
        isRelativeBackendUrl(config?.url ?? "") &&
        !(config?.url ?? "").includes("/auth/") &&
        Boolean(config?.headers?.get?.("Authorization"));
      const status =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;
      if (status === 401 && config && !config.__retried && (isAdminRequest || isCustomerRequest)) {
        config.__retried = true;
        const token = await (isAdminRequest ? refreshAdminAccessToken() : refreshCustomerAccessToken());
        if (token) {
          config.headers?.set?.("Authorization", `Bearer ${token}`);
          return client.request(config);
        }
      }
      const normalized = normalizeApiError(error);
      // Surface admin write failures (create/update/delete) as a toast so they are noticed and
      // not just shown inline. GETs stay silent — they render their own load states; 401 is the
      // session-refresh flow above; auth endpoints (login/refresh) show their own form errors.
      const method = (config?.method ?? "get").toLowerCase();
      const isMutation = method === "post" || method === "put" || method === "patch" || method === "delete";
      const expected = config?.quietErrorCodes?.includes(normalized.code) ?? false;
      if (isAdminRequest && isMutation && status !== 401 && !expected && !(config?.url ?? "").includes("/auth/")) {
        mutationErrorNotifier?.(normalized);
      }
      return Promise.reject(normalized);
    },
  );

  return client;
}

export const apiClient = createApiClient();
