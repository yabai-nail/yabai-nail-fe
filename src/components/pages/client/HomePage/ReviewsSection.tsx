import { useTranslations } from "next-intl";

import { DataText, Photo, SITE_RICH_TAGS, SectionHead, SiteSection } from "@/components/site";
import type { SiteReview } from "@/components/site/data";
import { formatDate } from "@/components/site/format";
import { useSiteLocale } from "@/i18n/site/use-site-locale";

import type { ReviewsModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const Avatar = ({ review }: { review: SiteReview }) =>
  review.avatarUrl ? (
    <div className="w-10 shrink-0">
      <Photo src={review.avatarUrl} alt="" ratio="1/1" sizes="40px" />
    </div>
  ) : (
    <span
      aria-hidden="true"
      className="t-name flex size-10 shrink-0 items-center justify-center bg-surface-secondary"
    >
      {Array.from(review.name.trim())[0] ?? ""}
    </span>
  );

const ReviewCard = ({ review }: { review: SiteReview }) => {
  const t = useTranslations("site.home.reviews");
  const locale = useSiteLocale();
  return (
    <article className="site-rule-top col-span-12 pt-6 sm:col-span-6 lg:col-span-4">
      <div className="flex items-center gap-4">
        <Avatar review={review} />
        <div>
          <DataText text={review.name} as="h3" className="t-name" />
          <p className="t-small text-muted">
            {t("rating", { rating: review.rating, date: formatDate(review.createdAt, locale) })}
          </p>
        </div>
      </div>
      <DataText text={review.comment} as="p" className="t-body mt-4" />
      {review.reply ? (
        <p className="t-body mt-4 text-muted">{t.rich("reply", { ...SITE_RICH_TAGS, reply: review.reply })}</p>
      ) : null}
    </article>
  );
};

/** Real reviews only; nothing at all while there are none (today). */
export const ReviewsSection = ({ reviews }: { reviews: ReviewsModel }) => {
  const t = useTranslations("site.home.reviews");
  if (!reviews.show) return null;
  return (
    <SiteSection id="reviews" labelledBy="reviews-title" h={1}>
      <SectionHead id="reviews-title" title={<KickedTitle kicker={t("kicker")} title={t("title")} />} />
      <div className="site-grid gap-y-6">
        {reviews.reviews.map((review) => (
          <ReviewCard key={review.key} review={review} />
        ))}
      </div>
    </SiteSection>
  );
};
