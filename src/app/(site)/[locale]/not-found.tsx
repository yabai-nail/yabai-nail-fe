"use client";

import { useLocale } from "next-intl";
import { EmptyState, SiteSection } from "@/components/site";

// P-1 bridge: P-2 moves these two lines to the common.notFound catalogue keys.
const COPY = {
  ja: { title: "ページが見つかりません。", home: "トップページへ" },
  vi: { title: "Không tìm thấy trang này.", home: "Về trang chủ" },
} as const;

/** The site 404, inside the shell: /<locale>/nope and notFound() in a site page. */
export default function SiteNotFound() {
  const copy = useLocale() === "ja" ? COPY.ja : COPY.vi;
  return (
    <main id="main" className="flex-1">
      <SiteSection>
        <EmptyState title={copy.title} action={{ href: "/", label: copy.home }} />
      </SiteSection>
    </main>
  );
}
