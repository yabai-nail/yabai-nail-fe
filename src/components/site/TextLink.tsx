import { Link } from "@/i18n/site/navigation";
import type { ReactNode } from "react";
import { NewTabText } from "./SiteText";
import type { Href } from "./types";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** A drawn arrow, inheriting the link colour. */
export function LinkArrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="site-link-arrow"
    >
      <path d="M2.5 8h10.5M9 4l4 4-4 4" />
    </svg>
  );
}

/**
 * The drawn-underline link (design.md section 4.5). A URL with a scheme
 * (`https:`, `tel:`, `mailto:`) renders a plain <a>; `external` adds
 * target=_blank, rel=noopener noreferrer and a hidden common.a11y.newTab.
 */
export function TextLink({
  href,
  children,
  arrow,
  external,
  tone = "accent",
  ariaLabel,
  lang,
  className,
}: {
  href: Href;
  children: ReactNode;
  arrow?: boolean;
  external?: boolean;
  tone?: "accent" | "ink";
  ariaLabel?: string;
  lang?: "ja" | "vi";
  className?: string;
}) {
  const classes = ["site-link", tone === "ink" ? "site-link--ink" : null, className].filter(Boolean).join(" ");
  const body = (
    <>
      <span className="site-link-text">{children}</span>
      {arrow ? <LinkArrow /> : null}
      {external ? (
        <span className="sr-only">
          {" "}
          <NewTabText />
        </span>
      ) : null}
    </>
  );

  if (typeof href === "string" && (external || SCHEME.test(href))) {
    return (
      <a
        href={href}
        aria-label={ariaLabel}
        lang={lang}
        className={classes}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {body}
      </a>
    );
  }

  return (
    <Link href={href} aria-label={ariaLabel} lang={lang} className={classes}>
      {body}
    </Link>
  );
}
