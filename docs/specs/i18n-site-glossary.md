# Customer site glossary (repo copy)

A copy of the term tables in section 5 of the site-i18n spec's `glossary.md` (the `site-i18n` specs folder), unchanged in shape (`| VI | JA | Note |`). `pnpm i18n:check` reads it for the site glossary drift note (plan section 3.4). Edit a row there and here together.

Every Japanese entry is owner-unreviewed.

## 5. Terms

The VI column holds the string as it appears in the code today. Where a full sentence is shown, the JA column is the recommended rendering, which the developer may adjust for fit. The term inside it is fixed.

### 5.1 The main action and booking

| VI | JA | Note |
|---|---|---|
| Đặt lịch | 予約する | **The one CTA wording**: buttons, nav, the close, the phone bar. The noun on its own is `予約`; in polite sentences, `ご予約`. |
| Đặt lịch ngay | 予約する | Same CTA. Do not add `今すぐ`; the brand keeps one wording. |
| Lịch hẹn | ご予約 | `予約` inside compounds (`予約番号`, `予約日時`) |
| Đặt lịch trực tuyến | オンライン予約 | As a verb phrase: `オンラインでご予約いただけます`. `WEB予約` is the owner's alternative (section 8). |
| Đặt lịch thành công | 予約完了 | Eyebrow on the confirmation |
| Mã lịch hẹn | 予約番号 | Matches the app |
| Xác nhận đặt lịch | この内容で予約する | Final submit button; matches the app. **Never pressed in browser checks.** |
| Xác nhận lịch hẹn | 予約内容の確認 | Step 3 title on home (a noun). Use `確定` for the act of fixing a booking, `確認` for checking. |
| Đặt lịch trong ba bước | ご予約の流れ | A heading; the ja need not say "three" |
| Bước | ステップ | `ステップ 1／2` |
| giờ hẹn | ご予約の日時 | |
| Ngày hẹn | ご希望日 | Date field label |
| Chọn ngày và giờ | 日時を選ぶ | Section heading in booking step 2 |
| khung giờ | 空き時間 | `この日に空き時間はありません。` matches the app |
| Tùy chọn thêm | 追加オプション | Matches the app. `Tùy chọn dịch vụ` (picker heading) is also `追加オプション`. |
| Không thêm | 追加なし | Comes from the API's `NONE` option |
| Hiện không khả dụng | 現在ご利用いただけません | Unavailable add-on option |
| Chọn một | 1つ選択 | Single-choice group hint |
| Ghi chú (tùy chọn) | ご要望・備考（任意） | Matches the app's `ご要望・備考` |
| Không cần tạo tài khoản | アカウント登録は不要です | |

### 5.2 Menu and prices

| VI | JA | Note |
|---|---|---|
| Dịch vụ | メニュー | Nav word and every priced item. Matches the app and admin. Never `サービス` for a priced item. |
| Bảng giá dịch vụ | メニュー・料金 | h1 and h2 |
| Bảng giá | 料金表 | In sentences: `料金表を読み込めませんでした。` |
| Xem toàn bộ bảng giá | メニュー・料金をすべて見る | |
| Dịch vụ khác | その他のメニュー | The leftover group |
| Chọn dịch vụ | メニューを選ぶ | Step title and button |
| Chọn dịch vụ này | このメニューを選ぶ | Booking step 1 row link |
| Dịch vụ phù hợp | このデザインのメニュー | On the design detail page |
| Đặt lịch dịch vụ này | このメニューで予約する | |
| Giá tham khảo | 参考価格 | |
| giá gốc | 通常価格 | |
| bảo hành | 保証 | `{w}日間保証` in a meta line; in sentences, `施術後{w}日間の保証` |
| phút | 分 | `{n}分`; in labels, `所要時間 {n}分` (the app writes `所要時間：{n}分`) |
| làm nail | 施術 | `施術` is the act of doing the nails (`施術時間`, `施術後`). Do not use it for the item you buy, which is `メニュー`. |

### 5.3 Designs

