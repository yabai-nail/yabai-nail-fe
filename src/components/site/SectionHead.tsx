import type { ReactNode } from "react";
import { TextLink } from "./TextLink";
import type { Href } from "./types";

/**
 * The section head row: the heading on the left line; from 1024 px the
 * one-line lead and an arrow link sit on the split line (column 7), on the
 * heading's baseline. Stacked below 1024. 48 px (32 on phone) to the content.
 */
export function SectionHead({
  id,
  title,
  lead,
  action,
  level = 2,
}: {
  id: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: { href: Href; label: string; ariaLabel?: string };
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="site-head">
      <Heading id={id} className={level === 1 ? "t-h1" : "t-h2"}>
        {title}
      </Heading>
      {lead || action ? (
        <div className="site-head-aside">
          {lead ? <p className="t-body measure">{lead}</p> : null}
          {action ? (
            <TextLink href={action.href} ariaLabel={action.ariaLabel} arrow className="site-nowrap site-target">
              {action.label}
            </TextLink>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
