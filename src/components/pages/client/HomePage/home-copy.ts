/**
 * Every user-facing string of the home page, in one typed module keyed by
 * section, so the vi/ja i18n phase can move it into message catalogues
 * mechanically. Dynamic data (names, prices, counts, dates) never lives here:
 * it comes in through the small formatter functions' parameters.
 *
 * `kicker` strings are the Japanese section markers (the customers are in
 * Fukuoka). Each is plain, correct Japanese; its meaning is in the comment.
 * Every factual claim in the Vietnamese copy rests on the booking code or on
 * the API data; the marketing lines are listed in the F-2 report for the
 * owner to approve.
 */
export const homeCopy = {
  hero: {
    /** 福岡のネイルサロン: "a nail salon in Fukuoka" (set vertically beside the photo). */
    kicker: "福岡のネイルサロン",
    eyebrow: "Tiệm nail YABAI",
    title: "Nail đẹp đúng mẫu bạn chọn, ngay tại Fukuoka",
    primary: "Đặt lịch ngay",
    secondary: "Xem bộ sưu tập",
    subline: {
      tail: "Chọn mẫu, chọn kỹ thuật viên và giờ hẹn, đặt lịch trực tuyến không cần tài khoản.",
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
    proof: {
      branches: (city: string) => `chi nhánh tại ${city}`,
      designs: "mẫu nail để chọn",
      services: "dịch vụ trong bảng giá",
      price: "cho một bộ nail",
      from: (price: string) => `từ ${price}`,
    },
  },
  collection: {
    /** ギャラリー: "gallery". */
    kicker: "ギャラリー",
    title: "Bộ sưu tập nổi bật",
    lead: {
      count: (count: number) => `${count} mẫu kèm giá tham khảo`,
      from: ", từ ",
      end: ". Chọn mẫu bạn thích, kỹ thuật viên làm đúng mẫu đó.",
    },
    action: "Xem tất cả mẫu",
  },
  why: {
    /** YABAIの特長: "what sets YABAI apart" (its strengths). */
    kicker: "YABAIの特長",
    title: "Vì sao chọn YABAI",
    lead: "Những điều bạn nhận được mỗi lần làm nail tại YABAI.",
    pillars: {
      design: {
        title: "Làm đúng mẫu bạn chọn",
        body: "Chọn một mẫu trong bộ sưu tập hoặc mang ảnh mẫu bạn thích, kỹ thuật viên làm theo đúng mẫu đó.",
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
  steps: {
    /** ご予約の流れ: "how booking works" (the booking flow). */
    kicker: "ご予約の流れ",
    title: "Đặt lịch trong ba bước",
    lead: "Chọn dịch vụ, chọn kỹ thuật viên và giờ, rồi xác nhận. Không cần tạo tài khoản.",
    items: [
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
    action: "Đặt lịch ngay",
  },
  prices: {
    /** メニュー・料金: "menu and prices". */
    kicker: "メニュー・料金",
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
    title: "Chi nhánh và giờ mở cửa",
    lead: "Địa chỉ, giờ mở cửa và số điện thoại của từng chi nhánh.",
    action: "Xem tất cả chi nhánh",
    actionMany: (count: number) => `Xem tất cả ${count} chi nhánh`,
    empty: "Chưa có chi nhánh nào nhận đặt lịch trực tuyến.",
    error: "Không tải được thông tin chi nhánh.",
  },
  reviews: {
    /** お客様の声: "what our customers say". */
    kicker: "お客様の声",
    title: "Đánh giá của khách",
    rating: (rating: number, date: string) => `${rating}/5 · ${date}`,
    replyBefore: "Phản hồi của YABAI: ",
  },
  promotions: {
    /** キャンペーン: "promotions" (campaigns). */
    kicker: "キャンペーン",
    title: "Ưu đãi đang có",
    until: (date: string) => `Đến ${date}`,
    action: "Đặt lịch",
  },
  faq: {
    /** よくある質問: "frequently asked questions". */
    kicker: "よくある質問",
    title: "Câu hỏi thường gặp",
    lead: "Những điều khách hay hỏi trước lần đặt lịch đầu tiên.",
    account: {
      question: "Tôi có cần tài khoản để đặt lịch không?",
      answer: "Không. Bạn chỉ cần nhập tên và số điện thoại ở bước cuối.",
    },
    duration: {
      question: "Làm một bộ nail mất bao lâu?",
      answerRange: (min: number, max: number) =>
        `Tùy dịch vụ, từ ${min} đến ${max} phút. Thời gian của từng dịch vụ ghi rõ trong bảng giá.`,
      answer: "Thời gian của từng dịch vụ ghi rõ trong bảng giá.",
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
  /** Link labels and alt texts the view model builds around data. */
  links: {
    allDesigns: "Xem bộ sưu tập mẫu nail",
    allBranches: "Xem tất cả chi nhánh",
    design: (name: string) => `Xem mẫu ${name}`,
    /** "Mẫu 29" reads "Xem mẫu 29", not "Xem mẫu Mẫu 29". */
    numberedDesign: (number: string) => `Xem mẫu ${number}`,
    book: (serviceName: string) => `Đặt lịch ${serviceName}`,
  },
  alt: {
    design: (name: string) => `Mẫu nail ${name}`,
    service: (name: string) => `Ảnh dịch vụ ${name}`,
    branch: (name: string) => `Chi nhánh ${name}`,
  },
} as const;

/**
 * The Japanese accent face: a Mincho the visitor's system already has (Yu
 * Mincho on Windows, Hiragino Mincho on Apple), so no font file is loaded.
 */
export const JP_SERIF =
  "[font-family:'Hiragino_Mincho_ProN','Yu_Mincho',YuMincho,'Noto_Serif_JP','Noto_Serif_CJK_JP',serif]";