| VI | JA | Note |
|---|---|---|
| Mẫu nail | ネイルデザイン | Nav word, h1. Matches admin and the app. **Not** `ネイルサンプル` or `見本`. |
| Mẫu {n} | デザイン No.{n} | Purely numeric design names |
| Mẫu nail YABAI | YABAIのネイルデザイン | Design without a name; also the default banner alt |
| Bộ sưu tập | ギャラリー | `Bộ sưu tập nổi bật` becomes `おすすめデザイン`; `Xem bộ sưu tập` becomes `デザインを見る` |
| Xem tất cả mẫu | デザインをすべて見る | |
| Mẫu khác | ほかのデザイン | h2 on the detail page |
| Tất cả mẫu nail | ネイルデザイン一覧 | Back link on the detail page |
| Tất cả | すべて | Filter chip |
| Mẫu này không còn được hiển thị. | このデザインは現在掲載していません。 | Detail 404 state |

### 5.4 Shops (branches) and the visit

| VI | JA | Note |
|---|---|---|
| Chi nhánh | 店舗 | Nav word, switcher label. **Never `支店`**: it reads like a bank. The names themselves end in `店`. |
| Xem tất cả chi nhánh | 店舗一覧を見る | |
| Chi nhánh và giờ mở cửa | 店舗・営業時間 | h2 |
| Giờ mở cửa | 営業時間 | Matches the app |
| Nhận lịch hẹn cuối lúc | 最終受付 | `最終受付 {last}`; matches the app |
| Đặt lịch ở chi nhánh này | この店舗で予約する | |
| Chỉ đường | 地図を見る | It opens a Google Maps search. `道順` / `ルート案内` would promise turn-by-turn directions. |
| Địa chỉ | 住所 | |
| Tiện ích | 設備・サービス | Amenities heading. `サービス` is fine here: these are free amenities, not priced items. |
| Thanh toán | お支払い方法 | Payment methods heading; matches the app. Admin's `支払い` is contained in it. |
| Tiệm nail | ネイルサロン | `Tiệm nail YABAI tại Fukuoka` becomes `福岡のネイルサロン YABAI` |
| tiệm | サロン | `đến tiệm` becomes `ご来店` |
| Fukuoka | 福岡 | The catalogue value `common.city` |

### 5.5 Staff

| VI | JA | Note |
|---|---|---|
| Kỹ thuật viên | スタッフ | Matches the app. Booking heading: `担当スタッフ`. Never `技術者`. The owner may prefer `ネイリスト` (section 8). |
| Bất kỳ ai rảnh | 指名なし | The usual salon term for "no preferred staff". In a sentence: `指名なし（空いているスタッフが担当します）`. |
| chọn kỹ thuật viên | スタッフを選ぶ / 指名する | `指名` is choosing a specific person |
| Chọn kỹ thuật viên và giờ | スタッフと日時を選ぶ | Step 2 title |

### 5.6 The booking form and confirmation

| VI | JA | Note |
|---|---|---|
| Thông tin của bạn | お客様情報 | |
| Tên | お名前 | Matches the app. The placeholder is empty or `お名前`, never a sample name. |
| Số điện thoại | 電話番号 | |
| Cảm ơn bạn! | ご予約ありがとうございます。 | No `！`; no `あなた` |
| Về trang chủ | トップページへ | |
| Đang gửi… | 送信中… | |
| Vui lòng chọn dịch vụ trước khi tiếp tục. | 先にメニューをお選びください。 | |
| Không có khung giờ khả dụng cho ngày này. | この日に空き時間はありません。 | Matches the app |

### 5.7 Account and login (the login dialog; nothing is ever sent in checks)

| VI | JA | Note |
|---|---|---|
| Đăng nhập | ログイン | Matches the app and admin |
| Đăng xuất | ログアウト | |
| Tài khoản | アカウント | |
| Mã OTP | 認証コード | Matches the app. Never `OTP` alone in customer copy. |
| mã xác thực | 認証コード | |
| Gửi mã OTP | 認証コードを送信 | |
| Gửi lại mã | コードを再送信 | |
| Đổi số điện thoại | 電話番号を変更 | Matches the app |
| Đang xác thực... | 確認しています… | One `…` (U+2026) |

