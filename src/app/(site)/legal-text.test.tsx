import { describe, expect, it } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import { AccountDeletionDocumentVi } from "./[locale]/account-deletion/account-deletion-document-vi";
import { PrivacyDocumentVi } from "./[locale]/privacy/privacy-document-vi";

// Captured from the unchanged legal pages at 7ab162a, before the visual redesign.
// Keep these literals fixed: only markup and styling may change on legal pages.
const PRIVACY_TEXT = "Yabai Nail Chính sách quyền riêng tư Cập nhật lần cuối: 06/10/2026 Tedo (“chúng tôi”) vận hành ứng dụng Yabai Nail (“ứng dụng”). Chính sách này giải thích chúng tôi thu thập, sử dụng và chia sẻ thông tin của bạn như thế nào khi bạn dùng ứng dụng. 1. Thông tin chúng tôi thu thập Thông tin tài khoản: số điện thoại, họ tên, email (dùng để xác nhận đặt lịch), mật khẩu (được mã hóa), ảnh đại diện nếu bạn tải lên. Dữ liệu đặt lịch: dịch vụ, chi nhánh, khung giờ và lịch sử cuộc hẹn. Tin nhắn &amp; hình ảnh: nội dung và ảnh bạn gửi khi trò chuyện với salon, và ảnh bạn gửi cho tính năng tư vấn mẫu bằng AI. Điểm thành viên và ưu đãi. Thông tin thiết bị &amp; thông báo: mã định danh thiết bị, mã thông báo đẩy, nền tảng (iOS/Android), ngôn ngữ và phiên bản ứng dụng — để gửi thông báo và nhắc lịch. Thư viện ảnh: chỉ truy cập khi bạn chủ động chọn ảnh để gửi. Chúng tôi không xem ảnh của bạn khi chưa được bạn chọn. Chúng tôi không thu thập vị trí của bạn. 2. Mục đích sử dụng Để tạo tài khoản và đăng nhập; xử lý đặt lịch và nhắc hẹn; trao đổi với bạn qua chat; cung cấp gợi ý mẫu nail bằng AI; quản lý điểm thành viên và ưu đãi; cải thiện và bảo mật dịch vụ. 3. Chia sẻ với bên thứ ba Chúng tôi không bán dữ liệu của bạn. Chúng tôi chỉ chia sẻ ở mức cần thiết với: Nhà cung cấp hạ tầng máy chủ và lưu trữ hình ảnh của chúng tôi; Nhà cung cấp dịch vụ AI, để xử lý ảnh và nội dung bạn gửi cho tính năng tư vấn mẫu; Dịch vụ gửi thông báo đẩy (ví dụ Google Firebase); Nhà cung cấp đăng nhập mạng xã hội, nếu bạn chọn đăng nhập bằng Google. 4. Lưu trữ &amp; bảo mật Dữ liệu được truyền qua kết nối mã hóa (HTTPS). Hình ảnh riêng tư trong chat chỉ truy cập được qua liên kết ký tạm thời, có thời hạn ngắn. Chúng tôi áp dụng các biện pháp hợp lý để bảo vệ dữ liệu của bạn. 5. Quyền của bạn Bạn có thể xem và chỉnh sửa thông tin cá nhân trong ứng dụng, và yêu cầu xóa tài khoản bất cứ lúc nào — xem hướng dẫn tại trang Yêu cầu xóa tài khoản . 6. Trẻ em Ứng dụng không hướng đến trẻ em dưới 16 tuổi và chúng tôi không cố ý thu thập dữ liệu của trẻ em. 7. Thay đổi chính sách Chúng tôi có thể cập nhật chính sách này. Mọi thay đổi sẽ được đăng tại trang này kèm ngày cập nhật mới. 8. Liên hệ Tedo — Yabai Nail Email hỗ trợ: yabainail@gmail.com";
const ACCOUNT_DELETION_TEXT = "Yabai Nail Yêu cầu xóa tài khoản Bạn có thể yêu cầu xóa tài khoản Yabai Nail và dữ liệu liên quan bằng một trong hai cách dưới đây. Cách 1 — Trong ứng dụng (nhanh nhất) 1. Mở ứng dụng Yabai Nail và đăng nhập. 2. Vào Hồ sơ → Cài đặt . 3. Chọn Xóa tài khoản và xác nhận. Cách 2 — Qua email Gửi email tới địa chỉ bên dưới với tiêu đề “Yêu cầu xóa tài khoản” , kèm số điện thoại đã đăng ký. Chúng tôi xử lý trong vòng 30 ngày . yabainail@gmail.com Dữ liệu sẽ bị xóa Thông tin tài khoản (số điện thoại, họ tên, email, ảnh đại diện), lịch sử trò chuyện và ảnh đã gửi, mẫu nail đã lưu, cùng các tùy chọn cá nhân. Dữ liệu được giữ lại Một số bản ghi đặt lịch và giao dịch có thể được lưu giữ trong thời gian pháp luật (kế toán, thuế) yêu cầu, sau đó sẽ bị xóa hoặc ẩn danh. Xem thêm Chính sách quyền riêng tư . Mọi thắc mắc về dữ liệu, liên hệ yabainail@gmail.com.";

const legalText = (markup: string) =>
  markup.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const links = (markup: string) =>
  Array.from(markup.matchAll(/href="([^"]*)"/g), (match) => match[1]);

describe("legal text freeze", () => {
  it("preserves every privacy word, date and link", () => {
    const markup = renderSite(<PrivacyDocumentVi />, { locale: "vi" });
    expect(legalText(markup)).toBe(PRIVACY_TEXT);
    expect(links(markup)).toEqual(["/vi/account-deletion","mailto:yabainail@gmail.com"]);
  });

  it("preserves every account-deletion word, deadline and link", () => {
    const markup = renderSite(<AccountDeletionDocumentVi />, { locale: "vi" });
    expect(legalText(markup)).toBe(ACCOUNT_DELETION_TEXT);
    expect(links(markup)).toEqual(["mailto:yabainail@gmail.com?subject=Y%C3%AAu%20c%E1%BA%A7u%20x%C3%B3a%20t%C3%A0i%20kho%E1%BA%A3n","/vi/privacy"]);
  });
});
