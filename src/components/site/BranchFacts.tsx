import { AddressText, DataText } from "./DataText";
import { Skeleton } from "./States";
import { TextLink } from "./TextLink";
import { mapsHref, telHref, textLang, type SiteBranch, type SiteSalon } from "./data/model";

/**
 * One branch's facts (design.md section 6).
 *
 * `panel` (home visit, branches page): name, opening hours, last booking,
 * the address as a maps link, the access note, the phone (tel:), then
 * "Đặt lịch ở chi nhánh này" (with `showBookingLink`) and "Chỉ đường".
 * Amenities and payments are not part of the panel: the branches page lists
 * them on their own (design.md section 7.6) and the home visit panel must fit
 * one screen (section 7.2).
 *
 * `compact` (footer, phone menu): the name with the phone beside it, then
 * the address. Every link here is a 44 px target (.site-target).
 *
 * `salon`: undefined = loading (the hours lines are a Skeleton);
 * null = unavailable (the hours lines are omitted).
 */
export function BranchFacts({
  branch,
  salon,
  variant,
  headingLevel = 3,
  showBookingLink,
}: {
  branch: SiteBranch;
  salon?: SiteSalon | null;
  variant: "panel" | "compact";
  headingLevel?: 2 | 3;
  showBookingLink?: boolean;
}) {
  const address = branch.address ? (
    <p className="t-body">
      <TextLink
        href={mapsHref(branch.address)}
        external
        tone="ink"
        lang={textLang(branch.address)}
        className="site-target"
      >
        <AddressText text={branch.address} />
      </TextLink>
    </p>
  ) : null;
  const phone = branch.phone ? (
    <p className="t-body">
      <TextLink href={telHref(branch.phone)} tone="ink" ariaLabel={`Gọi ${branch.phone}`} className="site-target">
        <span className="site-nowrap">{branch.phone}</span>
      </TextLink>
    </p>
  ) : null;

  if (variant === "compact") {
    return (
      // Two 44 px rows (review R-5): the name with the phone beside it, then the address.
      <div className="site-facts site-facts--compact">
        <div className="site-facts-head">
          <DataText as="p" text={branch.name} className="t-body site-facts-name font-medium" />
          {phone}
        </div>
        {address}
      </div>
    );
  }

  const Heading = headingLevel === 2 ? "h2" : "h3";
  const hours =
    salon === undefined ? (
      <Skeleton shape="lines" lines={2} className="t-body" />
    ) : salon?.hours ? (
      <>
        <p className="t-body">
          Giờ mở cửa{" "}
          <span className="site-nowrap">
            {salon.hours.open}–{salon.hours.close}
          </span>
        </p>
        {salon.hours.lastBooking ? (
          <p className="t-body">
            Nhận lịch hẹn cuối lúc <span className="site-nowrap">{salon.hours.lastBooking}</span>
          </p>
        ) : null}
      </>
    ) : null;

  return (
    <div className="site-panel site-facts">
      <Heading className="t-name site-facts-name">
        <DataText text={branch.name} />
      </Heading>
      {hours}
      {address}
      {branch.accessNote ? (
        <DataText as="p" text={branch.accessNote} className="t-body site-facts-muted" />
      ) : null}
      {phone}
      {showBookingLink || branch.address ? (
        <div className="site-facts-links t-body">
          {showBookingLink ? (
            <TextLink
              href={`/booking/services?branchId=${encodeURIComponent(branch.id)}`}
              ariaLabel={`Đặt lịch ở chi nhánh ${branch.name}`}
              arrow
              className="site-target"
            >
              Đặt lịch ở chi nhánh này
            </TextLink>
          ) : null}
          {branch.address ? (
            <TextLink
              href={mapsHref(branch.address)}
              external
              ariaLabel={`Chỉ đường đến ${branch.name} (mở trong thẻ mới)`}
              className="site-target"
            >
              Chỉ đường
            </TextLink>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
