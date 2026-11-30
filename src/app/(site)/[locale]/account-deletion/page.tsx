import type { Metadata } from "next";
import { AccountDeletionDocumentVi } from "./account-deletion-document-vi";

export const metadata: Metadata = {
  title: "Yêu cầu xóa tài khoản — Yabai Nail",
  description:
    "Cách yêu cầu xóa tài khoản Yabai Nail và dữ liệu liên quan của bạn.",
};

/**
 * The binding text is Vietnamese in both locales (owner decision, option A).
 * vi renders exactly the old DOM; elsewhere the document is marked lang="vi".
 */
export default async function AccountDeletionRoute({ params }: PageProps<"/[locale]/account-deletion">) {
  const { locale } = await params;
  return (
    <main id="main" className="flex-1">
      {locale === "vi" ? (
        <AccountDeletionDocumentVi />
      ) : (
        <div lang="vi">
          <AccountDeletionDocumentVi />
        </div>
      )}
    </main>
  );
}
