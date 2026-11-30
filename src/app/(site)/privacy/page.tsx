import type { Metadata } from "next";
import { PageHead, SiteWrap, TextLink } from "@/components/site";

export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư — Yabai Nail",
  description:
    "Cách ứng dụng Yabai Nail thu thập, sử dụng và bảo vệ thông tin của bạn.",
};

const LAST_UPDATED = "06/10/2026";

const PrivacyRoute = () => {
  return (
    <main id="main" className="flex-1">
      <PageHead
        eyebrow="Yabai Nail"
        title="Chính sách quyền riêng tư"
        lead={<p className="t-small text-muted">Cập nhật lần cuối: {LAST_UPDATED}</p>}
      />
      <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
        <div className="measure t-body text-foreground">
          <div className="space-y-8 t-body text-foreground">
            <p>
              Tedo (“chúng tôi”) vận hành ứng dụng <strong>Yabai Nail</strong> (“ứng
              dụng”). Chính sách này giải thích chúng tôi thu thập, sử dụng và chia sẻ
              thông tin của bạn như thế nào khi bạn dùng ứng dụng.
            </p>

            <section className="space-y-3">
              <h2 className="t-name">
                1. Thông tin chúng tôi thu thập
              </h2>
              <ul className="list-disc space-y-2 pl-6 marker:text-muted">
                <li>
                  <strong className="text-foreground">Thông tin tài khoản:</strong> số
                  điện thoại, họ tên, email (dùng để xác nhận đặt lịch), mật khẩu (được
                  mã hóa), ảnh đại diện nếu bạn tải lên.
                </li>
                <li>
                  <strong className="text-foreground">Dữ liệu đặt lịch:</strong> dịch
                  vụ, chi nhánh, khung giờ và lịch sử cuộc hẹn.
                </li>
                <li>
                  <strong className="text-foreground">Tin nhắn &amp; hình ảnh:</strong>{" "}
                  nội dung và ảnh bạn gửi khi trò chuyện với salon, và ảnh bạn gửi cho
                  tính năng tư vấn mẫu bằng AI.
                </li>
                <li>
                  <strong className="text-foreground">Điểm thành viên và ưu đãi.</strong>
                </li>
                <li>
                  <strong className="text-foreground">
                    Thông tin thiết bị &amp; thông báo:
                  </strong>{" "}
                  mã định danh thiết bị, mã thông báo đẩy, nền tảng (iOS/Android), ngôn
                  ngữ và phiên bản ứng dụng — để gửi thông báo và nhắc lịch.
                </li>
                <li>
                  <strong className="text-foreground">Thư viện ảnh:</strong> chỉ truy
                  cập khi bạn chủ động chọn ảnh để gửi. Chúng tôi không xem ảnh của bạn
                  khi chưa được bạn chọn.
                </li>
              </ul>
              <p className="text-foreground">
                Chúng tôi <strong className="text-foreground">không</strong> thu thập vị
                trí của bạn.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">
                2. Mục đích sử dụng
              </h2>
              <p className="text-foreground">
                Để tạo tài khoản và đăng nhập; xử lý đặt lịch và nhắc hẹn; trao đổi với
                bạn qua chat; cung cấp gợi ý mẫu nail bằng AI; quản lý điểm thành viên và
                ưu đãi; cải thiện và bảo mật dịch vụ.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">
                3. Chia sẻ với bên thứ ba
              </h2>
              <p className="text-foreground">
                Chúng tôi <strong className="text-foreground">không bán</strong> dữ liệu
                của bạn. Chúng tôi chỉ chia sẻ ở mức cần thiết với:
              </p>
              <ul className="list-disc space-y-2 pl-6 marker:text-muted">
                <li>Nhà cung cấp hạ tầng máy chủ và lưu trữ hình ảnh của chúng tôi;</li>
                <li>
                  Nhà cung cấp dịch vụ AI, để xử lý ảnh và nội dung bạn gửi cho tính năng
                  tư vấn mẫu;
                </li>
                <li>Dịch vụ gửi thông báo đẩy (ví dụ Google Firebase);</li>
                <li>Nhà cung cấp đăng nhập mạng xã hội, nếu bạn chọn đăng nhập bằng Google.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">
                4. Lưu trữ &amp; bảo mật
              </h2>
              <p className="text-foreground">
                Dữ liệu được truyền qua kết nối mã hóa (HTTPS). Hình ảnh riêng tư trong
                chat chỉ truy cập được qua liên kết ký tạm thời, có thời hạn ngắn. Chúng
                tôi áp dụng các biện pháp hợp lý để bảo vệ dữ liệu của bạn.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">5. Quyền của bạn</h2>
              <p className="text-foreground">
                Bạn có thể xem và chỉnh sửa thông tin cá nhân trong ứng dụng, và yêu cầu
                xóa tài khoản bất cứ lúc nào — xem hướng dẫn tại{" "}
                <TextLink href="/account-deletion">
                  trang Yêu cầu xóa tài khoản
                </TextLink>
                .
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">6. Trẻ em</h2>
              <p className="text-foreground">
                Ứng dụng không hướng đến trẻ em dưới 16 tuổi và chúng tôi không cố ý thu
                thập dữ liệu của trẻ em.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">
                7. Thay đổi chính sách
              </h2>
              <p className="text-foreground">
                Chúng tôi có thể cập nhật chính sách này. Mọi thay đổi sẽ được đăng tại
                trang này kèm ngày cập nhật mới.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="t-name">8. Liên hệ</h2>
              <div className="bg-surface-secondary p-8">
                <p className="font-medium text-foreground">Tedo — Yabai Nail</p>
                <p className="mt-1 text-foreground">
                  Email hỗ trợ:{" "}
                  <TextLink href="mailto:yabainail@gmail.com">
                    yabainail@gmail.com
                  </TextLink>
                </p>
              </div>
            </section>
          </div>
        </div>
      </SiteWrap>
    </main>
  );
};

export default PrivacyRoute;
