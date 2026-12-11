import { authService } from "./service";
import type { CustomerSession } from "./types";

/**
 * Whether a failed refresh means the session is gone for good. Only the
 * server saying so counts: an offline device or a 5xx must not sign the
 * customer out over one bad request (the mobile app's rule).
 */
export function isCustomerSessionDead(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  if (status === 401 || status === 403) return true;
  const code = (error as { code?: string } | null)?.code;
  return code === "SESSION_EXPIRED" || code === "SESSION_REUSE_DETECTED" || code === "UNAUTHENTICATED";
}

let inFlight: Promise<CustomerSession> | null = null;

/**
 * One refresh-token exchange at a time. Refresh tokens rotate, and the API
 * revokes the whole family when a spent one is replayed, so several requests
 * that 401 together must share one exchange.
 */
export function refreshCustomerSessionOnce(
  refreshToken: string,
  refresh: (refreshToken: string) => Promise<CustomerSession> = (token) =>
    authService.refreshSession({ refreshToken: token }),
): Promise<CustomerSession> {
  inFlight ??= refresh(refreshToken).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export interface CustomerTokenRefresherDeps {
  /** The stored refresh token, or null when no customer is signed in. */
  readonly readRefreshToken: () => string | null;
  /** Persists the rotated session; the new refresh token must replace the spent one. */
  readonly adopt: (session: CustomerSession) => void;
  /** Signs the customer out locally. */
  readonly clear: () => void;
  readonly refresh?: (refreshToken: string) => Promise<CustomerSession>;
}

/**
 * The function the API client calls when a customer request comes back 401
 * (CLIENT-53): it renews the session through POST /auth/sessions/refresh and
 * returns the new access token for the retry, or null to let the 401 through.
 */
export function createCustomerTokenRefresher(deps: CustomerTokenRefresherDeps) {
  return async (): Promise<string | null> => {
    const refreshToken = deps.readRefreshToken();
    if (!refreshToken) return null;
    try {
      const session = await refreshCustomerSessionOnce(refreshToken, deps.refresh);
      deps.adopt(session);
      return session.accessToken;
    } catch (error) {
      if (isCustomerSessionDead(error)) deps.clear();
      return null;
    }
  };
}
