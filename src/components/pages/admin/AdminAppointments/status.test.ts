import { describe, expect, it } from "vitest";

import type { AppointmentLifecycleAction } from "./data";
import {
  appointmentStatusLabel,
  appointmentStatusTone,
  isCancellable,
  isReassignable,
  isReschedulable,
  isStaleAppointmentRefusal,
  lifecycleActionsFor,
  normalizeAppointmentStatus,
  splitLifecycleActions,
} from "./status";

import type { Translator } from "@/i18n/config";

/**
 * Echoes the key with its interpolations appended, so the assertions below name the key and
 * the values passed into it rather than the Vietnamese the catalogue happens to hold.
 */
const t = Object.assign(
  (key: string, values?: Record<string, string | number>) =>
    values
      ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(",")})`
      : key,
  { has: () => true },
) as unknown as Translator;


describe("appointment status mapping", () => {
  // The bug: substring tests folded these three into "confirmed", so a finished
  // appointment showed on the calendar as still upcoming.
  it.each([
    ["COMPLETED", "completed"],
    ["IN_SERVICE", "in_service"],
    ["NO_SHOW", "no_show"],
    ["CHECKED_IN", "checked_in"],
    ["AWAITING_PAYMENT", "awaiting_payment"],
    ["CONFIRMED", "confirmed"],
    // CLIENT-28: an expired hold used to fall through to pending.
    ["EXPIRED", "expired"],
  ])("maps %s to its own display status, not to confirmed", (server, display) => {
    expect(normalizeAppointmentStatus(server)).toBe(display);
    // Round trip: the display status resolves back to the server enum the shared
    // catalogue is keyed by, so every screen names this status the same way.
    expect(appointmentStatusLabel(normalizeAppointmentStatus(server), t)).toBe(server);
  });

  it("still recognises every cancellation variant the API can send", () => {
    expect(normalizeAppointmentStatus("CANCELLED_BY_SALON")).toBe("cancelled");
    expect(normalizeAppointmentStatus("CANCELLED_BY_CUSTOMER")).toBe("cancelled");
    expect(appointmentStatusLabel("cancelled", t)).toBe("CANCELLED");
  });

  it("falls back to pending for a status it has never seen", () => {
    expect(normalizeAppointmentStatus("SOMETHING_NEW")).toBe("pending");
  });
});

describe("splitLifecycleActions", () => {
  // The three sets the BE actually sends today, keyed by the status that
  // produces them (see LIFECYCLE_BY_STATUS in component.tsx).
  const REAL_SETS: ReadonlyArray<ReadonlyArray<AppointmentLifecycleAction>> = [
    ["check-in", "no-show"],
    ["service-start", "no-show"],
    ["service-complete"],
  ];

  const EVERY_ACTION: ReadonlyArray<AppointmentLifecycleAction> = [
    "check-in",
    "service-start",
    "service-complete",
    "no-show",
  ];

  it.each(REAL_SETS)("puts %s into exactly one group, losing nothing", (...actions) => {
    const { steps, exceptions } = splitLifecycleActions(actions);
    // Every action lands somewhere, and nowhere twice: a dropped action hides a
    // transition the admin needs, a duplicated one renders the same button twice.
    expect([...steps, ...exceptions].toSorted()).toEqual([...actions].toSorted());
  });

  it("keeps the order the backend sent within each group", () => {
    const { steps } = splitLifecycleActions([
      "service-complete",
      "check-in",
      "no-show",
      "service-start",
    ]);
    expect(steps).toEqual(["service-complete", "check-in", "service-start"]);
  });

  it("treats no-show as the only exception, every other action as a step", () => {
    const { steps, exceptions } = splitLifecycleActions(EVERY_ACTION);
    expect(exceptions).toEqual(["no-show"]);
    expect(steps).toEqual(["check-in", "service-start", "service-complete"]);
  });

  it("returns two empty groups for a terminal status", () => {
    expect(splitLifecycleActions([])).toEqual({ steps: [], exceptions: [] });
  });
});

describe("appointmentStatusTone", () => {
  // "border-l-admin-warning" and "bg-admin-warning/10" both name admin-warning.
  const tokenOf = (className: string) =>
    className.replace(/^(border-l-|bg-)/, "").replace(/\/\d+$/, "");

  const STATUSES = Object.keys(appointmentStatusTone) as ReadonlyArray<
    keyof typeof appointmentStatusTone
  >;

  it("covers every status the calendar can render", () => {
    // A missing entry renders a pill with no left border and no tint, which
    // reads as "some status we don't have a colour for" rather than as itself.
    expect(Object.keys(appointmentStatusTone).toSorted()).toEqual(
      [...STATUSES].toSorted(),
    );
  });

  it.each(STATUSES)("dresses %s's bar, tint and dot from one token", (status) => {
    const { bar, tint, dot } = appointmentStatusTone[status];
    // Catches the copy-paste where a bar says warning and its dot says success:
    // the pill would then carry two different colours for one status.
    expect([tokenOf(tint), tokenOf(dot)]).toEqual([tokenOf(bar), tokenOf(bar)]);
  });

  it("shares a colour only between statuses that mean the same thing", () => {
    const byToken = new Map<string, string[]>();
    for (const status of STATUSES) {
      const token = tokenOf(appointmentStatusTone[status].bar);
      byToken.set(token, [...(byToken.get(token) ?? []), status]);
    }
    const shared = [...byToken.values()]
      .filter((group) => group.length > 1)
      .map((group) => group.toSorted())
      .toSorted((left, right) => left[0].localeCompare(right[0]));

    // Only two groups may share: "waiting on the salon", and "the visit never
    // happened" (cancelled, expired hold, no-show). Any other group means we ran
    // out of colours somewhere and quietly made two different states look alike.
    expect(shared).toEqual([
      ["awaiting_payment", "pending"],
      ["cancelled", "expired", "no_show"],
    ]);
  });

  it("keeps the CVD-unsafe danger token off the calendar", () => {
    // #d1113f sits ΔE 3.9 from the accent pink at #d8145b — the palette
    // validator rates that as the same colour, for every kind of vision.
    const tokens = STATUSES.map((status) =>
      tokenOf(appointmentStatusTone[status].bar),
    );
    expect(tokens).not.toContain("admin-danger");
  });
});

describe("isReassignable", () => {
  it.each(["PENDING_CONFIRMATION", "CONFIRMED", "CHECKED_IN", "IN_SERVICE", "AWAITING_PAYMENT"])("offers reassign for %s", (server) => {
    expect(isReassignable(normalizeAppointmentStatus(server), server)).toBe(true);
  });
  it.each(["COMPLETED", "NO_SHOW", "EXPIRED", "CANCELLED_BY_SALON", "CANCELLED_BY_CUSTOMER"])("hides reassign for %s, which the API refuses", (server) => {
    expect(isReassignable(normalizeAppointmentStatus(server), server)).toBe(false);
  });
  it("reads a local row without a server status from its display status", () => {
    expect(isReassignable("confirmed")).toBe(true);
    expect(isReassignable("cancelled")).toBe(false);
    expect(isReassignable("expired")).toBe(false);
  });
});

describe("actions the API allows for each status (CLIENT-29)", () => {
  const startsAt = "2026-12-10T01:00:00.000Z";
  const at = (minutesAfterStart: number) => new Date(Date.parse(startsAt) + minutesAfterStart * 60_000);

  it("offers no-show on a confirmed booking only from 20 minutes after its start", () => {
    expect(lifecycleActionsFor("CONFIRMED", startsAt, at(19))).toEqual(["check-in"]);
    expect(lifecycleActionsFor("CONFIRMED", startsAt, at(20))).toEqual(["check-in", "no-show"]);
    expect(lifecycleActionsFor("CONFIRMED", undefined, at(60))).toEqual(["check-in"]);
  });

  it("never offers no-show once the customer has checked in", () => {
    expect(lifecycleActionsFor("CHECKED_IN", startsAt, at(60))).toEqual(["service-start"]);
    expect(lifecycleActionsFor("IN_SERVICE", startsAt, at(60))).toEqual(["service-complete"]);
  });

  it.each(["PENDING_CONFIRMATION", "AWAITING_PAYMENT", "COMPLETED", "NO_SHOW", "EXPIRED", "CANCELLED_BY_SALON", undefined])("offers no lifecycle step for %s", (status) => {
    expect(lifecycleActionsFor(status, startsAt, at(60))).toEqual([]);
  });

  it.each([
    ["PENDING_CONFIRMATION", true, true],
    ["CONFIRMED", true, true],
    ["CHECKED_IN", true, false],
    ["IN_SERVICE", false, false],
    ["AWAITING_PAYMENT", false, false],
    ["COMPLETED", false, false],
    ["NO_SHOW", false, false],
    ["EXPIRED", false, false],
    ["CANCELLED_BY_CUSTOMER", false, false],
  ])("%s: cancel %s, reschedule %s", (status, cancel, reschedule) => {
    expect(isCancellable(status)).toBe(cancel);
    expect(isReschedulable(status)).toBe(reschedule);
  });
});

describe("isStaleAppointmentRefusal (CLIENT-32)", () => {
  it("treats a 409 or 412 as a changed appointment to reload", () => {
    expect(isStaleAppointmentRefusal({ status: 409 })).toBe(true);
    expect(isStaleAppointmentRefusal({ status: 412 })).toBe(true);
    expect(isStaleAppointmentRefusal({ status: 422 })).toBe(false);
    expect(isStaleAppointmentRefusal(new Error("timeout"))).toBe(false);
    expect(isStaleAppointmentRefusal(null)).toBe(false);
  });
});
