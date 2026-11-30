import type { ReactNode } from "react";

import { textLang } from "@/components/site/data";

/**
 * The section marker set above a heading (critique item 12): a 32 px hairline,
 * then the word at 15/22, in ink at 70 %. It sits inside the heading so the h2
 * stays the section's first element.
 *
 * - A Japanese word (the vi page) is set in the site's Noto Serif JP
 *   (`t-jp-serif`, weight 500, upright; critique item 2), open (Japanese is
 *   spaced, a CJK-only exception to the no-tracking rule), with lang="ja".
 * - A Latin word (the ja page, owner decision Q-7: a Japanese kicker would
 *   repeat the Japanese heading) is set in the display face, italic, untracked.
 */
export const kickerFace = (text: string): string =>
  textLang(text) === "ja" ? "t-jp-serif [letter-spacing:0.12em]" : "font-display italic";

export const Kicker = ({ text, className = "" }: { text: string; className?: string }) => (
  <span
    lang={textLang(text) === "ja" ? "ja" : undefined}
    className={`${kickerFace(text)} mb-3 flex items-center gap-3 text-[15px] leading-[22px] text-[color-mix(in_srgb,var(--foreground)_70%,transparent)] ${className}`}
  >
    <span aria-hidden="true" className="h-px w-8 shrink-0 bg-current" />
    {text}
  </span>
);

/** A heading with its kicker: pass as SectionHead's `title`. */
export const KickedTitle = ({ kicker, title }: { kicker: string; title: ReactNode }) => (
  <>
    <Kicker text={kicker} />
    {title}
  </>
);
