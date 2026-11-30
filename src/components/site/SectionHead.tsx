import type { ReactNode } from "react";
import { TextLink } from "./TextLink";
import type { Href } from "./types";

/**
 * The section head row (critique item 11): the heading, then the lead 24 px
 * under it in the same left column (max 48ch); from 1024 px the arrow link
 * sits alone at the right, on the heading's baseline. Stacked below 1024.
 * 48 px (32 on phone) to the content.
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
      <div className="site-head-main">
        <Heading id={id} className={level === 1 ? "t-h1" : "t-h2"}>
          {title}
        </Heading>
        {lead ? <p className="t-lead site-head-lead">{lead}</p> : null}
      </div>
      {action ? (
        <div className="site-head-action">
          <TextLink href={action.href} ariaLabel={action.ariaLabel} arrow className="site-nowrap site-target">
            {action.label}
          </TextLink>
        </div>
      ) : null}
    </div>
  );
}
