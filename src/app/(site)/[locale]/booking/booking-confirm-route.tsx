"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  ApiClientError,
  useAvailability,
  useBranch,
  useBranchEligibleStaff,
  useBranchService,
  useBranchServiceAddons,
} from "@/service";

import {
  ButtonLink,
  DataText,
  EmptyState,
  ErrorState,
  LoadingText,
  PageHead,
  PriceTag,
  SITE_RICH_TAGS,
  SiteButton,
  SiteSection,
  SiteWrap,
} from "@/components/site";
import { pickLocalized, toSiteService } from "@/components/site/data";
import { formatDateTime, formatTime } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import { addBookingDays, BOOKING_WINDOW_DAYS, bookingCalendarDate } from "./booking-date";
import { availabilityErrorText, bookingErrorText } from "./booking-error-text";
import { PublicServiceAddonPicker } from "./PublicServiceAddonPicker";
import {
  summarisePublicAddonSelection,
  togglePublicAddonSelection,
} from "./public-booking-addons";
import {
  appointmentCode,
  chosenStartAt,
  createPublicBookingSubmitter,
  slotChoice,
  type SlotChoice,
} from "./public-booking-submit";

const BookingConfirmRoute = () => {
  const t = useTranslations("site.booking");
  const locale = useSiteLocale();
  const params = useSearchParams();
  const branchId = params.get("branchId");
  const serviceId = params.get("serviceId");

  const { data: branch } = useBranch(branchId);
  const {
    data: service,
    isLoading: loadingService,
    error: serviceError,
    mutate: refreshService,
  } = useBranchService(branchId, serviceId);
  const {
    data: addonConfiguration,
    isLoading: loadingAddons,
    error: addonsError,
    mutate: refreshAddons,
  } = useBranchServiceAddons(branchId, serviceId);

  const [date, setDate] = useState("");
  const [minimumDate, setMinimumDate] = useState("");
  const [maximumDate, setMaximumDate] = useState("");
  const customerChangedDate = useRef(false);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [selectedOptionIds, setSelectedOptionIds] = useState<ReadonlyArray<string>>([]);
  // The picked slot, tied to the availability query it was picked from: a new
  // technician, date or add-on set drops it (CLIENT-52).
  const [slotPick, setSlotPick] = useState<SlotChoice | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<
    null | { code: string; startsAt: string; timeZone: string | null; total?: number }
  >(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // One submitter per page: it remembers a half-finished booking so a retry
  // replays it, and the new price a refused press revealed (Q9).
  const [booking] = useState(() => createPublicBookingSubmitter());

  const addonGroups = useMemo(
    () => addonConfiguration?.groups ?? [],
    [addonConfiguration?.groups],
  );
  const addonSelection = useMemo(
    () => summarisePublicAddonSelection(addonGroups, selectedOptionIds),
    [addonGroups, selectedOptionIds],
  );
  const bookingServiceIds = useMemo(
    () => (serviceId ? [serviceId, ...addonSelection.selectedServiceIds] : []),
    [serviceId, addonSelection.selectedServiceIds],
  );
  const serviceIdsQuery = bookingServiceIds.join(",");
  const addonSelectionComplete =
    !loadingAddons && !addonsError && addonConfiguration !== undefined && addonSelection.complete;
  const {
    data: staffList,
    isLoading: loadingStaff,
    error: staffError,
    mutate: refreshStaff,
  } = useBranchEligibleStaff(
    addonSelectionComplete ? branchId : null,
    serviceIdsQuery ? { serviceIds: serviceIdsQuery } : undefined,
  );

  useEffect(() => {
    let timer: number;
    let previousDay = "";
    const updateCalendar = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const today = bookingCalendarDate(now, branch?.timezone);
      if (today !== previousDay) {
        previousDay = today;
        setMinimumDate(today);
        setMaximumDate(addBookingDays(today, BOOKING_WINDOW_DAYS));
        setDate((current) =>
          !customerChangedDate.current || !current || current < today ? today : current,
        );
      }
      // Check at minute boundaries so midnight is observed in the branch's zone.
      timer = window.setTimeout(updateCalendar, 60_000 - (now.getTime() % 60_000));
    };
    timer = window.setTimeout(updateCalendar, 0);
    document.addEventListener("visibilitychange", updateCalendar);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", updateCalendar);
    };
  }, [branch?.timezone]);

  const availabilityQuery = useMemo(() => {
    if (!branchId || !serviceId || !date || !addonSelectionComplete) return null;
    const query: Record<string, string> = { branchId, serviceIds: serviceIdsQuery, date };
    if (staffId) query.staffId = staffId;
    return query;
  }, [branchId, serviceId, date, staffId, serviceIdsQuery, addonSelectionComplete]);
  const {
    data: availability,
    isLoading: loadingSlots,
    error: slotsError,
    mutate: refreshSlots,
  } = useAvailability(availabilityQuery);
  const slots = availability?.slots ?? [];
  // Slot times are shown in the zone the API built them in (QUESTION-CLIENT-13).
  const slotTimeZone = availability?.branchTimeZone ?? branch?.timezone ?? null;
  const selectedSlot = chosenStartAt(slotPick, availabilityQuery);

  // The menu's sale object, so this step shows the price the menu showed (CLIENT-8).
  const sale = service ? (toSiteService(service, locale)?.sale ?? null) : null;
  const onSale = service && sale && sale.price < service.price ? sale : null;
  const shownTotal = service
    ? (onSale ? onSale.price : service.price) + addonSelection.addedPrice
    : 0;

  // Missing route params → send the customer back to step 1 with a note.
  if (!branchId || !serviceId) {
    return (
      <main id="main" className="flex-1">
        <PageHead title={t("stepTwo.missingTitle")} />
        <SiteSection className="pt-0">
          <EmptyState
            title={t("stepTwo.missingService")}
            action={{ href: "/booking/services", label: t("stepTwo.missingAction") }}
          />
        </SiteSection>
      </main>
    );
  }

  if (confirmation) {
    const when = formatDateTime(confirmation.startsAt, locale, confirmation.timeZone);
    return (
      <main id="main" className="flex-1">
        <PageHead
          eyebrow={t("confirmation.eyebrow")}
          title={t.rich("confirmation.title", SITE_RICH_TAGS)}
          lead={
            <p className="t-body">
              {t.rich("confirmation.lead", {
                branch: branch?.name ?? "YABAI",
                name: () => <DataText text={branch?.name ?? "YABAI"} />,
              })}
            </p>
          }
        />
        <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
          <div className="measure">
            <p className="site-rule-bottom t-body py-6 font-medium">{when}</p>
            {confirmation.total != null ? (
              <p className="site-rule-bottom py-6"><PriceTag price={confirmation.total} /></p>
            ) : null}
            <p className="site-rule-bottom t-small break-words py-6 text-muted">
              {t("confirmation.bookingNumber", { id: confirmation.code })}
            </p>
            <ButtonLink href="/" variant="secondary" block className="mt-8">
              {t("confirmation.home")}
            </ButtonLink>
          </div>
        </SiteWrap>
      </main>
    );
  }

  if (!service) {
    return (
      <main id="main" className="flex-1">
        <PageHead eyebrow={t("stepTwo.step")} title={t.rich("stepTwo.title", SITE_RICH_TAGS)} />
        <SiteSection className="pt-0" busy={loadingService}>
          {loadingService ? (
            <p role="status" className="t-body">{t("stepOne.loading")}</p>
          ) : (
            <ErrorState
              title={t(serviceError ? "stepOne.loadError" : "errors.serviceUnavailable")}
              onRetry={() => void refreshService()}
            />
          )}
        </SiteSection>
      </main>
    );
  }

  const draft = { branchId, serviceIds: bookingServiceIds, staffId, shownTotal, phone, note };
  const chosenSlot = booking.heldSlot(draft, selectedSlot)
    ?? slots.find((slot) => slot.startAt === selectedSlot && slot.available);
  const repricedTotal = chosenSlot ? booking.repricedTotal({ ...draft, slot: chosenSlot }) : null;
  const canSubmit =
    Boolean(chosenSlot) &&
    addonSelectionComplete &&
    name.trim().length >= 2 &&
    phone.trim().length >= 8 &&
    !submitting;

  const submit = async () => {
    if (!canSubmit || !chosenSlot) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const booked = await booking.submit({ ...draft, slot: chosenSlot });
      setConfirmation({
        code: appointmentCode(booked.id),
        startsAt: booked.startsAt,
        total: booked.total,
        timeZone: booked.branchTimeZone ?? slotTimeZone,
      });
    } catch (error) {
      setSubmitError(bookingErrorText(error, t));
      // The new price is now on screen (repricedTotal) and the menu is re-read for
      // other drafts; a refused slot is re-read.
      if (error instanceof ApiClientError && error.code === "QUOTE_EXPIRED") {
        void refreshService();
        void refreshAddons();
      }
      if (error instanceof ApiClientError && (error.status === 409 || error.status === 422)) {
        void refreshSlots();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main id="main" className="flex-1">
      <PageHead eyebrow={t("stepTwo.step")} title={t.rich("stepTwo.title", SITE_RICH_TAGS)} />
      <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
        {/* Chosen service */}
        <section aria-label={t("stepTwo.chosenService")} className="site-panel rounded-[2px]">
          <p className="t-label text-muted">
            <DataText text={branch?.name ?? t("stepTwo.branchFallback")} />
          </p>
          <div className="mt-3 flex flex-col items-start justify-between gap-4 sm:flex-row">
            <h2 className="t-name min-w-0">
              <DataText
                text={
                  (service &&
                    pickLocalized(locale, {
                      ja: [service.nameJa, service.name, service.localizedName],
                      vi: [service.localizedName, service.name, service.nameJa],
                    })) ??
                  t("stepTwo.serviceFallback")
                }
              />
            </h2>
            {service ? (
              <div className="ml-auto shrink-0 text-right">
                <p className="whitespace-nowrap">
                  {repricedTotal !== null ? (
                    <PriceTag price={repricedTotal} />
                  ) : (
                    <PriceTag
                      price={service.price + addonSelection.addedPrice}
                      sale={
                        onSale
                          ? { price: onSale.price + addonSelection.addedPrice, endsAt: onSale.endsAt }
                          : null
                      }
                    />
                  )}
                </p>
                <p className="t-small whitespace-nowrap text-muted">
                  {t("stepTwo.duration", { minutes: service.durationMinutes + addonSelection.addedMinutes })}
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {loadingAddons ? (
          <p className="t-body mt-6 text-muted">{t("stepTwo.loadingAddons")}</p>
        ) : addonsError ? (
          <ErrorState title={t("stepTwo.addonsError")} onRetry={() => void refreshAddons()} />
        ) : (
          <PublicServiceAddonPicker
            groups={addonGroups}
            selectedOptionIds={selectedOptionIds}
            disabled={submitting}
            onToggle={(groupCode, optionId) => {
              const next = togglePublicAddonSelection(addonGroups, groupCode, optionId, selectedOptionIds);
              if (next === selectedOptionIds) return;
              setSelectedOptionIds(next);
              setStaffId(null);
              setSlotPick(null);
            }}
          />
        )}

        {/* Staff picker */}
        <section aria-label={t("stepTwo.staffLabel")} className="mt-8">
          <h2 className="t-name">{t("stepTwo.staffHeading")}</h2>
          {loadingStaff ? (
            <p role="status" className="t-body mt-4 text-muted"><LoadingText /></p>
          ) : staffError ? (
            <ErrorState
              title={t.has("stepTwo.staffError") ? t("stepTwo.staffError") : t("errors.network")}
              onRetry={() => void refreshStaff()}
            />
          ) : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              aria-pressed={staffId === null}
              onClick={() => {
                setStaffId(null);
                setSlotPick(null);
              }}
              className={`site-chip justify-center px-4 py-2 ${
                staffId === null
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-[var(--site-rule)] text-foreground"
              }`}
            >
              {t("stepTwo.anyStaff")}
            </button>
            {(staffList?.items ?? []).map((staff) => (
              <button
                type="button"
                key={staff.id}
                disabled={submitting}
                aria-pressed={staffId === staff.id}
                onClick={() => {
                  setStaffId(staff.id);
                  setSlotPick(null);
                }}
                className={`site-chip justify-center px-4 py-2 ${
                  staffId === staff.id
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-[var(--site-rule)] text-foreground"
                }`}
              >
                <DataText text={staff.displayName} />
              </button>
            ))}
          </div>
        </section>

        {/* Date + slots */}
        <section aria-label={t("stepTwo.timeLabel")} className="mt-8">
          <h2 className="t-name">{t("stepTwo.timeHeading")}</h2>
          <label className="mt-4 flex max-w-full flex-col items-start gap-2">
            <span className="t-label">{t("stepTwo.date")}</span>
            <input
              type="date"
              disabled={submitting}
              value={date}
              min={minimumDate || undefined}
              max={maximumDate || undefined}
              onChange={(event) => {
                customerChangedDate.current = true;
                setDate(event.target.value);
                setSlotPick(null);
              }}
              className="t-body min-h-12 max-w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
            />
          </label>
          <div className="mt-4">
            {!addonSelectionComplete ? (
              <p className="t-body text-foreground">
                {t("stepTwo.finishAddonsFirst")}
              </p>
            ) : loadingSlots ? (
              <p className="t-body text-foreground">{t("stepTwo.loadingSlots")}</p>
            ) : slotsError ? (
              <div role="alert">
                <p className="t-body text-danger">{availabilityErrorText(slotsError, t)}</p>
                <SiteButton
                  type="button"
                  variant="secondary"
                  onClick={() => void refreshSlots()}
                  className="mt-4"
                >
                  {t("stepTwo.retry")}
                </SiteButton>
              </div>
            ) : slots.length === 0 ? (
              <p className="t-body text-foreground">{t("stepTwo.noSlots")}</p>
            ) : (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {slots.map((slot) => {
                  const label = formatTime(slot.startAt, slotTimeZone);
                  const disabled = !slot.available;
                  const selected = selectedSlot === slot.startAt;
                  return (
                    <li key={slot.startAt}>
                      <button
                        type="button"
                        disabled={submitting || disabled}
                        aria-pressed={selected}
                        onClick={() => setSlotPick(slotChoice(availabilityQuery, slot.startAt))}
                        className={`site-chip w-full justify-center px-3 py-2 tabular-nums ${
                          selected
                            ? "border-accent bg-accent text-accent-foreground"
                            : disabled
                              ? "cursor-not-allowed border-[var(--site-rule)] text-muted line-through"
                              : "border-[var(--site-rule)] text-foreground"
                        }`}
                      >
                        {label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Contact + confirm */}
        <section aria-label={t("stepTwo.contactLabel")} className="site-panel mt-8">
          <h2 className="t-name">{t("stepTwo.contactHeading")}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-2">
              <span className="t-label text-foreground">{t("stepTwo.name")}</span>
              <input
                type="text"
                disabled={submitting}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("stepTwo.namePlaceholder")}
                className="t-body min-h-12 w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="t-label text-foreground">{t("stepTwo.phone")}</span>
              <input
                type="tel"
                disabled={submitting}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder={t("stepTwo.phonePlaceholder")}
                className="t-body min-h-12 w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
              />
            </label>
          </div>
          <label className="mt-4 flex flex-col gap-2">
            <span className="t-label text-foreground">{t("stepTwo.note")}</span>
            <textarea
              disabled={submitting}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              placeholder={t("stepTwo.notePlaceholder")}
              className="t-body min-h-12 w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
            />
          </label>

          {submitError ? (
            <p className="t-body mt-4 text-danger" role="alert">{submitError}</p>
          ) : null}

          <SiteButton
            type="button"
            disabled={!canSubmit}
            onClick={submit}
            className={`mt-6 w-full ${
              canSubmit
                ? "bg-accent text-accent-foreground"
                : "cursor-not-allowed bg-border text-muted"
            }`}
          >
            {submitting ? t("stepTwo.sending") : t("stepTwo.submit")}
          </SiteButton>
        </section>
      </SiteWrap>
    </main>
  );
};

export default BookingConfirmRoute;
