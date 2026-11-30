"use client";

import { useTranslations } from "next-intl";
import { EmptyState, SiteSection } from "@/components/site";

/** The site 404, inside the shell: /<locale>/nope and notFound() in a site page. */
export default function SiteNotFound() {
  const t = useTranslations("site.common.notFound");
  return (
    <main id="main" className="flex-1">
      <SiteSection>
        <EmptyState title={t("title")} action={{ href: "/", label: t("home") }} />
      </SiteSection>
    </main>
  );
}