### 5.8 Reviews, promotions, notices

| VI | JA | Note |
|---|---|---|
| Đánh giá của khách | お客様の声 | h2. For counts and labels, use `レビュー` (admin and the app). |
| Phản hồi của YABAI | YABAIからの返信 | |
| Ưu đãi | キャンペーン | Matches admin's `Khuyến mãi → キャンペーン`. Notice: `キャンペーン：{title}（{date}まで）`. |
| Ưu đãi đang có | 開催中のキャンペーン | |

### 5.9 Page states and errors

| VI | JA | Note |
|---|---|---|
| Đang tải | 読み込み中 | `読み込み中…`; matches admin |
| Không tải được | 読み込めません | Site sentences use the past tense: `メニューを読み込めませんでした。` (it contains admin's term) |
| Thử lại | 再読み込み | Button after a load error. In a sentence: `もう一度お試しください。` Never `再試行`, which is technical. |
| Chưa có | まだありません | `公開中のデザインはまだありません。` |
| chưa công bố | まだ公開していません | `この店舗の料金は、まだオンラインで公開していません。` |
| Vui lòng thử lại | もう一度お試しください | |
| Không tìm thấy trang này. | ページが見つかりません。 | The 404 page (`common.notFound`) |

### 5.10 Navigation, shell, accessibility

| VI | JA | Note |
|---|---|---|
| Bỏ qua đến nội dung | 本文へスキップ | The skip link |
| Mở menu | ナビゲーションを開く | **Not `メニューを開く`**: `メニュー` means the service menu on this site |
| Đóng menu | ナビゲーションを閉じる | |
| Chuyển sang giao diện sáng | ライトモードに切り替える | |
| Chuyển sang giao diện tối | ダークモードに切り替える | |
| Trang chủ | トップページ | |
| Ngôn ngữ | 言語 | The switcher's sr-only prefix: `言語：` |
| Tiếng Việt | Tiếng Việt | The switcher label is always in its own language |
| Tiếng Nhật | 日本語 | Same rule |
| mở trong thẻ mới | 新しいタブで開きます | sr-only: `（新しいタブで開きます）` |
| Trang | ページ | Footer column |
| Thông tin | ご案内 | Footer column |
| Câu hỏi thường gặp | よくある質問 | |

### 5.11 Legal

| VI | JA | Note |
|---|---|---|
| Chính sách quyền riêng tư | プライバシーポリシー | Titles, footer link |
| Yêu cầu xóa tài khoản | アカウント削除のご依頼 | Titles, footer link |
| Cập nhật lần cuối | 最終更新日 | Only if a ja legal text is ever published |

The Vietnamese legal body is **not translated** in this phase (plan section 6). The ja notice wording is in plan section 6.2, for owner approval.

### 5.12 Amenity and payment codes (from the API; unknown codes are not shown)

| VI | JA | Note |
|---|---|---|
| Wi-Fi | Wi-Fi | `WIFI` |
| Đồ uống | ドリンクサービス | `REFRESHMENTS` |
| Sạc điện thoại | スマートフォン充電 | `PHONE_CHARGING` |
| Gửi hành lý | 荷物のお預かり | `LUGGAGE_STORAGE` |
| Tiền mặt | 現金 | `CASH`; matches admin and the app |
| PayPay | PayPay | `PAYPAY` |
| Visa | Visa | `VISA` |
| Mastercard | Mastercard | `MASTERCARD` |
| JCB | JCB | `JCB` |
| American Express | American Express | `AMEX` |

### 5.13 Counters

| VI | JA | Note |
|---|---|---|
| {n} chi nhánh | {n}店舗 | `福岡に{n}店舗` |
| {n} mẫu | {n}点 | `{n}点のネイルデザイン`; in a lead, `{n}点のデザインを参考価格つきで掲載しています。` |
| {n} dịch vụ | {n}メニュー | |
| {n} ngày | {n}日間 | Warranty days |
| {n} tùy chọn | {n}つ | `{n}つ以上お選びください。` |


