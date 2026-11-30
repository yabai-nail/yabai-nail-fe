/**
 * The Japanese section marker set above a Vietnamese heading (critique item
 * 12): a 32 px hairline, then the word in the site's Noto Serif JP
 * (`t-jp-serif`, weight 500, upright; critique item 2) at 15/22, set
 * open (Japanese is spaced, a CJK-only exception to the no-tracking rule), in
 * ink at 70 %. It sits inside the heading so the h2 stays the section's first
 * element.
 */
export const Kicker = ({ text, className = "" }: { text: string; className?: string }) => (
  <span
    lang="ja"
    className={`t-jp-serif mb-3 flex items-center gap-3 text-[15px] leading-[22px] text-[color-mix(in_srgb,var(--foreground)_70%,transparent)] [letter-spacing:0.12em] ${className}`}
  >
    <span aria-hidden="true" className="h-px w-8 shrink-0 bg-current" />
    {text}
  </span>
);

/** A heading with its kicker: pass as SectionHead's `title`. */
export const KickedTitle = ({ kicker, title }: { kicker: string; title: string }) => (
  <>
    <Kicker text={kicker} />
    {title}
  </>
);
