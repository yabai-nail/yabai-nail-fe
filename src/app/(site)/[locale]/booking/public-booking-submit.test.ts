import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiClientError,
  apiClient,
  type Appointment,
  type AvailabilitySlot,
  type BookingQuote,
  type CreateAppointmentResult,
} from "@/service";

import {
  appointmentCode,
  buildPublicAppointmentInput,
  chosenStartAt,
  createPublicBookingSubmitter,
  CUSTOMER_PHONE_PATTERN,
  normalisePublicContactPhone,
  slotChoice,
  type PublicBookingDraft,
  type PublicBookingGateway,
} from "./public-booking-submit";

/**
 * CreateAppointmentDto (yabai-nail-platform apps/api/src/booking/booking.dto.ts,
 * read 2026-12-10) plus the batch-2 contracts C5 `staffMode` and C7
 * `expectedTotal`. The API runs ValidationPipe with forbidNonWhitelisted, so
 * any other key is a 400.
 */
const DTO_KEYS = [
  "branchId",
  "staffId",
  "serviceIds",
  "startsAt",
  "note",
  "referenceImageUrl",
  "contactPhone",
  "contactEmail",
  "quoteToken",
  "expectedPaymentMethod",
  "staffMode",
  "expectedTotal",
];
const DTO_REQUIRED = ["branchId", "staffId", "serviceIds", "startsAt"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BRANCH = "4f6b9a52-8d0e-4c1b-9a77-2f1d3c5e7a90";
const BASE = "9b2f6c1e-3d4a-4e8b-a1c2-7d9e0f1a2b3c";
const ADDON = "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f";
const MAI = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const KEN = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const APPOINTMENT = "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9";

/** A slot exactly as GET /availability returns it (booking.service.ts `availability`). */
const slot: AvailabilitySlot = {
  startAt: "2026-12-11T05:00:00.000Z",
  endAt: "2026-12-11T06:20:00.000Z",
  staffOptions: [
    { staffId: MAI, displayName: "Mai" },
    { staffId: KEN, displayName: "Ken" },
  ],
  available: true,
  availabilityVersion: "abc123",
};

const draft = (overrides: Partial<PublicBookingDraft> = {}): PublicBookingDraft => ({
  branchId: BRANCH,
  serviceIds: [BASE, ADDON],
  slot,
  staffId: null,
  shownTotal: 7480,
  phone: "090-1234-5678",
  note: "  ",
  ...overrides,
});

const quote = (overrides: Partial<BookingQuote> = {}): BookingQuote => ({
  currency: "JPY",
  lineItems: [],
  subtotal: 7480,
  pointDiscount: 0,
  couponDiscount: 0,
  total: 7480,
  quoteToken: "q".repeat(40),
  expiresAt: "2026-12-10T10:10:00.000Z",
  ...overrides,
});

const appointmentRow = (overrides: Partial<Appointment> = {}): Appointment => ({
  id: APPOINTMENT,
  branchId: BRANCH,
  staffId: KEN,
  serviceIds: [BASE, ADDON],
  startsAt: slot.startAt,
  endsAt: slot.endAt,
  status: "PENDING_CONFIRMATION",
  total: 7480,
  branchTimeZone: "Asia/Ho_Chi_Minh",
  version: 1,
  ...overrides,
});

/** The create response exactly as create-appointment.handler.ts returns it: the row is nested. */
const createResult = (): CreateAppointmentResult => ({
  appointment: appointmentRow(),
  reservationStatus: "HELD",
  notificationStatus: "QUEUED",
  capabilities: { canConfirm: true, canResendConfirmation: true, canReschedule: true, canCancel: true },
});

const apiError = (code: string, status: number) =>
  new ApiClientError({ code, status, message: "Loi", retryable: false });

function fakeGateway(overrides: Partial<PublicBookingGateway> = {}) {
  return {
    quote: vi.fn<PublicBookingGateway["quote"]>(async () => quote()),
    create: vi.fn<PublicBookingGateway["create"]>(async () => createResult()),
    confirm: vi.fn<PublicBookingGateway["confirm"]>(async () => appointmentRow({ status: "CONFIRMED" })),
    ...overrides,
  };
}

const keys = () => {
  let next = 0;
  return () => `key-${++next}`;
};

describe("buildPublicAppointmentInput: the create body matches the API DTO (CLIENT-5)", () => {
  it("sends only DTO fields, with every required one, in the DTO's formats", () => {
    const body = buildPublicAppointmentInput(draft({ note: "Nail art please" }), quote());
    for (const key of Object.keys(body)) expect(DTO_KEYS).toContain(key);
    for (const key of DTO_REQUIRED) expect(body).toHaveProperty(key);
    expect(body).not.toHaveProperty("customer");
    expect(body.branchId).toMatch(UUID);
    expect(body.staffId).toMatch(UUID);
    for (const id of body.serviceIds) expect(id).toMatch(UUID_V4);
    expect(new Date(body.startsAt).toISOString()).toBe(body.startsAt);
    expect(body.contactPhone).toMatch(CUSTOMER_PHONE_PATTERN);
    expect(body.note).toBe("Nail art please");
    expect(body.quoteToken).toBe("q".repeat(40));
  });

  it("books the slot's first free technician in 'any technician' mode, flagged ANY (Q12, C5)", () => {
    const body = buildPublicAppointmentInput(draft({ staffId: null }), quote());
    expect(body.staffId).toBe(MAI);
    expect(body.staffMode).toBe("ANY");
    expect(body.startsAt).toBe(slot.startAt);
    expect(body.serviceIds).toEqual([BASE, ADDON]);
  });

  it("books the chosen technician with no flag when one was picked", () => {
    const body = buildPublicAppointmentInput(draft({ staffId: KEN }), quote());
    expect(body.staffId).toBe(KEN);
    expect(body).not.toHaveProperty("staffMode");
  });

  it("never sends a null technician: a slot with nobody free is refused", () => {
    expect(() =>
      buildPublicAppointmentInput(draft({ slot: { ...slot, staffOptions: [], available: false } }), quote()),
    ).toThrow(expect.objectContaining({ code: "SLOT_NO_LONGER_AVAILABLE" }));
  });

  it("guards the price with the quote SUBTOTAL, not the post-discount total (Q9, C7)", () => {
    const body = buildPublicAppointmentInput(draft(), quote({ subtotal: 7480, pointDiscount: 1000, total: 6480 }));
    expect(body.expectedTotal).toBe(7480);
  });

  it("leaves out an empty note", () => {
    expect(buildPublicAppointmentInput(draft({ note: "   " }), quote())).not.toHaveProperty("note");
  });

  it("normalises the phone the API's pattern way and never rewrites the country", () => {
    expect(normalisePublicContactPhone("090-1234-5678")).toBe("09012345678");
    expect(normalisePublicContactPhone("０９０ １２３４ ５６７８")).toBe("09012345678");
    expect(normalisePublicContactPhone("(03) 1234.5678")).toBe("0312345678");
    expect(normalisePublicContactPhone("+81 90-1234-5678")).toBe("+819012345678");
    expect(normalisePublicContactPhone("0901234567")).toBe("0901234567");
  });
});

describe("createPublicBookingSubmitter: quote, create, confirm (CLIENT-6, CLIENT-7)", () => {
  it("quotes, creates with the quote token and confirms as the signed-in customer", async () => {
    const gateway = fakeGateway();
    const booked = await createPublicBookingSubmitter(gateway, keys()).submit(draft());

    expect(gateway.quote).toHaveBeenCalledWith({ branchId: BRANCH, serviceIds: [BASE, ADDON] });
    expect(gateway.create).toHaveBeenCalledWith(
      expect.objectContaining({ quoteToken: "q".repeat(40), expectedTotal: 7480 }),
      "key-1",
    );
    expect(gateway.confirm).toHaveBeenCalledWith(APPOINTMENT, `confirm:${APPOINTMENT}`);
    expect(booked).toMatchObject({ id: APPOINTMENT, status: "CONFIRMED", branchTimeZone: "Asia/Ho_Chi_Minh" });
  });

  it("counts ALREADY_CONFIRMED as success, as the app does", async () => {
    const gateway = fakeGateway({
      confirm: vi.fn(async () => {
        throw apiError("ALREADY_CONFIRMED", 409);
      }),
    });
    const booked = await createPublicBookingSubmitter(gateway, keys()).submit(draft());
    expect(booked).toMatchObject({ id: APPOINTMENT, status: "CONFIRMED" });
  });

  it("after a failed confirm, the next press only confirms again: no second booking", async () => {
    const confirm = vi
      .fn<PublicBookingGateway["confirm"]>()
      .mockRejectedValueOnce(new ApiClientError({ message: "offline" }))
      .mockResolvedValueOnce(appointmentRow({ status: "CONFIRMED" }));
    const gateway = fakeGateway({ confirm });
    const { submit } = createPublicBookingSubmitter(gateway, keys());

    await expect(submit(draft())).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    await expect(submit(draft())).resolves.toMatchObject({ status: "CONFIRMED" });
    expect(gateway.create).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenNthCalledWith(2, APPOINTMENT, `confirm:${APPOINTMENT}`);
  });

  it("replays a create whose answer was lost with the same body and Idempotency-Key", async () => {
    const create = vi
      .fn<PublicBookingGateway["create"]>()
      .mockRejectedValueOnce(new ApiClientError({ message: "timeout" }))
      .mockResolvedValueOnce(createResult());
    const gateway = fakeGateway({ create });
    const { submit } = createPublicBookingSubmitter(gateway, keys(), () => Date.parse("2026-12-10T10:00:00.000Z"));

    await expect(submit(draft())).rejects.toBeInstanceOf(ApiClientError);
    await submit(draft());
    expect(gateway.quote).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
  });

  it("starts afresh after a refusal or a changed draft", async () => {
    const create = vi
      .fn<PublicBookingGateway["create"]>()
      .mockRejectedValueOnce(apiError("SLOT_NO_LONGER_AVAILABLE", 409))
      .mockResolvedValue(createResult());
    const gateway = fakeGateway({ create });
    const { submit } = createPublicBookingSubmitter(gateway, keys());

    await expect(submit(draft())).rejects.toMatchObject({ code: "SLOT_NO_LONGER_AVAILABLE" });
    await submit(draft({ slot: { ...slot, startAt: "2026-12-11T06:00:00.000Z" } }));
    expect(create.mock.calls[0][1]).toBe("key-1");
    expect(create.mock.calls[1][1]).toBe("key-2");
    expect(gateway.quote).toHaveBeenCalledTimes(2);
  });

  it("re-quotes once the quote has expired", async () => {
    let now = Date.parse("2026-12-10T10:00:00.000Z");
    const create = vi
      .fn<PublicBookingGateway["create"]>()
      .mockRejectedValueOnce(new ApiClientError({ message: "timeout" }))
      .mockResolvedValueOnce(createResult());
    const gateway = fakeGateway({ create });
    const { submit } = createPublicBookingSubmitter(gateway, keys(), () => now);

    await expect(submit(draft())).rejects.toBeInstanceOf(ApiClientError);
    now = Date.parse("2026-12-10T10:11:00.000Z");
    await submit(draft());
    expect(gateway.quote).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][1]).toBe("key-2");
  });

  it("books nothing when the quote is above the price shown (Q9)", async () => {
    const gateway = fakeGateway({ quote: vi.fn(async () => quote({ subtotal: 9480, total: 9480 })) });
    await expect(createPublicBookingSubmitter(gateway, keys()).submit(draft())).rejects.toMatchObject({
      code: "QUOTE_EXPIRED",
      status: 409,
      details: { total: 9480 },
    });
    expect(gateway.create).not.toHaveBeenCalled();
  });

  it("re-quotes after the API answers QUOTE_EXPIRED", async () => {
    const create = vi
      .fn<PublicBookingGateway["create"]>()
      .mockRejectedValueOnce(apiError("QUOTE_EXPIRED", 409))
      .mockResolvedValueOnce(createResult());
    const gateway = fakeGateway({ create });
    const { submit } = createPublicBookingSubmitter(gateway, keys());

    await expect(submit(draft())).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    await submit(draft());
    expect(gateway.quote).toHaveBeenCalledTimes(2);
  });

  it("books afresh when the hold expired before it was confirmed", async () => {
    const confirm = vi
      .fn<PublicBookingGateway["confirm"]>()
      .mockRejectedValueOnce(apiError("CONFIRMATION_EXPIRED", 409))
      .mockResolvedValueOnce(appointmentRow({ status: "CONFIRMED" }));
    const gateway = fakeGateway({ confirm });
    const { submit } = createPublicBookingSubmitter(gateway, keys());

    await expect(submit(draft())).rejects.toMatchObject({ code: "CONFIRMATION_EXPIRED" });
    await submit(draft());
    expect(gateway.create).toHaveBeenCalledTimes(2);
  });

  it("refuses a phone the API would refuse before calling it", async () => {
    const gateway = fakeGateway();
    await expect(createPublicBookingSubmitter(gateway, keys()).submit(draft({ phone: "12345678" }))).rejects.toMatchObject({
      code: "INVALID_BOOKING_INPUT",
    });
    expect(gateway.quote).not.toHaveBeenCalled();
  });

  it("shows the salon's YN- code, not the UUID", () => {
    expect(appointmentCode(APPOINTMENT)).toBe("YN-5E6F7A8B");
  });
});

