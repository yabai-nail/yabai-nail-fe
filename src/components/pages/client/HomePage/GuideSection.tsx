import { useTranslations } from "next-intl";

import { ButtonLink, SectionHead, SiteSection } from "@/components/site";
import { textLang } from "@/components/site/data";

import type { GuideModel } from "./home-model";
import { KickedTitle } from "./Kicker";

/** A translator over site.home.guide. */
type GuideT = (key: string, values?: Record<string, string | number>) => string;

/** The three booking steps, in order. */
export const guideSteps = (t: GuideT) => [
  { title: t("steps.service.title"), body: t("steps.service.body") },
  { title: t("steps.staff.title"), body: t("steps.staff.body") },
  { title: t("steps.confirm.title"), body: t("steps.confirm.body") },
];

/**
 * Questions about the process only: booking, what to expect, changing a
 * booking. Answers state only what the booking code and the data say; the
 * duration is the featured sets' range (review R-3).
 */
export const faqItems = (t: GuideT, duration: GuideModel["duration"]) => [
  { question: t("faq.account.question"), answer: t("faq.account.answer"), short: true },
  {
    question: t("faq.duration.question"),
    answer: duration
      ? t("faq.duration.answerRange", { min: duration.min, max: duration.max })
      : t("faq.duration.answer"),
    short: true,
  },
  // Left out at 1024–1279 only, where four answers beside the steps overrun one
  // 1024×768 screen; it is advice, not a booking fact.
  { question: t("faq.prepare.question"), answer: t("faq.prepare.answer"), short: false },
  { question: t("faq.change.question"), answer: t("faq.change.answer"), short: true },
];

/**
 * The booking guide (critique item 9): how to book and the questions people ask
 * before booking, in one section with no decorative photograph. From 1024 the
 * three ruled steps and the booking button sit on the left 5 columns, the four
 * open answers on the right 7; stacked below 1024, where each numeral sits
 * above its title so every text block starts on the left line.
 */
export const GuideSection = ({ guide }: { guide: GuideModel }) => {
  const t = useTranslations("site.home.guide");
  const faqKicker = t("faqKicker");
  return (
  <SiteSection
    id="booking-guide"
    labelledBy="booking-guide-title"
    h={1}
    ht={2}
    // On desktop screens under 860 px tall the lead is left out, so the steps and answers fit one screen.
    className="[@media(min-width:1024px)_and_(max-height:859.98px)]:[&_.site-head-lead]:hidden"
  >
    <SectionHead
      id="booking-guide-title"
      title={<KickedTitle kicker={t("kicker")} title={t("title")} />}
      lead={t("lead")}
    />
    <div className="site-grid gap-y-12">
      <div className="col-span-12 lg:col-span-5">
        <ol>
          {guideSteps(t).map((step, index) => (
            <li
              key={step.title}
              className="site-rule-top py-4 first:border-t-0 first:pt-0 lg:grid lg:grid-cols-[56px_1fr] lg:gap-x-4 lg:max-xl:py-3"
            >
              <span aria-hidden="true" className="font-display block text-[56px] leading-[56px] text-foreground italic lg:row-span-2">
                {index + 1}
              </span>
              <h3 className="t-name">{step.title}</h3>
              <p className="t-body measure mt-1 text-pretty">{step.body}</p>
            </li>
          ))}
        </ol>
        {/* Under the steps, except at 1024–1279, where it closes the answers instead
            so both columns fit one 1024×768 screen. */}
        <div className="mt-6 lg:max-xl:hidden">
          <ButtonLink href={guide.bookingHref} block>
            {t("action")}
          </ButtonLink>
        </div>
      </div>

      <div className="col-span-12 lg:col-span-7">
        <h3 className="t-name flex items-center gap-3">
          {t("faqTitle")}
          {/* Japanese beside the vi heading; a Latin word beside the ja one (Q-7). */}
          <span
            lang={textLang(faqKicker) === "ja" ? "ja" : undefined}
            className={`${textLang(faqKicker) === "ja" ? "t-jp-serif" : "font-display italic"} t-small text-muted`}
          >
            {faqKicker}
          </span>
        </h3>
        <dl className="mt-4">
          {faqItems(t, guide.duration).map((item) => (
            <div
              key={item.question}
              className={`site-rule-top py-3 xl:py-4 ${item.short ? "" : "lg:max-xl:hidden"}`}
            >
              <dt className="t-body font-medium">{item.question}</dt>
              <dd className="t-body measure mt-1 text-pretty">{item.answer}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 hidden lg:max-xl:block">
          <ButtonLink href={guide.bookingHref}>{t("action")}</ButtonLink>
        </div>
      </div>
    </div>
  </SiteSection>
  );
};
