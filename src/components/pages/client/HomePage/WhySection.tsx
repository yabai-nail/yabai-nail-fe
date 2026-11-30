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

/** Asymmetric: the pillars on 7 columns, the photo on the right 5 (the 7-column split line). */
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
        <ul className={why.photo === null ? "col-span-12" : "col-span-12 sm:col-span-7"}>
          {pillars.map((pillar) => (
            <li
              key={pillar.title}
              className="site-rule-top py-4 first:border-t-0 first:pt-0 xl:py-5 xl:first:pt-0"
            >
              <h3 className="t-name">{pillar.title}</h3>
              <p className="t-body measure mt-2 text-pretty">{pillar.body}</p>
            </li>
          ))}
        </ul>
        {why.photo === null ? null : (
          <div className="col-span-12 sm:col-span-5">
            {/* 3:4 on a phone, where this two-screen section needs the larger picture; square from 640. */}
            <div className="relative aspect-[3/4] sm:aspect-square">
              {why.photo ? (
                <Photo
                  src={why.photo.src}
                  alt={why.photo.alt}
                  ratio="1/1"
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
        )}
      </div>
    </SiteSection>
  );
};
