import { ButtonLink, Photo, SiteSection, Skeleton } from "@/components/site";

import type { HeroModel, HomePhoto } from "./home-model";
import { TextPieces } from "./TextPieces";

const FRAME_SIZES = "(min-width:1280px) 25vw, (min-width:640px) 34vw, 50vw";

/**
 * Columns of the strip at 2 / 3 / 4 frames (phone / 640–1279 / 1280 and up),
 * never more than the frames there are.
 */
const stripColumns = (count: number): string =>
  count >= 4
    ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
    : count === 3
      ? "grid-cols-2 sm:grid-cols-3"
      : "grid-cols-2";

/** Frame 3 shows from 640, frame 4 from 1280. */
const frameVisibility = (index: number): string =>
  index === 2 ? "hidden sm:block" : index === 3 ? "hidden xl:block" : "block";

/**
 * The strip height. Phone: 78% of the width (2 frames of about 187×292 at 375).
 * 640–1023: at most 56% of the width. 1024 and up: 480 px, less on short
 * screens, so the h1 and the button always end on the first screen.
 */
const STRIP_HEIGHT = [
  "h-[max(200px,min(78cqw,calc(100svh-var(--site-nav)-var(--site-bar)-400px)))]",
  "sm:h-[max(240px,min(56cqw,calc(100svh-var(--site-nav)-360px)))]",
  "lg:h-[clamp(300px,calc(100svh-var(--site-nav)-280px),480px)]",
].join(" ");

const Strip = ({ frames }: { frames: ReadonlyArray<HomePhoto> | null }) => {
  // While loading, the four frames are reserved at their final size.
  const slots = frames ?? [null, null, null, null];
  return (
    <div
      className={`grid gap-[2px] ${stripColumns(slots.length)} ${STRIP_HEIGHT} mx-[calc(50%-50cqw)] w-[100cqw]`}
      aria-hidden={frames ? undefined : true}
    >
      {slots.map((frame, index) => (
        <div
          key={frame?.key ?? `slot-${index}`}
          className={`relative h-full overflow-hidden bg-surface-secondary ${frameVisibility(index)}`}
        >
          {frame ? (
            <Photo
              src={frame.src}
              alt={frame.alt}
              ratio="3/4"
              frame="parent"
              sizes={FRAME_SIZES}
              href={frame.href}
              linkLabel={frame.linkLabel}
              eager={index < 2}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
};

export const HeroSection = ({ hero }: { hero: HeroModel }) => {
  const statement = hero.variant === "statement";
  return (
    <SiteSection
      id="hero"
      labelledBy="hero-title"
      busy={hero.variant === "loading" || hero.subline === null}
      // The hero fills the first screen under the sticky header; the
      // statement variant (no photos) takes its content height.
      className={`@container ${statement ? "" : "pt-0 min-h-[calc(100svh-var(--site-nav))]"}`}
    >
      {statement ? null : <Strip frames={hero.variant === "strip" ? hero.frames : null} />}

      <div className={`site-grid ${statement ? "" : "mt-6 sm:mt-8 lg:mt-10"}`}>
        {/* lg:pt-2 lines the h1's first line up with the lead's (their line boxes differ). */}
        <div className="col-span-12 lg:col-span-6 lg:pt-2">
          {hero.notice ? (
            <p className="t-small mb-4">
              <TextPieces pieces={hero.notice} />
            </p>
          ) : null}
          <h1
            id="hero-title"
            className={statement ? "t-h1 lg:text-[72px] lg:leading-[76px]" : "t-h1"}
          >
            Tiệm nail YABAI tại Fukuoka
          </h1>
        </div>

        <div className="col-span-12 mt-4 lg:col-span-6 lg:mt-0">
          {hero.subline ? (
            <p className="t-lead measure text-pretty">
              <TextPieces pieces={hero.subline} />
            </p>
          ) : (
            <Skeleton shape="line" className="t-lead" />
          )}
          <div className="mt-6">
            <ButtonLink href="/booking/services" block>
              Đặt lịch
            </ButtonLink>
          </div>
        </div>
      </div>
    </SiteSection>
  );
};
