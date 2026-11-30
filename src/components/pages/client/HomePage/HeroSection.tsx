import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { ButtonLink, Photo, SITE_RICH_TAGS, SiteSection, Skeleton, TextLink } from "@/components/site";

import { FactsBand } from "./FactsBand";
import type { FactsModel, HeroModel } from "./home-model";
import { TextPieces } from "./TextPieces";

/**
 * The h1's phrase spans inherit the heading's Mincho: site.css sets the gothic
 * face on every :lang(ja) element, which a span inside a ja heading matches too
 * (reported to the coordinator; harmless once site.css scopes that rule).
 */
const H1_TAGS = {
  ...SITE_RICH_TAGS,
  ph: (chunks: ReactNode) => <span className="site-ph [font-family:inherit]">{chunks}</span>,
};

/** The hero photograph: half the wrap from 1024, the full width of the screen on a phone. */
const PHOTO_SIZES = "(min-width:1280px) 588px, (min-width:1024px) 50vw, 100vw";

/**
 * The photo frame (critique items 3 and 4).
 * - Phone: full-bleed, at least 280 px and as tall as the screen allows, so
 *   the h1, one sentence and one button end on the first screen.
 * - 640–1023: a band above the text, inside the wrap.
 * - From 1024: the right half at 4:5 (588 × 735 at 1440), uncropped, from 48 px
 *   under the nav; the hero is exactly one screen.
 */
const PHOTO_FRAME = [
  "relative overflow-hidden",
  "max-sm:-mx-[var(--site-gut)] max-sm:h-[max(280px,calc(100svh-var(--site-nav)-var(--site-bar)-330px))]",
  // ja: the two Mincho h1 lines at 1.45 are about 20 px taller than vi's.
  "max-sm:[&:lang(ja)]:h-[max(280px,calc(100svh-var(--site-nav)-var(--site-bar)-350px))]",
  "sm:h-[max(240px,min(50vw,calc(100svh-var(--site-nav)-560px)))]",
  "lg:h-[min(735px,calc(100svh-var(--site-nav)-96px))]",
  // The work sits a little above the centre of the studio shots.
  "[&_img]:object-[50%_40%]",
].join(" ");

export const HeroSection = ({ hero, facts }: { hero: HeroModel; facts: FactsModel }) => {
  const t = useTranslations("site.home.hero");
  const statement = hero.variant === "statement";
  return (
    <SiteSection
      id="hero"
      labelledBy="hero-title"
      busy={hero.variant === "loading" || hero.subline === null || facts.status === "loading"}
      // The hero fills the first screen under the sticky header (design.md D-4).
      className="min-h-[calc(100svh-var(--site-nav))] pt-0 pb-[calc(16px+var(--site-bar))] sm:pt-8 sm:pb-8 lg:pt-12 lg:pb-12"
    >
      <div className="site-grid gap-y-6">
        <div
          className={
            statement
              ? "col-span-12 flex flex-col justify-center lg:col-span-9"
              : "col-span-12 flex flex-col justify-center lg:col-span-6 lg:row-start-1 xl:pr-8"
          }
        >
          {hero.notice ? (
            <p className="t-small mb-4">
              <TextPieces pieces={hero.notice} />
            </p>
          ) : null}
          {/* ja at 1024–1279: three Mincho lines at the 1.45 ja rhythm overrun one 1024×768
              screen, so they close to 58 px there (from 1280 every locale uses 68 px). */}
          <h1
            id="hero-title"
            className="t-h1 text-balance xl:text-[64px] xl:leading-[68px] lg:max-xl:[&:lang(ja)]:leading-[58px]"
          >
            {/* ja marks its phrases (<ph>): iOS Safari has no auto-phrase. */}
            {t.rich("title", H1_TAGS)}
          </h1>
          {hero.subline ? (
            <>
              {/* The one-sentence sub-line on a phone and at 1024–1279, where the text
                  column is narrow beside the photo; the full one elsewhere. */}
              <p className="t-lead measure mt-3 text-pretty sm:max-lg:hidden xl:hidden lg:mt-6">
                {t("subline.short")}
              </p>
              <p className="t-lead measure mt-4 text-pretty max-sm:hidden lg:max-xl:hidden xl:mt-6">
                <TextPieces pieces={hero.subline} />
              </p>
            </>
          ) : (
            <Skeleton shape="lines" lines={2} className="t-lead mt-4 lg:mt-6" />
          )}
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3 lg:mt-8">
            <ButtonLink href={hero.bookingHref} block>
              {t("primary")}
            </ButtonLink>
            {/* One button on a phone: the second action is a link under it (critique item 3). */}
            <ButtonLink href="/designs" variant="secondary" className="max-sm:hidden">
              {t("secondary")}
            </ButtonLink>
            <TextLink href="/designs" arrow className="site-target self-start sm:hidden">
              {t("secondary")}
            </TextLink>
          </div>
          {/* The decision facts close the text column from 640; on a phone they follow the hero. */}
          <FactsBand facts={facts} className="mt-8 max-sm:hidden lg:mt-10" />
        </div>

        {statement ? null : (
          <div className="relative col-span-12 max-lg:order-first lg:col-span-6 lg:col-start-7 lg:row-start-1">
            {/* Tategaki: set vertically 32 px left of the photo, open and in ink (critique item 12).
                Japanese in both locales: set vertically it is a label, not a repeat of the h1. */}
            <span
              lang="ja"
              className="t-jp-serif absolute top-0 -left-8 hidden text-[16px] leading-none text-[color-mix(in_srgb,var(--foreground)_80%,transparent)] [letter-spacing:0.3em] [writing-mode:vertical-rl] lg:block"
            >
              {t("kicker")}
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
      </div>
    </SiteSection>
  );
};
