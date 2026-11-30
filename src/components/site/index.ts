/**
 * Site-only primitives (plan.md section 3.1). Never import them from admin code.
 * Data adapters live in `@/components/site/data`, formatters in
 * `@/components/site/format`. The primitives that print words or pick a lang
 * read the page locale from the site provider (site-i18n plan section 4).
 */
export type { Href, PhotoRatio, Screens } from "./types";
export { SiteSection, SiteWrap } from "./Section";
export { SectionHead } from "./SectionHead";
export { PageHead } from "./PageHead";
export { ButtonLink, SiteButton } from "./Button";
export { TextLink, LinkArrow } from "./TextLink";
export { Photo, isOptimizableImage } from "./Photo";
export { PriceTag } from "./PriceTag";
export { RuledRows, type RuledRow } from "./RuledRows";
export { Skeleton, EmptyState, ErrorState } from "./States";
export { AddressText, DataText } from "./DataText";
export { ServiceName, splitServiceName } from "./ServiceName";
export { BranchFacts } from "./BranchFacts";
export { BranchSwitcher } from "./BranchSwitcher";
export { LanguageSwitcher, type LanguageSwitcherVariant } from "./LanguageSwitcher";
export { DataChunk, DurationText, LoadingText, NameList, NewTabText, RetryText, SITE_RICH_TAGS } from "./SiteText";

/** Source-level tier marker: every primitive here is pure. */
export const meta = { world: "pure", domain: "site" } as const;
