import { ButtonLink, Photo, SiteSection, Skeleton } from "@/components/site";
import { formatMoney } from "@/lib/admin-format";

import { JP_SERIF, homeCopy } from "./home-copy";
import type { HeroModel, ProofItem, ProofModel } from "./home-model";
import { Kicker } from "./Kicker";
import { TextPieces } from "./TextPieces";

const COPY = homeCopy.hero;

/** The hero photograph: half the wrap from 1024, the full wrap above the text below it. */
const PHOTO_SIZES = "(min-width:1280px) 588px, (min-width:1024px) 50vw, 100vw";

/**
 * The photo frame's height. Phone and tablet: a band above the text, sized so
 * the whole hero (text, buttons, proof row) ends on the first screen. From 1024
 * the photo fills the right half beside the text, the proof row under both.
 */
const PHOTO_FRAME = [
  "relative overflow-hidden",
  "h-[max(160px,calc(100svh-var(--site-nav)-var(--site-bar)-460px))]",
  "sm:h-[max(240px,min(50vw,calc(100svh-var(--site-nav)-500px)))]",
  "lg:h-[clamp(320px,calc(100svh-var(--site-nav)-240px),720px)]",
].join(" ");

const proofValue = (item: ProofItem): string =>
  item.kind === "price" ? COPY.proof.from(formatMoney(item.value)) : String(item.value);

/** The proof row: real figures only, each with its unit in words. */
const Proof = ({ proof }: { proof: ProofModel }) => {
  if (proof.status === "hidden") return null;
  if (proof.status === "loading") {
    return (
      <div
        aria-hidden="true"
        className="col-span-12 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-x-6 lg:pt-2"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} shape="block" className="min-h-14" />
        ))}
      </div>
    );
  }
  return (
    // A list, value first, so each item reads as one phrase: "2 chi nhánh tại Fukuoka".
    <ul className="col-span-12 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-x-6 lg:pt-2">
      {proof.items.map((item) => (
        <li key={item.key}>
          <span className="font-display block text-[24px] leading-[30px] whitespace-nowrap text-foreground italic tabular-nums sm:text-[28px] sm:leading-[35px] lg:text-[32px] lg:leading-10">
            {proofValue(item)}
          </span>{" "}
          <span className="t-small mt-1 block text-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  );
};

export const HeroSection = ({ hero, proof }: { hero: HeroModel; proof: ProofModel }) => {
  const statement = hero.variant === "statement";
  return (
    <SiteSection
      id="hero"
      labelledBy="hero-title"
      busy={hero.variant === "loading" || hero.subline === null || proof.status === "loading"}
      // The hero fills the first screen under the sticky header (design.md D-4).
      className="min-h-[calc(100svh-var(--site-nav))] pt-6 pb-[calc(24px+var(--site-bar))] sm:pt-8 sm:pb-8 lg:pt-12 lg:pb-12"
    >
      <div className="site-grid gap-y-6 lg:gap-y-8">
        <div
          className={
            statement
              ? "col-span-12 flex flex-col justify-center lg:col-span-9 lg:min-h-[calc(100svh-var(--site-nav)-260px)]"
              : "col-span-12 flex flex-col justify-center lg:col-span-6 lg:row-start-1"
          }
        >
          {hero.notice ? (
            <p className="t-small mb-4">
              <TextPieces pieces={hero.notice} />
            </p>
          ) : null}
          {/* Under 1024 the Japanese marker sits here; from 1024 it runs vertically beside the photo. */}
          <Kicker text={COPY.kicker} className={statement ? "" : "lg:hidden"} />
          <p className="t-label text-muted">{COPY.eyebrow}</p>
          <h1 id="hero-title" className="t-h1 mt-3 text-balance xl:text-[64px] xl:leading-[68px]">
            {COPY.title}
          </h1>
          {hero.subline ? (
            <p className="t-lead measure mt-4 text-pretty lg:mt-6">
              <TextPieces pieces={hero.subline} />
            </p>
          ) : (
            <Skeleton shape="lines" lines={2} className="t-lead mt-4 lg:mt-6" />
          )}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap lg:mt-8">
            <ButtonLink href="/booking/services" className="w-full sm:w-auto">
              {COPY.primary}
            </ButtonLink>
            <ButtonLink href="/designs" variant="secondary" className="w-full sm:w-auto">
              {COPY.secondary}
            </ButtonLink>
          </div>
        </div>

        {statement ? null : (
          <div className="relative col-span-12 max-lg:order-first lg:col-span-6 lg:col-start-7 lg:row-start-1">
            {/* Tategaki: the marker set vertically in the 24 px gutter left of the photo. */}
            <span
              lang="ja"
              className={`${JP_SERIF} absolute top-0 -left-5 hidden text-[13px] leading-[14px] text-muted [writing-mode:vertical-rl] lg:block`}
            >
              {COPY.kicker}
            </span>
            <div className={PHOTO_FRAME}>
              {hero.photo ? (
                <Photo
                  src={hero.photo.src}
                  alt={hero.photo.alt}
                  ratio="4/5"
                  frame="parent"
                  sizes={PHOTO_SIZES}
                  href={hero.photo.href}
                  linkLabel={hero.photo.linkLabel}
                  eager
                  className="absolute inset-0"
                />
              ) : (
                <Skeleton shape="block" className="absolute inset-0 h-full" />
              )}
            </div>
          </div>
        )}

        <Proof proof={proof} />
      </div>
    </SiteSection>
  );
};
