import { describe, expect, it } from "vitest";

import {
  apiOperations,
  buildOperationPath,
  compatibilityApiOperations,
  featureApiOperations,
  getApiOperation,
  runtimeApiOperations,
} from "./operations";

const expectedFeatureOperationIds = [
  "GET /api/v1/admin/auth/session",
  "PATCH /api/v1/admin/auth/profile",
  "GET /api/v1/admin/conversations",
  "GET /api/v1/admin/conversations/{conversationId}/messages",
  "POST /api/v1/admin/conversations/{conversationId}/messages",
  "POST /api/v1/admin/conversations/{conversationId}/messages/{messageId}/recall",
  "DELETE /api/v1/admin/conversations/{conversationId}/messages/{messageId}",
  "PATCH /api/v1/admin/conversations/{conversationId}",
  "PUT /api/v1/admin/conversations/{conversationId}/pin",
  "DELETE /api/v1/admin/conversations/{conversationId}/pin",
  "GET /api/v1/admin/branches/{branchId}/staff-performance",
  "GET /api/v1/admin/branches/{branchId}/overview",
  "POST /api/v1/admin/branches/{branchId}/customers/{customerId}/password-resets",
  "POST /api/v1/admin/branches/{branchId}/customers/{customerId}/phone-confirmations",
  "GET /api/v1/admin/branches/{branchId}/settings",
  "PATCH /api/v1/admin/branches/{branchId}/settings",
  "GET /api/v1/admin/branches/{branchId}/payments",
  "GET /api/v1/admin/branches/{branchId}/payments/{paymentId}",
  "GET /api/v1/admin/nail-design-proposals/{proposalId}",
  "GET /api/v1/admin/nail-design-proposals",
  "PUT /api/v1/admin/branches/{branchId}/appointments/{appointmentId}/checkout-adjustments",
  "GET /api/v1/admin/branches/{branchId}/leave-requests",
  "GET /api/v1/admin/notification-campaigns",
  "DELETE /api/v1/admin/services/{serviceId}",
  "DELETE /api/v1/admin/branches/{branchId}",
  "DELETE /api/v1/admin/staff/{staffId}",
  "PATCH /api/v1/admin/branches/{branchId}/shifts/{shiftId}",
  "DELETE /api/v1/admin/branches/{branchId}/shifts/{shiftId}",
  "GET /api/v1/admin/services/{serviceId}/add-ons",
  "PUT /api/v1/admin/services/{serviceId}/add-ons",
  "GET /api/v1/branches/{branchId}/services/{serviceId}/add-ons",
  "GET /api/v1/admin/home-banners",
  "PUT /api/v1/admin/home-banners",
  "GET /api/v1/admin/home-announcements",
  "PUT /api/v1/admin/home-announcements",
  "DELETE /api/v1/admin/nail-designs/{designId}",
  "GET /api/v1/admin/sales-reports",
  "GET /api/v1/admin/sales-reports/preview",
  "POST /api/v1/admin/sales-reports",
  "PATCH /api/v1/admin/sales-reports/{reportId}",
  "DELETE /api/v1/admin/sales-reports/{reportId}",
  "POST /api/v1/admin/sales-reports/decisions",
  "POST /api/v1/admin/sales-reports/{reportId}/decision",
  "GET /api/v1/admin/payroll",
  "POST /api/v1/admin/payroll/{branchId}/{staffId}/{period}/payments",
  "POST /api/v1/admin/payroll/{branchId}/{staffId}/{period}/unlock",
  "GET /api/v1/admin/me/payroll",
  "GET /api/v1/admin/accounts/roles",
  "GET /api/v1/admin/price-tiers",
  "POST /api/v1/admin/price-tiers",
  "PATCH /api/v1/admin/price-tiers/{tierId}",
  "DELETE /api/v1/admin/price-tiers/{tierId}",
  "GET /api/v1/admin/sales",
  "POST /api/v1/admin/sales",
  "PATCH /api/v1/admin/sales/{saleId}",
  "POST /api/v1/admin/sales/{saleId}/end",
  "DELETE /api/v1/admin/sales/{saleId}",
] as const;

describe("backend API operation catalog", () => {
  it("maps all 167 canonical backend operations without duplicates", () => {
    expect(apiOperations).toHaveLength(167);
    const keys = apiOperations.map(({ method, path }) => `${method} ${path}`);
    expect(new Set(keys).size).toBe(167);
  });

  it("classifies browser and server-only operations", () => {
    expect(apiOperations.filter(({ audience }) => audience === "app")).toHaveLength(162);
    expect(apiOperations.filter(({ audience }) => audience !== "app")).toHaveLength(5);
  });

  it("also inventories concrete compatibility controllers exposed at runtime", () => {
    expect(compatibilityApiOperations).toHaveLength(19);
    expect(featureApiOperations.map(({ id }) => id)).toEqual(
      expectedFeatureOperationIds,
    );
    for (const operation of featureApiOperations) {
      expect(operation).toMatchObject({
        audience: "app",
        stability: "feature",
      });
    }
    expect(runtimeApiOperations).toHaveLength(243);
    expect(
      new Set(runtimeApiOperations.map(({ id }) => id)).size,
    ).toBe(243);
    expect(runtimeApiOperations.filter(({ audience }) => audience === "app")).toHaveLength(234);
    expect(runtimeApiOperations.filter(({ audience }) => audience !== "app")).toHaveLength(9);
    for (const operation of runtimeApiOperations) {
      expect(getApiOperation(operation.id)).toBe(operation);
    }
  });

  it("resolves and safely encodes route parameters", () => {
    const operation = getApiOperation(
      "GET /api/v1/admin/branches/{branchId}/customers/{customerId}",
    );

    expect(
      buildOperationPath(operation, {
        branchId: "branch/one",
        customerId: "customer two",
      }),
    ).toBe("/admin/branches/branch%2Fone/customers/customer%20two");
  });

  it("rejects missing or unknown path parameters", () => {
    const operation = getApiOperation("GET /api/v1/branches/{branchId}");

    expect(() => buildOperationPath(operation)).toThrow(/branchId/);
    expect(() =>
      buildOperationPath(operation, { branchId: "one", typo: "two" }),
    ).toThrow(/typo/);
  });

  it("does not expose any provider or internal route as a browser request path", () => {
    const serverOnlyOperations = runtimeApiOperations.filter(
      ({ audience }) => audience !== "app",
    );

    expect(serverOnlyOperations).toHaveLength(9);
    for (const operation of serverOnlyOperations) {
      expect(() => buildOperationPath(operation)).toThrow(/server-only/i);
    }
  });
});
