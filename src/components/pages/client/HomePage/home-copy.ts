/**
 * Every user-facing string of the home page, in one typed module keyed by
 * section, so the vi/ja i18n phase can move it into message catalogues
 * mechanically. Dynamic data (names, prices, counts, times, stations) never
 * lives here: it comes in through the small formatter functions' parameters,
 * and API strings stay data (drawn through DataText).
 *
 * `kicker` is the Japanese section marker shown in vi (each plain, correct
 * Japanese; its meaning in the comment). `latin` is the eyebrow the ja locale
 * shows instead (critique item 1), kept here so the i18n phase needs no logic.
 * Every factual claim rests on the booking code or the API data; marketing
 * lines are listed in the F-2 reports for the owner.
 */
export const homeCopy = {
  hero: {
    /** 福岡のネイルサロン: "a nail salon in Fukuoka" (set vertically beside the photo). */
    kicker: "福岡のネイルサロン",
    /** Owner-approved wording (review R-4). */
    title: "Nail theo mẫu bạn chọn, ngay tại Fukuoka",
    primary: "Đặt lịch",
    secondary: "Xem mẫu nail",
    subline: {
      tail: "Chọn mẫu, chọn kỹ thuật viên và giờ hẹn, đặt lịch trực tuyến không cần tài khoản.",
      /** The phone hero's one sentence (critique item 3). */
      short: "Chọn kỹ thuật viên và giờ hẹn, đặt lịch không cần tài khoản.",
      /** Joined around the branch names, which stay data: "2 chi nhánh: A và B. " */
      oneBefore: "Chi nhánh ",
      twoBefore: (count: number) => `${count} chi nhánh: `,
      and: " và ",
      namesAfter: ". ",
      many: (count: number, city: string) => `${count} chi nhánh tại ${city}. `,
    },
    notice: {
      promotionBefore: "Ưu đãi: ",
      until: (date: string) => `, đến ${date}`,
    },
  },
  facts: {
    /** Visually hidden heading of the facts band. */
    title: "Thông tin nhanh về YABAI",
    walk: {
      value: (minutes: number) => `${minutes} phút`,
      labelBefore: "đi bộ từ ",
      and: " · ",
    },
    hours: {
      /** "{branch} mở cửa đến": the branch name stays data. */
      labelAfter: " mở cửa đến",
    },
    warranty: {
      value: (days: number) => `${days} ngày`,
      label: "bảo hành cho bộ nail",
    },
    payments: {
      separator: " · ",
      labelBefore: "và ",
    },
  },
  collection: {
    /** ネイルデザイン: "nail designs" (the ja nav word for the page it links to). */
    kicker: "ネイルデザイン",
    latin: "Gallery",
    title: "Bộ sưu tập nổi bật",
    lead: {
      count: (count: number) => `${count} mẫu`,
      range: (min: string, max: string) => ` · giá tham khảo ${min}–${max}`,
      from: (min: string) => ` · giá tham khảo từ ${min}`,
      /** Owner-approved ending (review R-4). */
      end: ". Chọn mẫu bạn thích rồi đặt lịch.",
    },
    action: "Xem mẫu nail",
  },
  why: {
    /** YABAIの特長: "what sets YABAI apart" (its strengths). */
    kicker: "YABAIの特長",
    latin: "Why YABAI",
    title: "Vì sao chọn YABAI",
    lead: "Những điều bạn nhận được mỗi lần làm nail tại YABAI.",
    pillars: {
      design: {
        title: "Làm theo mẫu bạn chọn",
        /** Owner-approved wording (review R-4). */
        body: "Chọn một mẫu trong bộ sưu tập hoặc mang ảnh mẫu bạn thích. Những gì mỗi gói làm được ghi rõ trong bảng giá.",
      },
      staff: {
        title: "Chọn kỹ thuật viên của bạn",
        body: "Khi đặt lịch, bạn chọn kỹ thuật viên mình muốn, hoặc để tiệm xếp người đang rảnh.",
      },
      price: {
        title: "Giá rõ ràng trước khi đặt",
        body: "Giá từng dịch vụ có sẵn trên trang. Tùy chọn thêm được cộng vào tổng trước khi bạn xác nhận.",
      },
      warranty: {
        title: "Có bảo hành sau khi làm",
        body: (days: number) => `Các bộ nail có bảo hành ghi rõ trong bảng giá, tới ${days} ngày.`,
      },
    },
  },
  guide: {
    /** ご予約の流れ: "how booking works" (the booking flow). */
    kicker: "ご予約の流れ",
    latin: "How to book",
    title: "Đặt lịch trong ba bước",
    lead: "Chọn dịch vụ, chọn kỹ thuật viên và giờ, rồi xác nhận. Không cần tạo tài khoản.",
    steps: [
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
    ],
    action: "Đặt lịch",
    /** よくある質問: "frequently asked questions" (the FAQ's own heading inside the guide). */
    faqTitle: "Câu hỏi thường gặp",
    faqKicker: "よくある質問",
    account: {
      question: "Tôi có cần tài khoản để đặt lịch không?",
      answer: "Không. Bạn chỉ cần nhập tên và số điện thoại ở bước cuối.",
    },
    duration: {
      question: "Làm một bộ nail mất bao lâu?",
      answerRange: (min: number, max: number) =>
        `Tùy gói, từ ${min} đến ${max} phút. Thời gian của từng gói ghi rõ trong bảng giá.`,
      answer: "Thời gian của từng gói ghi rõ trong bảng giá.",
    },
    prepare: {
      question: "Tôi nên chuẩn bị gì trước khi đến?",
      answer:
        "Lưu sẵn ảnh mẫu bạn thích trong điện thoại và đến sớm vài phút để chọn màu cùng kỹ thuật viên.",
    },
    change: {
      question: "Tôi muốn đổi hoặc hủy lịch thì làm sao?",
      answer: "Hãy gọi cho chi nhánh bạn đã đặt. Số điện thoại có ở mục Chi nhánh.",
    },
  },
  prices: {
    /** メニュー・料金: "menu and prices". */
    kicker: "メニュー・料金",
    latin: "Menu & Price",
    title: "Bảng giá dịch vụ",
    /** "Giá tại {branch}. …": the branch name stays data between the two parts. */
    leadBefore: "Giá tại ",
    leadAfter: ". Tùy chọn thêm được tính khi đặt lịch.",
    action: "Xem toàn bộ bảng giá",
    warranty: (days: number) => ` · bảo hành ${days} ngày`,
    empty: "Chi nhánh này chưa công bố bảng giá trực tuyến.",
    emptyAction: "Xem chi nhánh khác",
    error: "Không tải được bảng giá.",
  },
  visit: {
    /** 店舗情報: "store information" (the branches, their hours and addresses). */
    kicker: "店舗情報",
    latin: "Access",
    title: "Chi nhánh và giờ mở cửa",
    lead: "Địa chỉ, giờ mở cửa và số điện thoại của từng chi nhánh.",
    action: "Xem tất cả chi nhánh",
    actionMany: (count: number) => `Xem tất cả ${count} chi nhánh`,
    /** The access type moment: "3" set large, then "phút đi bộ từ 博多駅 · 天神駅". */
    momentBefore: "phút đi bộ từ ",
    momentAnd: " · ",
    empty: "Chưa có chi nhánh nào nhận đặt lịch trực tuyến.",
    error: "Không tải được thông tin chi nhánh.",
  },
  reviews: {
    /** お客様の声: "what our customers say". */
    kicker: "お客様の声",
    latin: "Voice",
    title: "Đánh giá của khách",
    rating: (rating: number, date: string) => `${rating}/5 · ${date}`,
    replyBefore: "Phản hồi của YABAI: ",
  },
  promotions: {
    /** キャンペーン: "promotions" (campaigns). */
    kicker: "キャンペーン",
    latin: "Campaign",
    title: "Ưu đãi đang có",
    until: (date: string) => `Đến ${date}`,
    action: "Đặt lịch",
  },
  /** Link labels and alt texts the view model builds around data. */
  links: {
    allDesigns: "Xem mẫu nail",
    allBranches: "Xem tất cả chi nhánh",
    design: (name: string) => `Xem mẫu ${name}`,
    /** "Mẫu 29" reads "Xem mẫu 29", not "Xem mẫu Mẫu 29". */
    numberedDesign: (number: string) => `Xem mẫu ${number}`,
    book: (serviceName: string) => `Đặt lịch ${serviceName}`,
  },
  alt: {
    design: (name: string) => `Mẫu nail ${name}`,
    /** "Mẫu 29" reads "Mẫu nail 29", not "Mẫu nail Mẫu 29" (review R-8). */
    numberedDesign: (number: string) => `Mẫu nail ${number}`,
    service: (name: string) => `Ảnh dịch vụ ${name}`,
    branch: (name: string) => `Chi nhánh ${name}`,
  },
} as const;
