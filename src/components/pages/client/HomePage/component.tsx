import { CollectionSection } from "./CollectionSection";
import { GuideSection } from "./GuideSection";
import { HeroSection } from "./HeroSection";
import type { HomeModel } from "./home-model";
import { PricesSection } from "./PricesSection";
import { PromotionsSection } from "./PromotionsSection";
import { ReviewsSection } from "./ReviewsSection";
import { VisitSection } from "./VisitSection";
import { WhySection } from "./WhySection";

export type HomePageProps = {
  readonly model: HomeModel;
  /** Retries the branch list (the visit section's error state). */
  readonly onRetryBranches: () => void;
  /** Retries the branch list and the price list (the prices section's error state). */
  readonly onRetryPrices: () => void;
};

/**
 * Draw the customer home page, the premium landing, from its view model.
 * Every section is a direct child of <main>, in the order that sells
 * (critique item 9): the offer and its decision facts, the work, what it
 * costs, the reasons, where to go, real reviews and promotions when they
 * exist, then how to book with the questions people ask. The shell's footer
 * close is the final booking call.
 */
export const _HomePage = ({ model, onRetryBranches, onRetryPrices }: HomePageProps) => (
  <main id="main" className="flex flex-1 flex-col">
    <HeroSection hero={model.hero} facts={model.facts} />
    <CollectionSection collection={model.collection} facts={model.facts} />
    <PricesSection prices={model.prices} onRetry={onRetryPrices} />
    <WhySection why={model.why} />
    <VisitSection visit={model.visit} onRetry={onRetryBranches} />
    <ReviewsSection reviews={model.reviews} />
    <PromotionsSection promotions={model.promotions} />
    <GuideSection guide={model.guide} />
  </main>
);

export const meta = { world: "pure", domain: "home" } as const;