describe("price shown vs quote: never more than shown, never a dead end (Q9, F1)", () => {
  /** The menu showed 5,000. */
  const menu = (overrides: Partial<PublicBookingDraft> = {}) => draft({ shownTotal: 5000, ...overrides });
  const quoted = (...subtotals: number[]) => {
    const fn = vi.fn<PublicBookingGateway["quote"]>();
    for (const subtotal of subtotals) fn.mockResolvedValueOnce(quote({ subtotal, total: subtotal }));
    return fn;
  };

  it("menu 5000, quote 5500: the first press books nothing and shows 5500; the second books at 5500", async () => {
    const create = vi.fn<PublicBookingGateway["create"]>(async () => createResult());
    const booking = createPublicBookingSubmitter(fakeGateway({ quote: quoted(5500, 5500), create }), keys());

    await expect(booking.submit(menu())).rejects.toMatchObject({ code: "QUOTE_EXPIRED", details: { total: 5500 } });
    expect(create).not.toHaveBeenCalled();
    expect(booking.repricedTotal(menu())).toBe(5500);

    // The page still passes the menu's 5000: the price now on screen is 5500.
    await booking.submit(menu());
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ expectedTotal: 5500 });
    expect(booking.repricedTotal(menu())).toBeNull();
  });

  it("menu 5000, quote 4500: the first press books at 4500", async () => {
    const create = vi.fn<PublicBookingGateway["create"]>(async () => createResult());
    await createPublicBookingSubmitter(fakeGateway({ quote: quoted(4500), create }), keys()).submit(menu());
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ expectedTotal: 4500 });
  });

  it("a server 409 QUOTE_EXPIRED with details.total 6000: the next press uses 6000", async () => {
    const create = vi
      .fn<PublicBookingGateway["create"]>()
      .mockRejectedValueOnce(
        new ApiClientError({ code: "QUOTE_EXPIRED", status: 409, message: "Bao gia da het han.", details: { total: 6000 } }),
      )
      .mockResolvedValueOnce(createResult());
    const gateway = fakeGateway({ quote: quoted(5000, 6000), create });
    const booking = createPublicBookingSubmitter(gateway, keys());

    await expect(booking.submit(menu())).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(booking.repricedTotal(menu())).toBe(6000);
    await booking.submit(menu());
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0]).toMatchObject({ expectedTotal: 6000 });
  });

  it("a changed draft after a refusal drops the new price", async () => {
    const gateway = fakeGateway({ quote: quoted(5500, 5500) });
    const booking = createPublicBookingSubmitter(gateway, keys());
    const otherSlot = menu({ slot: { ...slot, startAt: "2026-12-11T06:00:00.000Z" } });

    await expect(booking.submit(menu())).rejects.toMatchObject({ code: "QUOTE_EXPIRED", details: { total: 5500 } });
    expect(booking.repricedTotal(menu())).toBe(5500);
    expect(booking.repricedTotal(otherSlot)).toBeNull();
    expect(booking.repricedTotal(menu({ staffId: KEN }))).toBeNull();
    expect(booking.repricedTotal(menu({ serviceIds: [BASE] }))).toBeNull();

    // Another slot is judged against its own shown price, 5000, so 5500 is refused again.
    await expect(booking.submit(otherSlot)).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(gateway.create).not.toHaveBeenCalled();
    expect(booking.repricedTotal(menu())).toBeNull();
  });
});

