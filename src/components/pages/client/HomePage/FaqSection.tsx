import { Photo, SectionHead, SiteSection, Skeleton } from "@/components/site";

import { homeCopy } from "./home-copy";
import type { FaqModel } from "./home-model";
import { KickedTitle } from "./Kicker";

const COPY = homeCopy.faq;
const PHOTO_SIZES = "(min-width:1280px) 486px, (min-width:640px) 40vw, 100vw";

/**
 * Questions about the process only: booking, what to expect, changing a
 * booking. Answers state only what the booking code and the data say.
 */
export const faqItems = (duration: FaqModel["duration"]) => [
  COPY.account,
  {
    question: COPY.duration.question,
    answer: duration ? COPY.duration.answerRange(duration.min, duration.max) : COPY.duration.answer,
  },
  COPY.prepare,
  COPY.change,
];

/** The questions on the left 7 columns, every answer open (no accordion). */
const QuestionList = ({ faq }: { faq: FaqModel }) => (
  <dl className={faq.photo === null ? "col-span-12" : "col-span-12 sm:col-span-7"}>
    {faqItems(faq.duration).map((item) => (
      <div key={item.question} className="site-rule-top py-4 first:border-t-0 first:pt-0 xl:py-5 xl:first:pt-0">
        <dt className="t-name">{item.question}</dt>
        <dd className="t-body measure mt-2 text-pretty">{item.answer}</dd>
      </div>
    ))}
  </dl>
);

export const FaqSection = ({ faq }: { faq: FaqModel }) => (
  <SiteSection id="faq" labelledBy="faq-title" h={1} ht={1} hm={2} busy={faq.photo === undefined}>
    <SectionHead
      id="faq-title"
      title={<KickedTitle kicker={COPY.kicker} title={COPY.title} />}
      lead={COPY.lead}
    />
    <div className="site-grid gap-y-6">
      <QuestionList faq={faq} />
      {faq.photo === null ? null : (
        <div className="col-span-12 sm:col-span-5">
          {faq.photo ? (
            <Photo
              src={faq.photo.src}
              alt={faq.photo.alt}
              ratio="1/1"
              sizes={PHOTO_SIZES}
              href={faq.photo.href}
              linkLabel={faq.photo.linkLabel}
            />
          ) : (
            <Skeleton shape="photo" ratio="1/1" />
          )}
        </div>
      )}
    </div>
  </SiteSection>
);
