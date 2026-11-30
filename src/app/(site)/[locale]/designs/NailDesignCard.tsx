import { Link } from "@/i18n/site/navigation";

import { DataText, Photo, PriceTag } from "@/components/site";
import type { SiteDesign } from "@/components/site/data";

export const meta = { world: "pure", domain: "nail-design-card" } as const;

export function _NailDesignCard({ design }: Readonly<{ design: SiteDesign }>) {
  if (!design.imageUrl) return null;

  return (
    <li className="min-w-0">
      <Link href={`/designs/${encodeURIComponent(design.id)}`}
        aria-label={`Xem ${design.displayName}`} className="site-card block h-full overflow-hidden">
        <Photo src={design.imageUrl} alt={`Mẫu nail ${design.displayName}`} ratio="3/4"
          sizes="(min-width:1024px) 282px, (min-width:640px) 33vw, 50vw" />
        <div className="space-y-3 p-4">
          <DataText as="h2" text={design.displayName} className="t-name break-words" />
          {design.price !== null ? <PriceTag price={design.price} sale={design.sale} prefix="indicative" /> : null}
        </div>
      </Link>
    </li>
  );
}

export { _NailDesignCard as NailDesignCard };
