import { JP_SERIF } from "./home-copy";

/**
 * The Japanese section marker set above a Vietnamese heading: a short hairline,
 * then the word in a system Mincho (no font file is loaded). It sits inside the
 * heading so the h2 stays the section's first element.
 */
export const Kicker = ({ text, className = "" }: { text: string; className?: string }) => (
  <span
    lang="ja"
    className={`${JP_SERIF} mb-3 flex items-center gap-3 text-[14px] leading-5 font-normal text-muted not-italic ${className}`}
  >
    <span aria-hidden="true" className="h-px w-6 shrink-0 bg-current" />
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
