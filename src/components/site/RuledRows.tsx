"use client";

import { Link } from "@/i18n/site/navigation";
import type { ReactNode } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { dataLang } from "./data/model";
import { ServiceName } from "./ServiceName";
import type { Href } from "./types";

export type RuledRow = {
  key: string;
  /** API text (lang="ja" applied inside; drawn through ServiceName, critique item 16). */
  title: string;
  /** The whole row becomes a link (the title link is stretched over the row). */
  href?: Href;
  ariaLabel?: string;
  /** Muted line(s) under the title. */
  meta?: ReactNode;
  /** Right column: PriceTag, TextLink. It sits above a row link and stays clickable. */
  aside?: ReactNode;
  /** Left thumbnail: <Photo ratio="1/1" …/>. Width: --site-row-media (96 px, 120 px from 640). */
  media?: ReactNode;
};

/** The price list: rows closed by a 1 px --site-rule, none above the first; 64 px or more each. */
export function RuledRows({ rows, className }: { rows: ReadonlyArray<RuledRow>; className?: string }) {
  const locale = useSiteLocale();
  return (
    <ul className={["site-rows", className].filter(Boolean).join(" ")}>
      {rows.map((row) => {
        const title = (
          <span className="site-row-title" lang={dataLang(row.title, locale)}>
            <ServiceName name={row.title} textClassName="site-row-title-text" />
          </span>
        );
        return (
          <li key={row.key} className="site-row">
            {row.media ? <div className="site-row-media">{row.media}</div> : null}
            <div className="site-row-text">
              {row.href ? (
                <Link href={row.href} aria-label={row.ariaLabel} className="site-row-link">
                  {title}
                </Link>
              ) : (
                title
              )}
              {row.meta ? <div className="site-row-meta t-small">{row.meta}</div> : null}
            </div>
            {row.aside ? <div className="site-row-aside">{row.aside}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
