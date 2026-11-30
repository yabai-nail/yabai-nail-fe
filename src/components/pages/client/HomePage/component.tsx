import { BookingGuideSection } from "./BookingGuideSection";
import { GallerySection } from "./GallerySection";
import { HeroSection } from "./HeroSection";
import type { HomeModel } from "./home-model";
import { PricesSection } from "./PricesSection";
import { ReviewsSection } from "./ReviewsSection";
import { VisitSection } from "./VisitSection";

export type HomePageProps = {
  readonly model: HomeModel;
  /** Retries the branch list (the visit section's error state). */
  readonly onRetryBranches: () => void;
  /** Retries the branch list and the price list (the prices section's error state). */
  readonly onRetryPrices: () => void;
};

/**
 * Draw the customer home page (design.md section 7.2) from its view model.
 * Every section is a direct child of <main>, in page order.
 */
export const _HomePage = ({ model, onRetryBranches, onRetryPrices }: HomePageProps) => (
  <main id="main" className="flex flex-1 flex-col">
    <HeroSection hero={model.hero} />
    <VisitSection visit={model.visit} onRetry={onRetryBranches} />
    <PricesSection prices={model.prices} onRetry={onRetryPrices} />
    <GallerySection gallery={model.gallery} />
    <ReviewsSection reviews={model.reviews} />
    <BookingGuideSection />
  </main>
);

export const meta = { world: "pure", domain: "home" } as const;
