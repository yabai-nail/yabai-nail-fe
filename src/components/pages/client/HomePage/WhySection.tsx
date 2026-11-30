import { Photo, SectionHead, SiteSection, Skeleton } from "@/components/site";

import { homeCopy } from "./home-copy";
import type { WhyModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.why;
const PHOTO_SIZES = "(min-width:1280px) 486px, (min-width:640px) 40vw, 100vw";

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

/** Asymmetric: the photo on 5 columns, the numbered pillars on 7. */
export const WhySection = ({ why }: { why: WhyModel }) => {
  const pillars = whyPillars(why.warrantyDays);
  return (
    <SiteSection id="why" labelledBy="why-title" h={1} ht={1} hm={2} busy={why.photo === undefined}>
      <SectionHead
        id="why-title"
        title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
        lead={COPY.lead}
      />
      <div className="site-grid gap-y-6">
        {why.photo === null ? null : (
          <div className="col-span-12 sm:col-span-5">
            {why.photo ? (
              <Photo
                src={why.photo.src}
                alt={why.photo.alt}
                ratio="1/1"
                sizes={PHOTO_SIZES}
                href={why.photo.href}
                linkLabel={why.photo.linkLabel}
              />
            ) : (
              <Skeleton shape="photo" ratio="1/1" />
            )}
          </div>
        )}
        <ol className={why.photo === null ? "col-span-12" : "col-span-12 sm:col-span-7"}>
          {pillars.map((pillar, index) => (
            <li
              key={pillar.title}
              className="site-rule-top grid grid-cols-[40px_1fr] gap-x-4 py-4 first:border-t-0 first:pt-0 xl:grid-cols-[56px_1fr] xl:py-6 xl:first:pt-0"
            >
              <span aria-hidden="true" className="t-step text-muted">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="t-name">{pillar.title}</h3>
                <p className="t-body measure mt-2 text-pretty">{pillar.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </SiteSection>
  );
};
