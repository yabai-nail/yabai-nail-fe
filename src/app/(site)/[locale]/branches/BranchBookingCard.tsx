import { useTranslations } from "next-intl";
import { ButtonLink, DataText, LoadingText, Photo, Skeleton, TextLink } from "@/components/site";
import { mapsHref, telHref, type SiteBranch, type SiteSalon } from "@/components/site/data";
import { formatHours } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

export const meta = { world: "pure", domain: "branch-booking-card" } as const;

type BranchBookingCardProps = Readonly<{ branch: SiteBranch; salon?: SiteSalon | null }>;

function SalonFacts({ salon }: Readonly<{ salon?: SiteSalon | null }>) {
  const t = useTranslations("site.branches.facts");
  const common = useTranslations("site.common");
  const locale = useSiteLocale();
  if (salon === undefined) {
    return (
      <div className="site-panel" aria-busy="true">
        <span role="status" className="sr-only"><LoadingText /></span>
        <Skeleton shape="lines" lines={4} />
      </div>
    );
  }
  if (!salon || (!salon.hours && salon.amenities.length === 0 && salon.payments.length === 0)) return null;

  return (
    <dl className="site-panel t-body space-y-6">
      {salon.hours ? (
        <>
          <div>
            <dt className="t-label mb-2 text-muted">{t("hours")}</dt>
            <dd className="whitespace-nowrap"><DataText text={formatHours(salon.hours.open, salon.hours.close, locale)} /></dd>
          </div>
          {salon.hours.lastBooking ? (
            <div>
              <dt className="t-label mb-2 text-muted">{t("lastBooking")}</dt>
              <dd><DataText text={salon.hours.lastBooking} /></dd>
            </div>
          ) : null}
        </>
      ) : null}
      {salon.amenities.length > 0 ? (
        <div>
          <dt className="t-label mb-2 text-muted">{t("amenities")}</dt>
          <dd><DataText text={salon.amenities.map((code) => common(`amenity.${code}`)).join(t("listSeparator"))} /></dd>
        </div>
      ) : null}
      {salon.payments.length > 0 ? (
        <div>
          <dt className="t-label mb-2 text-muted">{t("payments")}</dt>
          <dd><DataText text={salon.payments.map((code) => common(`payment.${code}`)).join(t("listSeparator"))} /></dd>
        </div>
      ) : null}
    </dl>
  );
}

export function _BranchBookingCard(props: BranchBookingCardProps) {
  return <BranchCard {...props} />;
}

function BranchCard({ branch, salon }: BranchBookingCardProps) {
  const t = useTranslations("site.branches.facts");
  const facts = useTranslations("site.common.facts");
  return (
    <li className="site-rule-bottom py-12 first:pt-0">
      <article aria-labelledby={`branch-${branch.id}`} className="site-grid gap-y-6">
        <div className="col-span-12 flex min-w-0 flex-col gap-6 lg:col-span-6">
          <h2 id={`branch-${branch.id}`} className="t-h2 font-sans font-medium not-italic tracking-normal">
            <DataText text={branch.name} />
          </h2>
          <TextLink href={mapsHref(branch.address)} external className="t-name inline-flex min-h-12 items-center">
            <DataText text={branch.address} />
          </TextLink>
          {branch.accessNote ? <DataText as="p" text={branch.accessNote} className="t-small text-muted" /> : null}
          {branch.phone ? (
            <div><TextLink href={telHref(branch.phone)} className="inline-flex min-h-12 items-center"><DataText text={branch.phone} /></TextLink></div>
          ) : null}
          <div className="flex flex-col items-start gap-4">
            <ButtonLink href={{ pathname: "/booking/services", query: { branchId: branch.id } }}
              variant="secondary" block>{facts("bookHere")}</ButtonLink>
            <TextLink href={mapsHref(branch.address)} external arrow className="inline-flex min-h-12 items-center">{facts("directions")}</TextLink>
          </div>
          {branch.imageUrl ? <SalonFacts salon={salon} /> : null}
        </div>
        <div className="col-span-12 min-w-0 lg:col-span-6">
          {branch.imageUrl ? (
            <Photo src={branch.imageUrl} alt={t("branchPhotoAlt", { branch: branch.name })} ratio="4/3"
              sizes="(min-width:1024px) 588px, 100vw" />
          ) : <SalonFacts salon={salon} />}
        </div>
      </article>
    </li>
  );
}

export { _BranchBookingCard as BranchBookingCard };
