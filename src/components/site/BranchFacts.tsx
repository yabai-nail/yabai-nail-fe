"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { AddressText, DataText } from "./DataText";
import { Skeleton } from "./States";
import { TextLink } from "./TextLink";
import { dataLang, mapsHref, telHref, type SiteBranch, type SiteSalon } from "./data/model";
import { formatHours } from "./format";

const nowrap = (chunks: ReactNode) => <span className="site-nowrap">{chunks}</span>;

/**
 * One branch's facts (design.md section 6). Words: site.common.facts.
 *
 * `panel` (home visit, branches page): name, opening hours, last booking,
 * the address as a maps link, the access note, the phone (tel:), then the
 * book-here link (with `showBookingLink`) and the map link.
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
  const t = useTranslations("site.common.facts");
  const locale = useSiteLocale();
  const address = branch.address ? (
    <p className="t-body">
      <TextLink
        href={mapsHref(branch.address)}
        external
        tone="ink"
        lang={dataLang(branch.address, locale)}
        className="site-target"
      >
        <AddressText text={branch.address} />
      </TextLink>
    </p>
  ) : null;
  const phone = branch.phone ? (
    <p className="t-body">
      <TextLink href={telHref(branch.phone)} tone="ink" ariaLabel={t("call", { phone: branch.phone })} className="site-target">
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
          {t.rich("hours", { range: formatHours(salon.hours.open, salon.hours.close, locale), time: nowrap })}
        </p>
        {salon.hours.lastBooking ? (
          <p className="t-body">{t.rich("lastBooking", { time: nowrap, value: salon.hours.lastBooking })}</p>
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
              ariaLabel={t("bookHereLabel", { branch: branch.name })}
              arrow
              className="site-target"
            >
              {t("bookHere")}
            </TextLink>
          ) : null}
          {branch.address ? (
            <TextLink
              href={mapsHref(branch.address)}
              external
              ariaLabel={t("directionsLabel", { branch: branch.name })}
              className="site-target"
            >
              {t("directions")}
            </TextLink>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