describe("chosenStartAt: a picked slot belongs to the query it was picked from (CLIENT-52)", () => {
  const anyone = { branchId: BRANCH, serviceIds: `${BASE},${ADDON}`, date: "2026-12-11" };

  it("keeps the slot while the page asks the same availability", () => {
    const pick = slotChoice(anyone, slot.startAt);
    expect(chosenStartAt(pick, { ...anyone })).toBe(slot.startAt);
  });

  it("drops it when the technician, the date or the add-ons change", () => {
    const pick = slotChoice(anyone, slot.startAt);
    expect(chosenStartAt(pick, { ...anyone, staffId: KEN })).toBeNull();
    expect(chosenStartAt(slotChoice({ ...anyone, staffId: KEN }, slot.startAt), { ...anyone, staffId: MAI })).toBeNull();
    expect(chosenStartAt(pick, { ...anyone, date: "2026-12-12" })).toBeNull();
    expect(chosenStartAt(pick, { ...anyone, serviceIds: BASE })).toBeNull();
    expect(chosenStartAt(pick, null)).toBeNull();
    expect(chosenStartAt(null, anyone)).toBeNull();
  });
});

describe("the booking on the wire, through bookingService (CLIENT-5, CLIENT-6, CLIENT-7)", () => {
  const originalAdapter = apiClient.defaults.adapter;
  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  const envelope = (config: InternalAxiosRequestConfig, status: number, data: unknown) => ({
    config,
    data: { data, meta: { requestId: "request-1", serverTime: "2026-12-10T10:00:00.000Z" } },
    headers: {},
    status,
    statusText: "OK",
  });

  it("posts the DTO body, reads the nested create response and confirms with a replay-safe key", async () => {
    const calls: Array<{ method?: string; url?: string; key: unknown; body: unknown }> = [];
    const adapter: AxiosAdapter = async (config) => {
      const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data;
      calls.push({ method: config.method, url: config.url, key: config.headers.get("Idempotency-Key"), body });
      if (config.url?.endsWith("/pricing/quotes")) return envelope(config, 201, quote());
      if (config.url?.endsWith(`/appointments/${APPOINTMENT}/confirmation`)) {
        return envelope(config, 201, appointmentRow({ status: "CONFIRMED" }));
      }
      if (config.url?.endsWith("/appointments")) return envelope(config, 201, createResult());
      throw new Error(`unexpected ${config.url}`);
    };
    apiClient.defaults.adapter = adapter;

    const booked = await createPublicBookingSubmitter().submit(draft({ staffId: null }));

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "post /pricing/quotes",
      "post /appointments",
      `post /appointments/${APPOINTMENT}/confirmation`,
    ]);
    expect(calls[1].body).toEqual({
      branchId: BRANCH,
      staffId: MAI,
      staffMode: "ANY",
      serviceIds: [BASE, ADDON],
      startsAt: slot.startAt,
      contactPhone: "09012345678",
      quoteToken: "q".repeat(40),
      expectedTotal: 7480,
    });
    expect(calls[1].key).toEqual(expect.any(String));
    expect(calls[2].key).toBe(`confirm:${APPOINTMENT}`);
    expect(calls[2].body).toEqual({});
    // The technician is the one the API assigned, not the one sent (C5).
    expect(booked).toMatchObject({ id: APPOINTMENT, staffId: KEN, status: "CONFIRMED", startsAt: slot.startAt });
  });

  it("treats the API's 409 ALREADY_CONFIRMED on confirm as a booked appointment", async () => {
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.endsWith("/pricing/quotes")) return envelope(config, 201, quote());
      if (config.url?.endsWith("/confirmation")) {
        throw new AxiosError("Conflict", "ERR_BAD_REQUEST", config, undefined, {
          config,
          data: { error: { code: "ALREADY_CONFIRMED", message: "Lich hen da duoc xac nhan." } },
          headers: {},
          status: 409,
          statusText: "Conflict",
        });
      }
      return envelope(config, 201, createResult());
    };

    await expect(createPublicBookingSubmitter().submit(draft())).resolves.toMatchObject({
      id: APPOINTMENT,
      status: "CONFIRMED",
    });
  });
});
