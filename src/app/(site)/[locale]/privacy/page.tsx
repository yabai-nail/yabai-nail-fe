import type { Metadata } from "next";
import { PrivacyDocumentVi } from "./privacy-document-vi";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư — Yabai Nail",
  description:
    "Cách ứng dụng Yabai Nail thu thập, sử dụng và bảo vệ thông tin của bạn.",
};

/**
 * The binding text is Vietnamese in both locales (owner decision, option A).
 * vi renders exactly the old DOM; elsewhere the document is marked lang="vi".
 */
export default async function PrivacyRoute({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  return (
    <main id="main" className="flex-1">
      {locale === "vi" ? (
        <PrivacyDocumentVi />
      ) : (
        <div lang="vi">
          <PrivacyDocumentVi />
        </div>
      )}
    </main>
  );
}
