import { SiteButton } from "./Button";
import { RetryText } from "./SiteText";
import { TextLink } from "./TextLink";
import type { Href, PhotoRatio } from "./types";

/**
 * A static loading block on --surface-secondary, at the final size of the
 * content, aria-hidden and without shimmer (design.md section 8).
 * `line` is one text line (1lh tall), `lines` a paragraph (last line 60 %),
 * `block` a box the caller sizes, `photo` a ratio frame.
 */
export function Skeleton({
  shape,
  lines = 3,
  ratio = "1/1",
  className,
}: {
  shape: "line" | "lines" | "block" | "photo";
  lines?: number;
  ratio?: PhotoRatio;
  className?: string;
}) {
  const cx = (base: string) => [base, className].filter(Boolean).join(" ");
  if (shape === "lines") {
    return (
      <span aria-hidden="true" className={cx("site-skel-lines")}>
        {Array.from({ length: Math.max(1, lines) }, (_, index) => (
          <span key={index} className="site-skel site-skel--line" />
        ))}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      data-ratio={shape === "photo" ? ratio : undefined}
      className={cx(`site-skel site-skel--${shape}`)}
    />
  );
}

/** One .t-name line, an optional .t-body line, at most one TextLink. Never a sample or placeholder. */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: { href: Href; label: string };
}) {
  return (
    <div className="site-state">
      <p className="t-name">{title}</p>
      {body ? <p className="t-body site-state-body measure">{body}</p> : null}
      {action ? (
        <TextLink href={action.href} arrow className="site-target">
          {action.label}
        </TextLink>
      ) : null}
    </div>
  );
}

/** One load-error line in ink, plus a secondary common.states.retry button that calls `onRetry`. role="status", not alert. */
export function ErrorState({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div role="status" className="site-state">
      <p className="t-name">{title}</p>
      <SiteButton variant="secondary" onClick={onRetry}>
        <RetryText />
      </SiteButton>
    </div>
  );
}
