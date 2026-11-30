"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useSiteLocale } from "@/i18n/site/use-site-locale";
import { formatPrice } from "./format";

/**
 * A yen price (formatPrice: vi `¥10.980`, ja `¥10,980`). A sale price comes
 * first, with the original struck through in --muted and a hidden
 * common.price.original. A prefix is one message with <prefix> and <amount>
 * tags, so ja can put it after the amount: `từ ¥7.980` / `¥7,980〜`.
 */
export function PriceTag({
  price,
  sale,
  prefix,
  size = "md",
}: {
  price: number;
  sale?: { price: number; endsAt: string | null } | null;
  prefix?: "from" | "indicative";
  size?: "md" | "lg";
}) {
  const t = useTranslations("site.common.price");
  const locale = useSiteLocale();
  const onSale = sale && sale.price < price ? sale : null;
  const current = formatPrice(onSale ? onSale.price : price, locale);
  const tags = {
    prefix: (chunks: ReactNode) => <span className="site-price-prefix">{chunks}</span>,
    amount: (chunks: ReactNode) => <span className="site-price-amount">{chunks}</span>,
  };
  return (
    <span className="t-price" data-size={size === "lg" ? "lg" : undefined}>
      {prefix === "from" ? (
        t.rich("from", { price: current, ...tags })
      ) : prefix === "indicative" ? (
        t.rich("indicative", { price: current, ...tags })
      ) : (
        <span className="site-price-amount">{current}</span>
      )}
      {onSale ? (
        <>
          {" "}
          <s className="site-price-was">
            <span className="sr-only">{t("original")} </span>
            {formatPrice(price, locale)}
          </s>
        </>
      ) : null}
    </span>
  );
}
