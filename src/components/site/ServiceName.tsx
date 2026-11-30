"use client";

import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { dataLang } from "./data/model";

/** A leading emoji run (with its joiners and variation selectors) and a 【tag】, then any spaces. */
const LEADING_TAG = /^[\p{Extended_Pictographic}‍️\s]*【([^】]+)】\s*/u;

/**
 * Display-only split of an API service name (critique item 16): a leading
 * emoji plus 【tag】 becomes a tag line (the emoji is dropped visually), and the
 * rest splits after each ★ into phrases that never break inside. A name
 * without a tag keeps its emoji. The API string itself is never changed.
 */
export function splitServiceName(name: string): { tag: string | null; phrases: string[] } {
  const match = LEADING_TAG.exec(name);
  const rest = match ? name.slice(match[0].length) : name;
  if (!rest.trim()) return { tag: null, phrases: [name] };
  return {
    tag: match ? match[1].trim() : null,
    phrases: rest.split(/(?<=★)/).filter((phrase) => phrase.length > 0),
  };
}

/**
 * A service name as Japanese readers expect it to break: the tag on its own
 * t-label line, then phrases kept whole (inline-block, plus `auto-phrase` /
 * `strict` line breaking on Japanese). Screen readers get the whole API
 * string; the visual split is aria-hidden. A plain name renders as it is.
 * `textClassName` goes on the phrases' wrapper (RuledRows draws its hover
 * underline there).
 */
export function ServiceName({ name, textClassName }: { name: string; textClassName?: string }) {
  const locale = useSiteLocale();
  const { tag, phrases } = splitServiceName(name);
  if (!tag && phrases.length <= 1) return <span className={textClassName}>{name}</span>;
  return (
    <span lang={dataLang(name, locale)} className="site-svc">
      <span className="sr-only">{name}</span>
      <span aria-hidden="true">
        {tag ? <span className="t-label site-svc-tag">{tag}</span> : null}
        <span className={textClassName}>
          {phrases.map((phrase, index) => (
            <span key={index} className="site-svc-phrase">
              {phrase}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
