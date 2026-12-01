import { Link } from "@/i18n/site/navigation";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { Href } from "./types";

const buttonClassName = (variant: "primary" | "secondary", block: boolean | undefined, className?: string) =>
  ["site-btn", `site-btn--${variant}`, block ? "site-btn--block" : null, className].filter(Boolean).join(" ");

/**
 * The one button system (design.md section 6): `primary` filled accent,
 * `secondary` outline; 48 px high; full width under 640 when `block`.
 */
export function ButtonLink({
  href,
  variant = "primary",
  block,
  ariaCurrent,
  onNavigate,
  className,
  children,
}: {
  href: Href;
  variant?: "primary" | "secondary";
  block?: boolean;
  ariaCurrent?: "page" | "true";
  onNavigate?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={ariaCurrent}
      onNavigate={onNavigate}
      className={buttonClassName(variant, block, className)}
    >
      {children}
    </Link>
  );
}

/** The button-element twin of ButtonLink. Callers MUST pass onClick or type="submit" (ui:check). */
export function SiteButton({
  variant = "primary",
  block,
  className,
  type = "button",
  ...props
}: ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "secondary";
  block?: boolean;
}) {
  return (
    <button // ui-check: allow the handler comes from the caller's props, which must pass onClick or type="submit"
      type={type}
      {...props}
      className={buttonClassName(variant, block, className)}
    />
  );
}
