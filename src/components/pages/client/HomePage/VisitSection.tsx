import {
  BranchFacts,
  EmptyState,
  ErrorState,
  Photo,
  SectionHead,
  SiteSection,
  Skeleton,
} from "@/components/site";

import { homeCopy } from "./home-copy";
import type { HomePhoto, VisitModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.visit;
const TITLE = <KickedTitle kicker={COPY.kicker} title={COPY.title} />;
const LEAD = COPY.lead;

/**
 * The branches sit in one row so the section fits one screen at every desktop
 * height (two stacked panels need about 990 px at 1440 and cannot fit 1024×768):
 *
 * - 2 branches, 1024 and up: panel | panel | photo, span-4 each, equal height
 *   (the panels pad 24 px below 1280, 48 px from 1280).
 * - 2 branches, 640–1023: the panels stacked in span-7, the photo span-5 beside
 *   them at their full height.
 * - 1 branch: panel | photo, 6/6, from 640.
 * - Under 640: the panels stacked, then the photo at 4:3, full width.
 */
const layout = (count: number, hasPhoto: boolean) => {
  if (count >= 2) {
    return {
      panel: hasPhoto
        ? "col-span-12 sm:col-span-7 lg:col-span-4 sm:[&>.site-panel]:p-6 xl:[&>.site-panel]:p-12"
        : "col-span-12 sm:col-span-6",
      photo:
        "col-span-12 sm:col-span-5 sm:col-start-8 sm:row-span-2 sm:row-start-1 lg:col-span-4 lg:col-start-auto lg:row-span-1 lg:row-start-auto",
      // Beside the stacked panels (640–1023) the frame is tall and narrow: the
      // 3:4 photo is cropped to its height, so it needs about 70vw of width.
      sizes: "(min-width:1280px) 384px, (min-width:1024px) 34vw, (min-width:640px) 70vw, 100vw",
    };
  }
  return {
    panel: "col-span-12 sm:col-span-6",
    photo: "col-span-12 sm:col-span-6",
    sizes: "(min-width:640px) 50vw, 100vw",
  };
};

/** A photo that is 4:3 on its own (phone) and takes the row's height beside the panels. */
const RowPhoto = ({ photo, sizes }: { photo: HomePhoto; sizes: string }) => (
  <div className="relative aspect-[4/3] sm:aspect-auto sm:h-full">
    <Photo
      src={photo.src}
      alt={photo.alt}
      ratio="4/3"
      frame="parent"
      sizes={sizes}
      href={photo.href}
      linkLabel={photo.linkLabel}
      className="absolute inset-0"
    />
  </div>
);

const PanelSkeleton = () => (
  <div className="site-panel h-full">
    <Skeleton shape="lines" lines={8} className="t-body" />
  </div>
);

const Loading = () => {
  const slots = layout(2, true);
  return (
    <div className="site-grid gap-y-3 sm:gap-y-6">
      <div className={slots.panel}>
        <PanelSkeleton />
      </div>
      <div className={slots.panel}>
        <PanelSkeleton />
      </div>
      <div className={slots.photo}>
        <Skeleton shape="block" className="aspect-[4/3] h-full sm:aspect-auto" />
      </div>
    </div>
  );
};

export const VisitSection = ({
  visit,
  onRetry,
}: {
  visit: VisitModel;
  onRetry: () => void;
}) => {
  if (visit.status === "empty") {
    return (
      <SiteSection id="visit" labelledBy="visit-title">
        <SectionHead id="visit-title" title={TITLE} />
        <EmptyState title={COPY.empty} />
      </SiteSection>
    );
  }

  const ready = visit.status === "ready";
  const slots = ready ? layout(visit.branches.length, visit.photo !== null) : null;
  return (
    <SiteSection
      id="visit"
      labelledBy="visit-title"
      h={1}
      ht={1}
      hm={2}
      busy={visit.status === "loading" || (ready && visit.photo === undefined)}
    >
      <SectionHead
        id="visit-title"
        title={TITLE}
        lead={LEAD}
        action={{ href: "/branches", label: ready ? visit.linkLabel : COPY.action }}
      />

      {visit.status === "loading" ? <Loading /> : null}

      {visit.status === "error" ? (
        <ErrorState title={COPY.error} onRetry={onRetry} />
      ) : null}

      {ready && slots ? (
        <div className="site-grid gap-y-3 sm:gap-y-6">
          {visit.branches.map(({ branch, salon }) => (
            <div key={branch.id} className={`${slots.panel} [&>.site-panel]:h-full`}>
              <BranchFacts
                branch={branch}
                salon={salon}
                variant="panel"
                headingLevel={3}
                showBookingLink
              />
            </div>
          ))}
          {visit.photo === undefined ? (
            <div className={slots.photo}>
              <Skeleton shape="block" className="aspect-[4/3] h-full sm:aspect-auto" />
            </div>
          ) : visit.photo ? (
            <div className={slots.photo}>
              <RowPhoto photo={visit.photo} sizes={slots.sizes} />
            </div>
          ) : null}
        </div>
      ) : null}
    </SiteSection>
  );
};
