"use client";

import { useTranslations } from "next-intl";
import { Fragment, isValidElement, memo, type ReactNode } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { dataLang } from "./data/model";
import { DataText } from "./DataText";
import { formatDuration } from "./format";

/**
 * The shared words of the primitives (site.common), as tiny client leaves, so
 * the primitives themselves stay hook-free and render from Server Components.
 */

// memo() also keeps them out of tests that expand a primitive's element tree
// by calling its function components outside a render.

/** "Đang tải…" / "読み込み中…". */
export const LoadingText = memo(function LoadingText() {
  const t = useTranslations("site.common.states");
  return t("loading");
});

/** "Thử lại" / "再読み込み". */
export const RetryText = memo(function RetryText() {
  const t = useTranslations("site.common.states");
  return t("retry");
});

/** "180 phút" / "180分"; nothing for zero (formatDuration in the page locale). */
export function DurationText({ minutes }: { minutes: number }) {
  return formatDuration(minutes, useSiteLocale());
}

/** "(mở trong thẻ mới)" / "（新しいタブで開きます）". */
export const NewTabText = memo(function NewTabText() {
  const t = useTranslations("site.common.a11y");
  return t("newTab");
});

const plainText = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(plainText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return plainText(node.props.children);
  return "";
};

/** API text inside a message (the `<name>` tag): lang set when it is in the other language. */
export function DataChunk({ children }: { children: ReactNode }) {
  const locale = useSiteLocale();
  return <span lang={dataLang(plainText(children), locale)}>{children}</span>;
}

/**
 * The rich-tag renderers for t.rich (plan sections 3.2 and 8):
 * - `<ph>` a phrase that never breaks inside (iOS Safari has no auto-phrase);
 * - `<name>` API text, tagged with its language when it differs from the page;
 * - `<strong>` emphasis.
 * Use: spread it into the values of t.rich, next to the message's own arguments.
 */
export const SITE_RICH_TAGS = {
  ph: (chunks: ReactNode) => <span className="site-ph">{chunks}</span>,
  name: (chunks: ReactNode) => <DataChunk>{chunks}</DataChunk>,
  strong: (chunks: ReactNode) => <strong>{chunks}</strong>,
};

/**
 * A list of API names joined the locale's way (Intl.ListFormat): "A, B và C"
 * / "A、B、C". Each name goes through DataText, so it keeps its own lang.
 */
export function NameList({ names }: { names: ReadonlyArray<string> }) {
  const locale = useSiteLocale();
  if (names.length === 0) return null;
  const parts = new Intl.ListFormat(locale, { type: "conjunction" }).formatToParts(names);
  let index = 0;
  return (
    <>
      {parts.map((part, key) =>
        part.type === "element" ? (
          <DataText key={key} text={names[index++] ?? part.value} />
        ) : (
          <Fragment key={key}>{part.value}</Fragment>
        ),
      )}
    </>
  );
}
