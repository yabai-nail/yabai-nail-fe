import { expect, it, vi } from "vitest";
const execute = vi.hoisted(() => vi.fn().mockResolvedValue({}));
vi.mock("../api", () => ({ executeApiOperation: execute }));
import { bookingService } from "./service";

it("uses the staff bearer explicitly for shared availability and quote endpoints", async () => {
  await bookingService.availability({ branchId: "branch", date: "2026-12-13", serviceIds: "base,addon", includeFull: "true" }, { authScope: "admin" });
  expect(execute).toHaveBeenLastCalledWith("GET /api/v1/availability", expect.objectContaining({ authScope: "admin", query: expect.objectContaining({ serviceIds: "base,addon", includeFull: "true" }) }));
  await bookingService.quote({ branchId: "branch", serviceIds: ["base", "addon"] }, undefined, { authScope: "admin" });
  expect(execute).toHaveBeenLastCalledWith("POST /api/v1/pricing/quotes", expect.objectContaining({ authScope: "admin", body: { branchId: "branch", serviceIds: ["base", "addon"] } }));
});