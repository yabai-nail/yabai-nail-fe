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

// ht 1, not 2: on a tablet the content fills about 90% of one screen and under 40% of two.
export const BookingGuideSection = () => (
  <SiteSection id="booking-guide" labelledBy="booking-guide-title" h={1} ht={1} hm={2}>
    <SectionHead id="booking-guide-title" title="Đặt lịch trong ba bước" />
    <div className="site-grid gap-y-12">
      {/* Three across on a tablet (each a span-4), one column beside the FAQ from 1024.
          5/7 between 1024 and 1279 only: at 380 px the answers wrap to three lines and the
          section no longer fits one 1024×768 screen. 6/6 from 1280. */}
      <ol className="col-span-12 grid content-start gap-x-6 gap-y-0 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1 xl:col-span-6">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="site-rule-top py-4 lg:grid lg:grid-cols-[48px_1fr] lg:content-start lg:gap-x-4"
          >
            {/* Under 1024 the number sits above the title, so every text block starts on
                the left line; from 1024 it takes its own column beside them. */}
            <p aria-hidden="true" className="t-step lg:row-span-2">
              {index + 1}
            </p>
            <h3 className="t-name mt-2 lg:mt-0">{step.title}</h3>
            <p className="t-body measure mt-2 text-pretty">{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="col-span-12 lg:col-span-7 xl:col-span-6">
        <h3 className="t-name">Câu hỏi thường gặp</h3>
        <dl className="mt-4">
          {FAQ.map((item) => (
            <div key={item.question} className="site-rule-top py-3 xl:py-4">
              <dt className="t-name">{item.question}</dt>
              <dd className="t-body measure mt-2 text-pretty">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  </SiteSection>
);
