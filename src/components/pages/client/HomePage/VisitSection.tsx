import { useTranslations } from "next-intl";

import {
  BranchFacts,
  EmptyState,
  ErrorState,
  Photo,
  SectionHead,
  SiteSection,
  Skeleton,
} from "@/components/site";

import { messagePieces, stationPieces, type Access, type HomePhoto, type VisitModel } from "./home-model";
import { KickedTitle } from "./Kicker";
import { TextPieces } from "./TextPieces";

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
 *
 * The third slot is the branch's own photo when the data has one. Until then it
 * is the access type moment (critique item 13): never a nail photo standing in
 * for the shop.
 */
const layout = (count: number, hasPhoto: boolean) => {
  if (count >= 2) {
    return {
      // ja at 640–1023: the 1.8 body rhythm makes the stacked panels 16 px taller than
      // the screen allows, so their vertical padding closes by 4 px each.
      panel: hasPhoto
        ? "col-span-12 sm:col-span-7 lg:col-span-4 sm:[&>.site-panel]:p-6 sm:max-lg:[&:lang(ja)>.site-panel]:py-5 xl:[&>.site-panel]:p-12"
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

/**
 * The page's one type moment: the walk from the station in minutes, set large,
 * then the stations as the data names them. Only when every branch states the
 * same minutes.
 */
const AccessMoment = ({ access }: { access: Access }) => {
  const t = useTranslations("site.home");
  return (
    <div className="flex h-full flex-col justify-center sm:items-start">
      {/* A full line box: the italic numeral's tail stays clear of the line under it. */}
      <p className="font-display pl-2 text-[clamp(160px,16vw,240px)] leading-none text-foreground italic">
        {access.minutes}
      </p>
      <p className="t-lead mt-2">
        <TextPieces
          pieces={messagePieces(t, "visit.moment", {}, stationPieces(access.stations, t("separator")))}
        />
      </p>
    </div>
  );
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
  const t = useTranslations("site.home.visit");
  const title = <KickedTitle kicker={t("kicker")} title={t("title")} />;
  if (visit.status === "empty") {
    return (
      <SiteSection id="visit" labelledBy="visit-title">
        <SectionHead id="visit-title" title={title} />
        <EmptyState title={t("empty")} />
      </SiteSection>
    );
  }

  const ready = visit.status === "ready";
  const third = ready ? (visit.photo ?? visit.access) : null;
  const slots = ready ? layout(visit.branches.length, third !== null) : null;
  return (
    <SiteSection
      id="visit"
      labelledBy="visit-title"
      h={1}
      ht={1}
      busy={visit.status === "loading"}
      // On desktop screens under 860 px tall the lead is left out, so the row of panels fits one screen.
      className="[@media(min-width:1024px)_and_(max-height:859.98px)]:[&_.site-head-lead]:hidden"
    >
      <SectionHead
        id="visit-title"
        title={title}
        lead={t("lead")}
        action={{ href: "/branches", label: ready ? visit.linkLabel : t("action") }}
      />

      {visit.status === "loading" ? <Loading /> : null}

      {visit.status === "error" ? (
        <ErrorState title={t("error")} onRetry={onRetry} />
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
          {visit.photo ? (
            <div className={slots.photo}>
              <RowPhoto photo={visit.photo} sizes={slots.sizes} />
            </div>
          ) : visit.access ? (
            <div className={`${slots.photo} max-sm:mt-6`}>
              <AccessMoment access={visit.access} />
            </div>
          ) : null}
        </div>
      ) : null}
    </SiteSection>
  );
};
