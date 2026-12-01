import { useTranslations } from "next-intl";
import { Link } from "@/i18n/site/navigation";

import { DataText, Photo, PriceTag } from "@/components/site";
import { designAlt, designLabel, designLinkLabel, type SiteDesign } from "@/components/site/data";

export const meta = { world: "pure", domain: "nail-design-card" } as const;

export function _NailDesignCard({ design }: Readonly<{ design: SiteDesign }>) {
  if (!design.imageUrl) return null;
  return <DesignCard design={design} imageUrl={design.imageUrl} />;
}

function DesignCard({ design, imageUrl }: Readonly<{ design: SiteDesign; imageUrl: string }>) {
  const common = useTranslations("site.common");
  const name = designLabel(design, common);

  return (
    <li className="min-w-0">
      <Link href={`/designs/${encodeURIComponent(design.id)}`}
        aria-label={designLinkLabel(design, common)} className="site-card block h-full overflow-hidden">
        <Photo src={imageUrl} alt={designAlt(design, common)} ratio="3/4"
          sizes="(min-width:1024px) 282px, (min-width:640px) 33vw, 50vw" />
        <div className="space-y-3 p-4">
          <DataText as="h2" text={name} className="t-name break-words" />
          {design.price !== null ? <PriceTag price={design.price} sale={design.sale} prefix="indicative" /> : null}
        </div>
      </Link>
    </li>
  );
}

export { _NailDesignCard as NailDesignCard };
