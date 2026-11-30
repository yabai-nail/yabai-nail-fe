import { Photo, SectionHead, SiteSection, Skeleton, type PhotoRatio } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";

import type { GalleryModel, HomePhoto } from "./home-model";

const TITLE = "Mẫu nail mới";

type Slot = {
  ratio: PhotoRatio;
  sizes: string;
  className: string;
  /** A sized parent for `frame="parent"`, when the ratio must give way to a cap. */
  frameClass?: string;
};

/**
 * The `trio` composition (design.md section 7.2): span-5 4:5, span-4 1:1,
 * span-3 4:3, tops on one line, from 1024. At 640–1023 the first takes span-7
 * and the other two stack in span-5 beside it; under 640 the first is full
 * width and the other two sit 2-up. Fewer photos fall back to a pair, or one
 * beside the head. Every variant keeps the section to one screen.
 */
const LAYOUTS: Record<1 | 2 | 3, ReadonlyArray<Slot>> = {
  3: [
    {
      ratio: "4/5",
      sizes: "(min-width:1024px) 486px, (min-width:640px) 58vw, 100vw",
      className: "col-span-12 sm:col-span-7 sm:row-span-2 lg:col-span-5 lg:row-span-1",
      // The frame gives way on short screens so the section stays one screen:
      // on a phone (hm 1, with the action bar) the head, the 2-up row and the
      // paddings take ~500 px; from 1024 the head and paddings take ~290 px.
      frameClass:
        "relative aspect-[4/5] w-full overflow-hidden max-sm:max-h-[calc(100lvh-var(--site-bar)-500px)] lg:max-h-[calc(100svh-290px)]",
    },
    {
      ratio: "1/1",
      sizes: "(min-width:1024px) 384px, (min-width:640px) 42vw, 50vw",
      className: "col-span-6 sm:col-span-5 lg:col-span-4",
    },
    {
      ratio: "4/3",
      sizes: "(min-width:1024px) 282px, (min-width:640px) 42vw, 50vw",
      className: "col-span-6 sm:col-span-5 lg:col-span-3",
    },
  ],
  2: [
    { ratio: "4/5", sizes: "(min-width:1024px) 588px, 50vw", className: "col-span-6" },
    { ratio: "4/5", sizes: "(min-width:1024px) 588px, 50vw", className: "col-span-6" },
  ],
  1: [
    {
      ratio: "4/5",
      sizes: "(min-width:1024px) 588px, 100vw",
      className: "col-span-12 lg:col-span-6 lg:col-start-7",
    },
  ],
};

export const GallerySection = ({ gallery }: { gallery: GalleryModel }) => {
  if (gallery.status === "hidden") return null;

  const ready = gallery.status === "ready";
  const lead = ready ? (
    <>
      {gallery.count} mẫu kèm giá tham khảo
      {gallery.minPrice !== null ? (
        <>
          , từ <span className="whitespace-nowrap">{formatMoney(gallery.minPrice)}</span>
        </>
      ) : null}
      .
    </>
  ) : (
    <Skeleton shape="line" />
  );

  const photos: ReadonlyArray<HomePhoto | null> = ready ? gallery.photos : [null, null, null];
  const layout = LAYOUTS[Math.min(Math.max(photos.length, 1), 3) as 1 | 2 | 3];

  return (
    <SiteSection id="designs" labelledBy="designs-title" h={1} ht={1} hm={1} busy={!ready}>
      <SectionHead
        id="designs-title"
        title={TITLE}
        lead={lead}
        action={{ href: "/designs", label: "Xem tất cả mẫu" }}
      />
      <div className="site-grid items-start gap-y-3 sm:gap-y-6">
        {photos.map((photo, index) => {
          const slot = layout[index];
          const picture = photo ? (
            <Photo
              src={photo.src}
              alt={photo.alt}
              ratio={slot.ratio}
              sizes={slot.sizes}
              href={photo.href}
              linkLabel={photo.linkLabel}
              frame={slot.frameClass ? "parent" : "ratio"}
            />
          ) : slot.frameClass ? (
            <Skeleton shape="block" className="h-full w-full" />
          ) : (
            <Skeleton shape="photo" ratio={slot.ratio} />
          );
          return (
            <div key={photo?.key ?? `slot-${index}`} className={slot.className}>
              {slot.frameClass ? <div className={slot.frameClass}>{picture}</div> : picture}
            </div>
          );
        })}
      </div>
    </SiteSection>
  );
};
