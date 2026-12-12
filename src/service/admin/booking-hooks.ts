"use client";

import useSWR from "swr";
import { bookingService } from "../booking/service";
import type { BookingQuoteInput } from "../booking/types";

/** Separate keys prevent a customer session sharing these staff-scoped reads. */
export function useAdminBookingAvailability(query: Readonly<Record<string, string | number | undefined>> | null) {
  return useSWR(query ? ["admin-booking-availability", query] : null,
    () => bookingService.availability(query!, { authScope: "admin" }),
    { keepPreviousData: false, shouldRetryOnError: false },
  );
}

export function useAdminBookingQuote(input: Pick<BookingQuoteInput, "branchId" | "serviceIds"> | null) {
  return useSWR(input ? ["admin-booking-quote", input] : null,
    () => bookingService.quote(input!, undefined, {
      authScope: "admin",
      // Older API deployments refuse staff quotes; the form displays its estimate.
      quietErrorCodes: ["INVALID_BOOKING_INPUT", "FORBIDDEN", "RESOURCE_NOT_FOUND", "NETWORK_ERROR", "REQUEST_FAILED"],
    }),
    { keepPreviousData: false, shouldRetryOnError: false },
  );
}