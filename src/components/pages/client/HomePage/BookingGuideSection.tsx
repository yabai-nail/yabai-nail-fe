import { SectionHead, SiteSection } from "@/components/site";

/** Static copy, true to the booking flow (design.md section 10). */
const STEPS = [
  {
    title: "Chọn dịch vụ",
    body: "Xem bảng giá của từng chi nhánh và chọn dịch vụ bạn muốn làm.",
  },
  {
    title: "Chọn kỹ thuật viên và giờ",
    body: "Thêm tùy chọn nếu cần, chọn một kỹ thuật viên hoặc bất kỳ ai đang rảnh, rồi chọn khung giờ còn trống.",
  },
  {
    title: "Xác nhận lịch hẹn",
    body: "Nhập tên và số điện thoại. Lịch hẹn được ghi nhận ngay, kèm mã lịch hẹn.",
  },
] as const;

const FAQ = [
  {
    question: "Tôi có cần tài khoản để đặt lịch không?",
    answer: "Không. Bạn chỉ cần nhập tên và số điện thoại ở bước cuối.",
  },
  {
    question: "Tôi có chọn được kỹ thuật viên không?",
    answer: "Có. Ở bước chọn giờ, bạn chọn một kỹ thuật viên cụ thể hoặc để “Bất kỳ ai rảnh”.",
  },
  {
    question: "Giá đã gồm tùy chọn thêm chưa?",
    answer:
      "Bảng giá ghi giá dịch vụ chính. Tùy chọn thêm, nếu bạn chọn, được cộng vào tổng trước khi xác nhận.",
  },
  {
    question: "Tôi muốn đổi hoặc hủy lịch thì làm sao?",
    answer: "Hãy gọi cho chi nhánh bạn đã đặt. Số điện thoại có ở mục Chi nhánh.",
  },
] as const;

export const BookingGuideSection = () => (
  <SiteSection id="booking-guide" labelledBy="booking-guide-title" h={1} ht={2} hm={2}>
    <SectionHead id="booking-guide-title" title="Đặt lịch trong ba bước" />
    <div className="site-grid gap-y-12">
      {/* 5/7 between 1024 and 1279 only: at 380 px the answers wrap to three lines and the
          section no longer fits one 1024×768 screen. 6/6 from 1280. */}
      <ol className="col-span-12 lg:col-span-5 xl:col-span-6">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="site-rule-bottom grid grid-cols-[48px_1fr] gap-x-4 py-4 first:pt-0"
          >
            <span aria-hidden="true" className="t-step">
              {index + 1}
            </span>
            <div>
              <h3 className="t-name">{step.title}</h3>
              <p className="t-body measure mt-2">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="col-span-12 lg:col-span-7 xl:col-span-6">
        <h3 className="t-name">Câu hỏi thường gặp</h3>
        <dl className="mt-4">
          {FAQ.map((item) => (
            <div key={item.question} className="site-rule-top py-4 lg:py-3 xl:py-4">
              <dt className="t-name">{item.question}</dt>
              <dd className="t-body measure mt-2">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  </SiteSection>
);
