import { useTranslations } from "next-intl";
import { DataText, DurationText, Photo, PriceTag, TextLink } from "@/components/site";
import type { SiteService } from "@/components/site/data";

export const meta = { world: "pure", domain: "service-menu-row" } as const;

type ServiceMenuRowProps = Readonly<{ service: SiteService; eager?: boolean }>;

export function _ServiceMenuRow(props: ServiceMenuRowProps) {
  return <ServiceRow {...props} />;
}

function ServiceRow({ service, eager = false }: ServiceMenuRowProps) {
  const t = useTranslations("site.services.row");
  return (
    <li className="site-rule-bottom grid grid-cols-[96px_minmax(0,1fr)] items-start gap-x-3 gap-y-4 py-6 sm:grid-cols-12 sm:gap-x-6">
      {service.imageUrl ? (
        <Photo src={service.imageUrl} alt={t("photoAlt", { service: service.name })} ratio="1/1" eager={eager}
          sizes="(min-width:640px) 180px, 96px"
          className="row-span-2 sm:col-span-2 sm:row-span-3 lg:row-span-2" />
      ) : null}
      <div className="col-start-2 min-w-0 sm:col-span-10 sm:col-start-3 lg:col-span-7">
        <DataText as="h3" text={service.name} className="t-name break-words" />
        <p className="t-small mt-3 text-muted">
          <span className="whitespace-nowrap"><DurationText minutes={service.durationMinutes} /></span>
          {service.warrantyDays > 0 ? (
            <> · <span className="whitespace-nowrap">{t("warranty", { days: service.warrantyDays })}</span></>
          ) : null}
        </p>
      </div>
      <div className="col-start-2 flex min-w-0 flex-col items-start gap-3 sm:col-span-10 sm:col-start-3 lg:col-span-3 lg:col-start-10 lg:row-span-2 lg:items-end lg:text-right">
        <PriceTag price={service.price} sale={service.sale} />
        <TextLink href={{ pathname: "/booking", query: { branchId: service.branchId, serviceId: service.id } }}
          ariaLabel={t("bookLabel", { service: service.name })} arrow className="inline-flex min-h-12 items-center">{t("book")}</TextLink>
      </div>
      {service.highlights.length > 0 ? (
        <ul className="t-body col-span-full list-disc space-y-2 pl-4 text-muted sm:col-span-10 sm:col-start-3 lg:col-span-7">
          {service.highlights.map((highlight, index) => (
            <li key={`${index}-${highlight}`}><DataText text={highlight} /></li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export { _ServiceMenuRow as ServiceMenuRow };
