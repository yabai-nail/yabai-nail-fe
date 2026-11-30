import { CollectionSection } from "./CollectionSection";
import { FaqSection } from "./FaqSection";
import { HeroSection } from "./HeroSection";
import type { HomeModel } from "./home-model";
import { PricesSection } from "./PricesSection";
import { PromotionsSection } from "./PromotionsSection";
import { ReviewsSection } from "./ReviewsSection";
import { StepsSection } from "./StepsSection";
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
 * Every section is a direct child of <main>, in page order: the offer and its
 * proof, the work, the reasons, the booking steps, the prices, the branches,
 * real reviews and promotions when they exist, the questions. The shell's
 * footer close is the final booking call.
 */
export const _HomePage = ({ model, onRetryBranches, onRetryPrices }: HomePageProps) => (
  <main id="main" className="flex flex-1 flex-col">
    <HeroSection hero={model.hero} proof={model.proof} />
    <CollectionSection collection={model.collection} />
    <WhySection why={model.why} />
    <StepsSection steps={model.steps} />
    <PricesSection prices={model.prices} onRetry={onRetryPrices} />
    <VisitSection visit={model.visit} onRetry={onRetryBranches} />
    <ReviewsSection reviews={model.reviews} />
    <PromotionsSection promotions={model.promotions} />
    <FaqSection faq={model.faq} />
  </main>
);

export const meta = { world: "pure", domain: "home" } as const;
