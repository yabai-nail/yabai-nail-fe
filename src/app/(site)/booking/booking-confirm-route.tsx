"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  bookingService,
  useAvailability,
  useBranch,
  useBranchEligibleStaff,
  useBranchService,
  useBranchServiceAddons,
} from "@/service";

import { ButtonLink, DataText, EmptyState, PageHead, SiteButton, SiteSection, SiteWrap } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";

import { bookingCalendarDate } from "./booking-date";
import { PublicServiceAddonPicker } from "./PublicServiceAddonPicker";
import {
  buildPublicAppointmentInput,
  summarisePublicAddonSelection,
  togglePublicAddonSelection,
} from "./public-booking-addons";

const BookingConfirmRoute = () => {
  const params = useSearchParams();
  const branchId = params.get("branchId");
  const serviceId = params.get("serviceId");

  const { data: branch } = useBranch(branchId);
  const { data: service } = useBranchService(branchId, serviceId);
  const {
    data: addonConfiguration,
    isLoading: loadingAddons,
    error: addonsError,
  } = useBranchServiceAddons(branchId, serviceId);

  const [date, setDate] = useState("");
  const [minimumDate, setMinimumDate] = useState("");
  const customerChangedDate = useRef(false);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [selectedOptionIds, setSelectedOptionIds] = useState<ReadonlyArray<string>>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<null | { id: string; startsAt: string }>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
  const { data: staffList } = useBranchEligibleStaff(
    addonSelectionComplete ? branchId : null,
    serviceIdsQuery ? { serviceIds: serviceIdsQuery } : undefined,
  );

  useEffect(() => {
    // Defer until after hydration so the server's timezone can never become the
    // browser default. Re-run when branch data supplies the business timezone.
    const timer = window.setTimeout(() => {
      const today = bookingCalendarDate(new Date(), branch?.timezone);
      setMinimumDate(today);
      setDate((current) =>
        !customerChangedDate.current || !current || current < today ? today : current,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [branch?.timezone]);

  const availabilityQuery = useMemo(() => {
    if (!branchId || !serviceId || !date || !addonSelectionComplete) return null;
    const query: Record<string, string> = { branchId, serviceIds: serviceIdsQuery, date };
    if (staffId) query.staffId = staffId;
    return query;
  }, [branchId, serviceId, date, staffId, serviceIdsQuery, addonSelectionComplete]);
  const { data: availability, isLoading: loadingSlots } = useAvailability(availabilityQuery);
  const slots = availability?.slots ?? [];

  // Missing route params → send the customer back to step 1 with a note.
  if (!branchId || !serviceId) {
    return (
      <main id="main" className="flex-1">
        <PageHead title="Đặt lịch" />
        <SiteSection className="pt-0">
          <EmptyState
            title="Vui lòng chọn dịch vụ trước khi tiếp tục."
            action={{ href: "/booking/services", label: "Đặt lịch" }}
          />
        </SiteSection>
      </main>
    );
  }

  if (confirmation) {
    const when = new Date(confirmation.startsAt).toLocaleString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (
      <main id="main" className="flex-1">
        <PageHead
          eyebrow="Đặt lịch thành công"
          title="Cảm ơn bạn!"
          lead={
            <p className="t-body">
              Lịch hẹn của bạn tại <DataText text={branch?.name ?? "YABAI"} /> đã được ghi nhận. Chúng tôi sẽ liên hệ
              xác nhận trước giờ hẹn.
            </p>
          }
        />
        <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
          <div className="measure">
            <p className="site-rule-bottom t-body py-6 font-medium">{when}</p>
            <p className="site-rule-bottom t-small break-words py-6 text-muted">Mã lịch hẹn: {confirmation.id}</p>
            <ButtonLink href="/" variant="secondary" block className="mt-8">
              Về trang chủ
            </ButtonLink>
          </div>
        </SiteWrap>
      </main>
    );
  }

  const canSubmit =
    Boolean(selectedSlot) &&
    addonSelectionComplete &&
    name.trim().length >= 2 &&
    phone.trim().length >= 8 &&
    !submitting;

  const submit = async () => {
    if (!canSubmit || !selectedSlot) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const appointment = await bookingService.createAppointment(
        buildPublicAppointmentInput(serviceId, addonSelection.selectedServiceIds, {
          branchId,
          staffId: staffId ?? null,
          startsAt: selectedSlot,
          note: note.trim() || undefined,
          customer: {
            displayName: name.trim(),
            phone: phone.trim(),
          },
        }),
      );
      setConfirmation({ id: appointment.id, startsAt: appointment.startsAt });
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : "Không thể tạo lịch hẹn. Vui lòng thử lại.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main id="main" className="flex-1">
      <PageHead eyebrow="Bước 2 trên 2" title="Chọn kỹ thuật viên và thời gian" />
      <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
        {/* Chosen service */}
        <section aria-label="Dịch vụ đã chọn" className="site-panel rounded-[2px]">
          <p className="t-label text-muted">
            <DataText text={branch?.name ?? "Chi nhánh"} />
          </p>
          <div className="mt-3 flex flex-col items-start justify-between gap-4 sm:flex-row">
            <h2 className="t-name min-w-0">
              <DataText text={service?.name ?? "Dịch vụ"} />
            </h2>
            {service ? (
              <div className="ml-auto shrink-0 text-right">
                <p className="t-price whitespace-nowrap">
                  {formatMoney(service.price + addonSelection.addedPrice)}
                </p>
                <p className="t-small whitespace-nowrap text-muted">
                  {service.durationMinutes + addonSelection.addedMinutes} phút
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {loadingAddons ? (
          <p className="t-body mt-6 text-muted">Đang tải tùy chọn dịch vụ…</p>
        ) : addonsError ? (
          <p role="alert" className="t-body mt-6 text-danger">
            Không tải được tùy chọn dịch vụ. Vui lòng thử lại.
          </p>
        ) : (
          <PublicServiceAddonPicker
            groups={addonGroups}
            selectedOptionIds={selectedOptionIds}
            onToggle={(groupCode, optionId) => {
              setSelectedOptionIds((current) =>
                togglePublicAddonSelection(addonGroups, groupCode, optionId, current),
              );
              setStaffId(null);
              setSelectedSlot(null);
            }}
          />
        )}

        {/* Staff picker */}
        <section aria-label="Kỹ thuật viên" className="mt-8">
          <h2 className="t-name">Kỹ thuật viên</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              aria-pressed={staffId === null}
              onClick={() => setStaffId(null)}
              className={`site-chip justify-center px-4 py-2 ${
                staffId === null
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-[var(--site-rule)] text-foreground"
              }`}
            >
              Bất kỳ ai rảnh
            </button>
            {(staffList?.items ?? []).map((staff) => (
              <button
                type="button"
                key={staff.id}
                aria-pressed={staffId === staff.id}
                onClick={() => setStaffId(staff.id)}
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
        <section aria-label="Thời gian" className="mt-8">
          <h2 className="t-name">Chọn ngày và giờ</h2>
          <label className="mt-4 flex max-w-full flex-col items-start gap-2">
            <span className="t-label">Ngày hẹn</span>
            <input
              type="date"
              value={date}
              min={minimumDate || undefined}
              onChange={(event) => {
                customerChangedDate.current = true;
                setDate(event.target.value);
                setSelectedSlot(null);
              }}
              className="t-body min-h-12 max-w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
            />
          </label>
          <div className="mt-4">
            {!addonSelectionComplete ? (
              <p className="t-body text-foreground">
                Hoàn tất tùy chọn dịch vụ trước khi chọn khung giờ.
              </p>
            ) : loadingSlots ? (
              <p className="t-body text-foreground">Đang tải khung giờ…</p>
            ) : slots.length === 0 ? (
              <p className="t-body text-foreground">Không có khung giờ khả dụng cho ngày này.</p>
            ) : (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {slots.map((slot) => {
                  const label = new Date(slot.startsAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  });
                  const disabled = slot.status !== "AVAILABLE";
                  const selected = selectedSlot === slot.startsAt;
                  return (
                    <li key={slot.startsAt}>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-pressed={selected}
                        onClick={() => setSelectedSlot(slot.startsAt)}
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
        <section aria-label="Thông tin liên hệ" className="site-panel mt-8">
          <h2 className="t-name">Thông tin của bạn</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-2">
              <span className="t-label text-foreground">Tên</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Họ và tên của bạn"
                className="t-body min-h-12 w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="t-label text-foreground">Số điện thoại</span>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="Số điện thoại của bạn"
                className="t-body min-h-12 w-full min-w-0 rounded-[2px] border border-[var(--site-rule)] bg-background px-4 py-3 text-foreground"
              />
            </label>
          </div>
          <label className="mt-4 flex flex-col gap-2">
            <span className="t-label text-foreground">Ghi chú (tùy chọn)</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              placeholder="Ví dụ: dị ứng sản phẩm nào đó, thời gian mong muốn khác…"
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
            {submitting ? "Đang gửi…" : "Xác nhận đặt lịch"}
          </SiteButton>
        </section>
      </SiteWrap>
    </main>
  );
};

export default BookingConfirmRoute;
