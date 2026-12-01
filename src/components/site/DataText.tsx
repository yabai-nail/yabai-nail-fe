"use client";

import { Fragment, type ElementType } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { dataLang } from "./data/model";

/** The trailing block number of a Japanese address: 1-10-18-4F, 901号, 2丁目3-10. */
const BLOCK_NUMBER = /[0-9０-９][0-9０-９\-－‐−丁目番地号階F]*$/;
/** A break is offered after each prefecture, city, ward, town or village. */
const AREA_END = /(?<=[都道府県市区町村])/;

/**
 * Inline address text that breaks where a Japanese reader expects (critique
 * item 24): a <wbr> after 都道府県市区町村, and the trailing block number kept
 * whole. The text itself is unchanged; wrap it in DataText or a lang="ja" link.
 */
export function AddressText({ text }: { text: string }) {
  const tail = BLOCK_NUMBER.exec(text);
  const head = tail ? text.slice(0, tail.index) : text;
  const areas = head.split(AREA_END);
  return (
    <>
      {areas.map((area, index) => (
        <Fragment key={index}>
          {index > 0 ? <wbr /> : null}
          {area}
        </Fragment>
      ))}
      {tail ? <span className="site-nowrap">{tail[0]}</span> : null}
    </>
  );
}

/**
 * Renders an API string. Every API string a user reads goes through it. It
 * sets lang when the text is in the other language than the page: lang="ja"
 * for kana or CJK on a vi page, lang="vi" for Vietnamese diacritics on a ja page.
 */
export function DataText({
  text,
  as: Tag = "span",
  className,
}: {
  text: string;
  as?: ElementType;
  className?: string;
}) {
  const locale = useSiteLocale();
  return (
    <Tag lang={dataLang(text, locale)} className={className}>
      {text}
    </Tag>
  );
}
