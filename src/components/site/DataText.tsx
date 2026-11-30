import type { ElementType } from "react";
import { textLang } from "./data/model";

/** Renders an API string, adding lang="ja" when it holds kana or CJK. Every API string a user reads goes through it. */
export function DataText({
  text,
  as: Tag = "span",
  className,
}: {
  text: string;
  as?: ElementType;
  className?: string;
}) {
  return (
    <Tag lang={textLang(text)} className={className}>
      {text}
    </Tag>
  );
}
