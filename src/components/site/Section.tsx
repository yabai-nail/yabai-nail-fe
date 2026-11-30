import type { CSSProperties, ReactNode } from "react";
import { LoadingText } from "./SiteText";
import type { Screens } from "./types";

const cx = (...names: ReadonlyArray<string | false | null | undefined>) => names.filter(Boolean).join(" ");

/**
 * The 1200 px wrap with the site gutters (design.md section 4.3). It also
 * carries the class `wrap`, which the design-taste-frontend checkers use to
 * find the page container (plan.md section 5.4). No CSS targets `.wrap`.
 */
export function SiteWrap({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("site-wrap", "wrap", className)}>{children}</div>;
}

/**
 * <section class="site-section"> → <SiteWrap>. On home it MUST be a direct
 * child of <main> (the checker frames main > section). While `busy`, it is
 * aria-busy and announces a visually hidden common.states.loading.
 */
export function SiteSection({
  id,
  labelledBy,
  tone = "base",
  h,
  ht,
  hm,
  busy,
  className,
  children,
}: {
  id?: string;
  labelledBy?: string;
  tone?: "base" | "alt";
  h?: Screens;
  ht?: Screens;
  hm?: Screens;
  busy?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const style: Record<string, number> = {};
  if (h) {
    style["--h"] = h;
    style["--ht"] = ht ?? h;
  }
  if (hm) style["--hm"] = hm;
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      aria-busy={busy ? true : undefined}
      data-tone={tone === "alt" ? "alt" : undefined}
      data-h={h ? "" : undefined}
      data-hm={hm ? "" : undefined}
      style={Object.keys(style).length ? (style as CSSProperties) : undefined}
      className={cx("site-section", className)}
    >
      <SiteWrap>
        {busy ? (
          <p role="status" className="sr-only">
            <LoadingText />
          </p>
        ) : null}
        {children}
      </SiteWrap>
    </section>
  );
}
