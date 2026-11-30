import { formatMoney } from "@/lib/admin-format";

const PREFIX = { from: "từ ", indicative: "Giá tham khảo " } as const;

/**
 * A yen price (`formatMoney`, read-only use). A sale price comes first, with
 * the original struck through in --muted and a hidden "giá gốc".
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
  const onSale = sale && sale.price < price ? sale : null;
  return (
    <span className="t-price" data-size={size === "lg" ? "lg" : undefined}>
      {prefix ? <span className="site-price-prefix">{PREFIX[prefix]}</span> : null}
      <span className="site-price-amount">{formatMoney(onSale ? onSale.price : price)}</span>
      {onSale ? (
        <>
          {" "}
          <s className="site-price-was">
            <span className="sr-only">giá gốc </span>
            {formatMoney(price)}
          </s>
        </>
      ) : null}
    </span>
  );
}
