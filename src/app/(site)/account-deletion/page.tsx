import type { Metadata } from "next";
import { PageHead, SiteWrap, TextLink } from "@/components/site";

export const metadata: Metadata = {
  title: "Yêu cầu xóa tài khoản — Yabai Nail",
  description:
    "Cách yêu cầu xóa tài khoản Yabai Nail và dữ liệu liên quan của bạn.",
};

const AccountDeletionRoute = () => {
  return (
    <main id="main" className="flex-1">
      <PageHead
        eyebrow="Yabai Nail"
        title="Yêu cầu xóa tài khoản"
        lead={
          <p className="t-body measure">
            Bạn có thể yêu cầu xóa tài khoản Yabai Nail và dữ liệu liên quan bằng một
            trong hai cách dưới đây.
          </p>
        }
      />
      <SiteWrap className="pb-[calc(var(--site-padb)+var(--site-bar))]">
        <div className="measure t-body text-foreground">
          <div className="space-y-8">
            <section className="bg-surface-secondary p-8">
              <h2 className="t-name">
                Cách 1 — Trong ứng dụng (nhanh nhất)
              </h2>
              <ol className="mt-4 space-y-3 t-body text-foreground">
                <li>1. Mở ứng dụng Yabai Nail và đăng nhập.</li>
                <li>
                  2. Vào <strong>Hồ sơ → Cài đặt</strong>.
                </li>
                <li>
                  3. Chọn <strong>Xóa tài khoản</strong> và xác nhận.
                </li>
              </ol>
            </section>

            <section className="bg-surface-secondary p-8">
              <h2 className="t-name">Cách 2 — Qua email</h2>
              <p className="mt-3 t-body text-foreground">
                Gửi email tới địa chỉ bên dưới với tiêu đề{" "}
                <strong className="text-foreground">“Yêu cầu xóa tài khoản”</strong>, kèm
                số điện thoại đã đăng ký. Chúng tôi xử lý trong vòng{" "}
                <strong className="text-foreground">30 ngày</strong>.
              </p>
              <p className="mt-3">
                <TextLink
                  className="inline-flex min-h-11 items-center"
                  href="mailto:yabainail@gmail.com?subject=Y%C3%AAu%20c%E1%BA%A7u%20x%C3%B3a%20t%C3%A0i%20kho%E1%BA%A3n"
                >
                  yabainail@gmail.com
                </TextLink>
              </p>
            </section>
          </div>

          <div className="mt-8 space-y-6 t-body text-foreground">
            <section className="space-y-2">
              <h2 className="t-name">Dữ liệu sẽ bị xóa</h2>
              <p className="text-foreground">
                Thông tin tài khoản (số điện thoại, họ tên, email, ảnh đại diện), lịch sử
                trò chuyện và ảnh đã gửi, mẫu nail đã lưu, cùng các tùy chọn cá nhân.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="t-name">
                Dữ liệu được giữ lại
              </h2>
              <p className="text-foreground">
                Một số bản ghi đặt lịch và giao dịch có thể được lưu giữ trong thời gian
                pháp luật (kế toán, thuế) yêu cầu, sau đó sẽ bị xóa hoặc ẩn danh.
              </p>
            </section>
          </div>

          <p className="mt-8 t-body text-foreground">
            Xem thêm{" "}
            <TextLink href="/privacy">
              Chính sách quyền riêng tư
            </TextLink>
            . Mọi thắc mắc về dữ liệu, liên hệ yabainail@gmail.com.
          </p>
        </div>
      </SiteWrap>
    </main>
  );
};

export default AccountDeletionRoute;
