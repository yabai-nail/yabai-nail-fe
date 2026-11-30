import { ButtonLink, Photo, SectionHead, SiteSection, Skeleton } from "@/components/site";

import { homeCopy } from "./home-copy";
import type { StepsModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.steps;
const PHOTO_SIZES = "(min-width:1280px) 384px, (min-width:640px) 32vw, 100vw";

/** How booking works: three photographed steps, then the booking button. */
export const StepsSection = ({ steps }: { steps: StepsModel }) => (
  <SiteSection
    id="booking-guide"
    labelledBy="booking-guide-title"
    h={1}
    ht={1}
    hm={2}
    busy={steps.photos.some((photo) => photo === undefined)}
  >
    <SectionHead
      id="booking-guide-title"
      title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
      lead={COPY.lead}
    />
    <ol className="site-grid gap-y-8">
      {COPY.items.map((step, index) => {
        const photo = steps.photos[index];
        return (
          <li key={step.title} className="col-span-12 sm:col-span-4">
            {/* 16:10 on a phone, where the three steps stack; 3:4 on a tablet; 4:3 from 1024. */}
            {photo === null ? null : (
              <div className="relative aspect-[16/10] sm:aspect-[3/4] lg:aspect-[4/3]">
                {photo ? (
                  <Photo
                    src={photo.src}
                    alt={photo.alt}
                    ratio="4/3"
                    frame="parent"
                    sizes={PHOTO_SIZES}
                    className="absolute inset-0"
                  />
                ) : (
                  <Skeleton shape="block" className="absolute inset-0 h-full" />
                )}
              </div>
            )}
            <p aria-hidden="true" className="t-step mt-4">
              {index + 1}
            </p>
            <h3 className="t-name mt-1">{step.title}</h3>
            <p className="t-body measure mt-2 text-pretty">{step.body}</p>
          </li>
        );
      })}
    </ol>
    <div className="mt-8">
      <ButtonLink href="/booking/services" block>
        {COPY.action}
      </ButtonLink>
    </div>
  </SiteSection>
);
