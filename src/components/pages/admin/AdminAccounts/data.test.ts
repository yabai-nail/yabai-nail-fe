import { describe, expect, it } from "vitest";

import viMessages from "../../../../../messages/vi.json";

const vi_labels = (): Record<string, string> =>
  (viMessages as { admin: { accounts: { status: Record<string, string> } } }).admin.accounts.status;
import {
  accountFixtures,
  accountRoles,
  adaptAccount,
  filterAccounts,
  paginate,
} from "./data";

describe("account list derivation", () => {
  it("filters by role and query on name/phone", () => {
    expect(filterAccounts(accountFixtures, "STAFF", "").map((a) => a.id)).toEqual(["ac3", "ac4"]);
    expect(filterAccounts(accountFixtures, "all", "0900000002").map((a) => a.id)).toEqual(["ac2"]);
  });

  it("carries the sign-in email and finds an account by it", () => {
    const withEmail = adaptAccount({ id: "a3", phone: "07", displayName: "K", role: "CUSTOMER", accountStatus: "ACTIVE", version: 1, email: "khach@gmail.com" });
    const phoneOnly = adaptAccount({ id: "a4", phone: "06", displayName: "L", role: "CUSTOMER", accountStatus: "ACTIVE", version: 1 });
    expect(withEmail.email).toBe("khach@gmail.com");
    expect(phoneOnly.email).toBeNull();
    expect(filterAccounts([withEmail, phoneOnly], "all", "gmail").map((a) => a.id)).toEqual(["a3"]);
  });

  it("lists distinct roles sorted", () => {
    expect(accountRoles(accountFixtures)).toEqual(["MANAGER", "OWNER", "STAFF"]);
  });

  it("adapts a backend account, reading accountStatus (not status)", () => {
    const row = adaptAccount({ id: "a1", phone: "09", displayName: "N", role: "STAFF", accountStatus: "ACTIVE", version: 5 });
    expect(row).toMatchObject({ id: "a1", role: "STAFF", status: "ACTIVE", version: 5 });

    expect(
      adaptAccount({ id: "a2", phone: "08", displayName: "M", role: "STAFF", accountStatus: "DISABLED", version: 1 }).status,
    ).toBe("DISABLED");
  });

  // Reads the catalogue itself. The labels left this module, but the thing worth
  // asserting did not: a status the backend can emit and the console cannot name
  // renders as a raw enum on an operator's screen.
  it("labels every status the backend can emit", () => {
    const labels = vi_labels();
    for (const code of ["ACTIVE", "INACTIVE", "DISABLED", "MERGED", "PENDING_DELETION", "DELETED"]) {
      expect(labels[code]).toBeTruthy();
    }
  });

  it("paginates and rejects invalid page size", () => {
    expect(paginate(accountFixtures, 2, 2).page).toBe(2);
    expect(() => paginate(accountFixtures, 1, 0)).toThrow(RangeError);
  });
});
