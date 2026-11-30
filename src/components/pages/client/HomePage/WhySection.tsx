import { Photo, SiteSection, Skeleton } from "@/components/site";

import { homeCopy } from "./home-copy";
import type { WhyModel } from "./home-model";
import { Kicker } from "./Kicker";

const COPY = homeCopy.why;
const PHOTO_SIZES = "(min-width:1280px) 588px, (min-width:1024px) 42vw, 100vw";

type Pillar = { readonly title: string; readonly body: string };

/**
 * The value pillars: what a visit is like, worded as benefits. Every pillar
 * rests on how the booking works or on the data (the warranty days); none
 * states a year, an award, a count or a quality the data does not give.
 */
export const whyPillars = (warrantyDays: number | null): ReadonlyArray<Pillar> => [
  COPY.pillars.design,
  COPY.pillars.staff,
  COPY.pillars.price,
  ...(warrantyDays !== null
    ? [{ title: COPY.pillars.warranty.title, body: COPY.pillars.warranty.body(warrantyDays) }]
    : []),
];

/**
 * The page's one large picture (critique item 15): text on the left (its own
 * head, then the pillars), the photo on the right at about 4:5, as tall as the
 * section's content box allows (588 × 708 at 1440×900). 7/5 from 640 to 1279,
 * where the pillars need the width (the photo 4:5 at 640–1023); 6/6 from 1280;
 * stacked on a phone.
 */
export const WhySection = ({ why }: { why: WhyModel }) => {
  const pillars = whyPillars(why.warrantyDays);
  const withPhoto = why.photo !== null;
  return (
    <SiteSection id="why" labelledBy="why-title" h={1} busy={why.photo === undefined}>
      <div className="site-grid items-center gap-y-8">
        <div className={withPhoto ? "col-span-12 sm:col-span-7 xl:col-span-6 xl:pr-12" : "col-span-12"}>
          <h2 id="why-title" className="t-h2">
            <Kicker text={COPY.kicker} />
            {COPY.title}
          </h2>
          {/* The same rhythm as SectionHead: the lead 24 px under the heading from 1024, max 48ch. */}
          <p className="t-lead mt-4 max-w-[48ch] lg:mt-6 [@media(min-width:1024px)_and_(max-height:859.98px)]:hidden">{COPY.lead}</p>
          <ul className="mt-6">
            {pillars.map((pillar) => (
              <li
                key={pillar.title}
                className="site-rule-top py-4 first:border-t-0 first:pt-0"
              >
                <h3 className="t-name">{pillar.title}</h3>
                <p className="t-body measure mt-2 text-pretty">{pillar.body}</p>
              </li>
            ))}
          </ul>
        </div>
        {withPhoto ? (
          <div className="col-span-12 sm:col-span-5 xl:col-span-6">
            <div className="relative aspect-[4/5] lg:aspect-auto lg:h-[min(735px,calc(100svh-var(--site-padt)-var(--site-padb)))]">
              {why.photo ? (
                <Photo
                  src={why.photo.src}
                  alt={why.photo.alt}
                  ratio="4/5"
                  frame="parent"
                  sizes={PHOTO_SIZES}
                  href={why.photo.href}
                  linkLabel={why.photo.linkLabel}
                  className="absolute inset-0"
                />
              ) : (
                <Skeleton shape="block" className="absolute inset-0 h-full" />
              )}
            </div>
          </div>
        ) : null}
      </div>
    </SiteSection>
  );
};
