import { Skeleton } from "@/components/site";

import type { FactsModel } from "./home-model";
import { TextPieces } from "./TextPieces";

/**
 * The decision facts (critique item 5): the walk from the station, the latest
 * closing time, the warranty and the payments. Each value is set in the display
 * face, its label under it; each comes from the data and is left out when the
 * data is missing. A list, value first, so each item reads as one phrase.
 */
export const FactsBand = ({ facts, className = "" }: { facts: FactsModel; className?: string }) => {
  if (facts.status === "hidden") return null;
  const band = `site-rule-top site-rule-bottom grid grid-cols-2 gap-x-6 gap-y-6 py-6 sm:grid-cols-4 lg:grid-cols-2 lg:py-6 xl:grid-cols-4 ${className}`;
  if (facts.status !== "ready") {
    return (
      <div aria-hidden="true" className={band}>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} shape="block" className="min-h-16" />
        ))}
      </div>
    );
  }
  return (
    <ul className={band}>
      {facts.cells.map((cell) => (
        <li key={cell.key}>
          <span className="font-display block text-[28px] leading-[34px] whitespace-nowrap text-foreground italic tabular-nums lg:text-[32px] lg:leading-10">
            {cell.value}
          </span>{" "}
          {cell.label.length > 0 ? (
            <span className="t-small mt-1 block text-muted">
              <TextPieces pieces={cell.label} />
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
};
