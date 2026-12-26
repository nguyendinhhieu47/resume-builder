# Linh vật "tiểu đệ": hướng dẫn soạn CV và bảng donate (thiết kế)

Ngày: 2026-12-26 · Trạng thái: phần nhìn, giọng nói và cách làm đã được chủ dự án duyệt trong lúc trao đổi; tài liệu này chờ duyệt.

Ký hiệu: **[Chủ]** là điều chủ dự án đã chọn hoặc đã nói. **[Đề xuất]** là điều đã đưa ra trong lúc trao đổi và không bị phản đối. **[Tự chọn]** là quyết định của người viết, chưa được hỏi tới; hãy đọc kỹ các chỗ này.

## Vì sao

- Người lần đầu làm CV bí trước ô trống. Web chưa có phần giới thiệu tính năng nào; chỉ mục Thông tin cá nhân có nút "Mẹo viết nhanh".
- **[Chủ]** Chủ dự án hay vẽ người que, muốn web có linh vật riêng, dễ thương, tương tác được, thay cho kiểu hướng dẫn thông thường.
- **[Chủ]** Chỗ mua gói AI chưa dùng được thì linh vật cầm bảng: chủ web nghèo, chưa có tiền mua domain, kèm QR xin donate.

## Mục tiêu

1. Người mới biết trang soạn CV có gì sau chưa tới một phút, hoặc bỏ qua chỉ bằng một lần bấm.
2. Ở mỗi mục của CV, bấm vào linh vật là biết nên viết gì, có câu mẫu.
3. Khi chưa bán gói AI, người muốn ủng hộ chuyển được tiền ngay và không tưởng mình đang mua lượt.

## Không làm

- Linh vật trong trang thư xin việc, dashboard, theo dõi ứng tuyển, trang chủ.
- Theo dõi ai đã donate, trang cảm ơn, ví MoMo/ZaloPay.
- Nút chèn câu mẫu vào CV.
- Gợi ý bằng AI: mọi lời thoại là chữ có sẵn, không tốn lượt.

## Điều sẽ biến nó thành thất bại

- Nó tự bật lên khi người ta đang viết, che ô nhập hay che nút.
- Câu đùa làm người ta hiểu sai cách viết CV, hoặc hiểu sai chuyện tiền.
- Lời nó khuyên nói ngược với phần Kiểm tra.
- Trang Bảng giá nặng lên thấy rõ.

## Các cách làm đã cân nhắc

1. **Tự vẽ trọn bộ trong web (chủ dự án chọn).** Nhân vật, khung doodle và vòng dẫn đều là SVG trong mã, dùng chung cho trang soạn CV và trang Bảng giá. Nhẹ, sắc nét mọi cỡ, nhân vật và khung cùng một nét. Đổi lại phải tự làm phần dẫn đường.
2. Thư viện dẫn đường có sẵn, linh vật vẽ thêm. Vòng dẫn xong nhanh hơn, nhưng khung vuông vức phải sửa nhiều và web có hai kiểu bong bóng.
3. File hoạt hình (Lottie, Rive). Cử động phong phú hơn, nhưng thêm bộ phát, mỗi dáng một file, và khung doodle vẫn phải tự làm.

## Phần nhìn

Bản gốc để đối chiếu, mở bằng trình duyệt:

- [`assets/2026-12-26-mascot-boxes-mockup.html`](assets/2026-12-26-mascot-boxes-mockup.html): nhân vật, mọi khung doodle, bảng donate. **Đây là chuẩn cho nét vẽ.**
- [`assets/2026-12-26-mascot-editor-mockup.html`](assets/2026-12-26-mascot-editor-mockup.html): vị trí và luồng trong trang soạn CV, máy tính và điện thoại. Khung và lời thoại trong bản này là bản cũ; lấy theo bản trên và tài liệu này.

Quy định:

- **[Chủ]** Nhân vật: người que, đầu hoa đồng tiền cánh tím, sừng cam, nhụy vàng, có lá. Nét bút dạ run tay, màu tô lệch khỏi nét.
- **[Chủ]** Mọi ô thuộc về linh vật đều là doodle: bong bóng, nút, ô "Đừng viết / Nên viết", bảng, khung QR.
- **[Đề xuất]** Mã QR và số tài khoản giữ rõ nét, số tài khoản dùng kiểu chữ thường.
- **[Đề xuất]** Chữ trong khung dùng phông Patrick Hand (có tiếng Việt). Tiếng Trung, Nhật, Hàn dùng phông thường của web. Phông chỉ tải ở trang có linh vật.
- **[Đề xuất]** Khung đứng yên. Chỉ nhân vật rung nét, và chỉ khi đang nói. **[Tự chọn]** Rung khoảng 4 giây rồi dừng. Máy bật "giảm chuyển động" thì không rung, không trượt.
- **[Tự chọn]** Nền tối: khung vẫn là giấy sáng mực đen, nhân vật có viền trắng quanh nét, như dán sticker.
- Ba dáng: vẫy (đứng ở góc và khi nói), buồn (bám mép bảng donate), chỉ tay (khi nói gợi ý từng mục). **[Tự chọn]** Dáng chỉ tay dùng khi bong bóng nằm bên phải nó (từ 900px); còn lại dùng dáng vẫy. Nét của dáng này là hàm `point` trong file mẫu, bỏ phần bong bóng vẽ kèm.

## Giọng nói

- **[Chủ]** Tiếu lâm. Nó xưng "tiểu đệ", gọi người dùng là đại ca hoặc đại tỉ. Ngôn ngữ khác cũng phải hài hước.
- **[Đề xuất]** Hỏi xưng hô một lần rồi nhớ: **Đại ca / Đại tỉ / Gì cũng được**. "Gì cũng được", hoặc chưa trả lời, thì gọi là "đại hiệp". Không đoán theo tên hay ô Giới tính trong CV.
- **[Đề xuất]** Chỉ lời dẫn là đùa. Quy tắc, câu "Nên viết" và thông tin chuyển khoản đều nghiêm túc.
- **[Đề xuất]** Ngôn ngữ khác đùa theo kiểu của họ, không dịch từng chữ:

| Ngôn ngữ | Tự xưng | Gọi người dùng | Hỏi xưng hô? |
|---|---|---|---|
| vi | tiểu đệ | đại ca / đại tỉ / đại hiệp | Có |
| zh-CN, zh-TW | 小弟 | 大哥 / 大姐 / 大侠 (大俠) | Có |
| en | your sidekick, "I" | boss | Không |
| ja | 子分 | 親分 | Không |
| ko | 부하 | 대장님 | Không |

- Không đùa về ngoại hình, tuổi, thất nghiệp, giới tính hay vùng miền. **[Tự chọn]**
- Bản Trung, Nhật, Hàn cần người bản ngữ đọc lại; ghi vào danh sách chưa kiểm tra được.

## Trong trang soạn CV

### Lần đầu

1. Khi CV đã mở xong, linh vật hiện ở góc với bong bóng. Nó không lấy con trỏ và không chặn trang.
2. vi, zh: "Tiểu đệ xin ra mắt! Xưng hô sao cho phải phép đây?" và ba nút. Các ngôn ngữ khác bỏ qua bước này.
3. "Để tiểu đệ dẫn {đại ca} đi tuần một vòng địa bàn, 4 chỗ thôi." Nút **Đi một vòng** và **Để ta tự xem**.
4. Đã đi hoặc từ chối vòng dẫn, hay bắt đầu gõ vào CV thì lời chào không tự hiện nữa. **[Đề xuất]** Một lần trên mỗi trình duyệt.
5. **[Tự chọn]** Không chào khi CV đang trong thùng rác, đang có xung đột hai bản, hoặc trang mở ở chế độ AI; chờ lần mở sau.

### Vòng dẫn

Khoanh bút dạ quanh từng chỗ, bong bóng đứng cạnh, có số 1/4 tới 4/4, nút **Đi tiếp** và **Thôi khỏi**.

| | Chỗ khoanh | Lời |
|---|---|---|
| 1 | Danh sách mục của CV | **Địa bàn của {đại ca} đây!** Bấm vào một mục để viết. Kéo để đổi thứ tự. |
| 2 | Mẫu CV | **Chán áo này thì thay áo khác.** Đổi mẫu lúc nào cũng được, chữ đã viết vẫn còn nguyên. |
| 3 | Kiểm tra | **Trạm kiểm tra đây!** Viết xong {đại ca} ghé qua: có điểm ATS, lỗi cần sửa, và so CV với tin tuyển dụng. |
| 4 | Nút tải PDF | **Xong thì ôm PDF về.** Tải miễn phí. Bí mục nào cứ mở mục đó rồi gõ đầu tiểu đệ. |

- Vòng dẫn đưa trang về danh sách mục trước khi khoanh chỗ 1. Nó không đổi nội dung CV và không đổi chế độ ở các chỗ sau.
- Đổi cỡ cửa sổ hay cuộn thì vòng khoanh đi theo. Dưới 900px, chỗ 2 và 3 nằm ở thanh dưới.
- Chỗ nào không thấy trên màn hình thì bỏ qua chỗ đó và đếm lại.
- Esc hoặc bấm vào trang thì kết thúc.

### Khi đang viết

- Từ 900px: đứng góc phải dưới của khung bên trái, cao khoảng 85px. Dưới 900px: góc trái dưới, đối diện nút Xem trước, cao khoảng 60px; ẩn khi đang gõ như nút đó. **[Đề xuất]**
- Danh sách phải cuộn được hết phần cuối lên trên nó.
- Bấm vào thì bong bóng gợi ý cho chỗ đang mở; bấm lần nữa, bấm "Tiểu đệ lui đi", hay Esc thì đóng. Trên điện thoại gợi ý trượt lên từ dưới.
- **[Tự chọn]** Đổi sang mục khác khi bong bóng đang mở thì nội dung đổi theo mục mới.
- Ẩn trong Trợ lý AI và khi xem trước toàn màn hình.
- **[Tự chọn]** Nút "Mẹo viết nhanh" hiện có được thay bằng linh vật. Câu mẹo theo ngành của nó chuyển vào gợi ý của mục Thông tin cá nhân, chỉ khi CV đã chọn một ngành khác "Đa ngành": mẹo chung lặp lại quy tắc, và bản Hàn, Trung giản thể của nó còn nói khác quy tắc.
- **[Tự chọn]** Trong bong bóng ở danh sách mục có "Cho tiểu đệ nghỉ phép" để giấu linh vật. Menu ⋯ có "Gọi tiểu đệ" để đưa nó về.

Ở danh sách mục, bong bóng có **Đi lại một vòng**, và **[Tự chọn]** một danh sách ngắn "Web còn mấy món nữa", vì chủ dự án muốn giới thiệu cả các mục của web:

- Trợ lý AI: nhờ viết lại hoặc góp ý. Thiết kế: màu, phông, lề.
- Thư xin việc (liên kết). Theo dõi ứng tuyển (liên kết).
- Nhập CV có sẵn (PDF, Word) và chia sẻ bằng link: làm ở trang Tài liệu (liên kết).

**[Tự chọn]** Ở ba chế độ còn lại, mỗi chế độ một gợi ý hai câu:

- **Mẫu CV:** "Nộp qua cổng tuyển dụng thì chọn mẫu 1 cột cho máy dễ đọc. Mẫu có ảnh để dành cho nơi yêu cầu ảnh."
- **Thiết kế:** "Chỉnh vừa đủ cho dễ đọc. Chữ nhỏ quá thì nhà tuyển dụng phải nheo mắt."
- **Kiểm tra:** "Sửa lỗi trước, góp ý câu chữ sau. Dán tin tuyển dụng vào để xem còn thiếu từ khóa nào, có thật thì mới thêm."

### Gợi ý từng mục

Mỗi mục có: câu đùa, hai hoặc ba quy tắc, một câu "Đừng viết", một câu "Nên viết". Bản tiếng Việt:

| Mục | Câu đùa | Quy tắc | Đừng viết | Nên viết |
|---|---|---|---|---|
| Thông tin cá nhân & Tóm tắt | Xưng danh cho giang hồ biết mặt! | Tóm tắt 2 đến 4 câu, khoảng 35 đến 60 từ: vị trí nhắm tới, số năm kinh nghiệm, hai ba thế mạnh có bằng chứng. · Email nghiêm túc, số điện thoại đang dùng. · (mẹo theo ngành, nếu CV đã chọn ngành) | Năng động, nhiệt huyết, chịu được áp lực cao. | Kế toán thuế, 3 năm trong ngành bán lẻ. Nộp tờ khai đúng hạn 12 quý liền cho 5 cửa hàng, giảm thời gian chốt sổ từ 10 còn 6 ngày nhờ đối chiếu bằng Excel. Muốn phát triển lên kế toán tổng hợp. |
| Kinh nghiệm | {Đại ca} khoe công trạng đi! Nhớ kèm con số, giang hồ giờ không tin lời nói suông. | Mở đầu bằng động từ: xử lý, thiết kế, bán. · Việc đã làm, rồi kết quả. Không có số thì ghi quy mô hoặc tần suất. · Công việc mới nhất để trên cùng. | Chịu trách nhiệm chăm sóc khách hàng. | Xử lý trung bình 60 yêu cầu/ngày qua hotline và Zalo, giữ tỷ lệ hài lòng 95% trong 6 tháng. |
| Học vấn | {Đại ca} xuất thân môn phái nào? | Ngành, trường, năm học. · Mới ra trường: thêm GPA nếu cao, đồ án, học bổng. Đi làm lâu rồi thì một dòng là đủ. | Tốt nghiệp đại học loại khá. | Cử nhân Kế toán, 2018–2022. GPA 3.4/4. Học bổng khuyến khích 3 kỳ. |
| Kỹ năng | Bày binh khí ra nào! | Ghi tên công cụ cụ thể, gom theo nhóm. · Chỉ thêm từ khóa trong tin tuyển dụng khi thật sự biết. | Tin học văn phòng, giao tiếp tốt. | Excel (PivotTable, VLOOKUP), MISA, Power BI. |
| Dự án | Kể trận đánh oai nhất đi! | Dự án làm gì, cho ai. · Phần {đại ca} tự làm, rồi kết quả. · Có link thì gắn link. | Tham gia dự án website của trường. | Viết phần đăng ký môn học cho website khoa, 800 sinh viên dùng trong học kỳ 1. |
| Ngoại ngữ | Biết mấy thứ tiếng giang hồ? | Chọn đúng mức đang dùng được, vì phỏng vấn là lộ ngay. · Có chứng chỉ thì ghi điểm và năm thi. | Tiếng Anh khá. | Tiếng Anh, TOEIC 785 (2025). |
| Chứng chỉ | Có lệnh bài thì trình ra! | Tên chứng chỉ, nơi cấp, năm. · Còn hạn và liên quan tới công việc thì để lên trước. | Nhiều chứng chỉ tin học. | MOS Excel Expert, Microsoft, 2024. |
| Giải thưởng | Bảng vàng đâu, treo lên! | Tên giải, nơi trao, năm. · Ghi quy mô để người đọc biết khó cỡ nào. | Đạt nhiều giải thưởng. | Giải Nhì cuộc thi Khởi nghiệp sinh viên 2024, trong 120 đội. |
| Hoạt động cộng đồng | Hành hiệp trượng nghĩa cũng tính công! | Vai trò, tổ chức, thời gian. · Viết như kinh nghiệm: việc đã làm và kết quả. | Hay đi tình nguyện. | Điều phối 25 tình nguyện viên, phát 400 phần quà Tết tại 3 xã, tháng 1/2025. |
| Sở thích | Lúc rảnh {đại ca} luyện công gì? | Không bắt buộc. Chật chỗ thì bỏ mục này trước. · Ghi cụ thể, tốt nhất là có liên quan tới công việc. | Đọc sách, nghe nhạc, xem phim. | Chạy bộ đường dài, hoàn thành 21 km năm 2025. |
| Người tham chiếu | Ai đứng ra bảo lãnh cho {đại ca}? | Xin phép trước khi ghi tên và số điện thoại. · Tin tuyển dụng không hỏi thì có thể để trống. | Sẽ cung cấp khi được yêu cầu. | Trần Minh An, Trưởng phòng Kế toán, quản lý trực tiếp 2022–2024. |

- Quy tắc phải khớp với `WRITING_RULES`; câu "Nên viết" của các mục có kiểm tra cách viết không được sinh ra lỗi nào khi chạy qua bộ kiểm tra đang có (mọi ngôn ngữ mà nó hỗ trợ).
- **[Đề xuất]** Câu mẫu là chữ để đọc, không có nút chèn, để không ai nộp nhầm số liệu của người khác.
- Câu mẫu của ngôn ngữ khác viết theo thị trường của ngôn ngữ đó, tên người và tổ chức là tên bịa.

## Bảng donate

- **[Chủ]** Nhận qua tài khoản ngân hàng, là tài khoản riêng, khác tài khoản bán gói AI.
- Chỗ hiện: trang Bảng giá và trang Lượt AI, trong ô mua gói.

| Tình trạng của cửa hàng | Hiện gì |
|---|---|
| Không bán và không có ngày bán lại (`soon`) | Bảng donate thay câu "Hiện chưa mua được lượt". Danh sách gói vẫn ở dưới. Gồm cả lúc chủ dự án tự tắt bán (`EZCV_SALES_PAUSED`); muốn ẩn bảng thì bỏ các biến `DONATE_*`. Khi đã có domain mà vẫn tắt bán thì nên ẩn, vì lý do ghi trên bảng không còn đúng; ghi điều này vào `docs/05`. |
| Máy chủ chưa có AI của EzCV (`off`) | Bảng donate thay câu báo. Trang Lượt AI hiện đang giấu ô mua gói trong trường hợp này: hiện ô đó với bảng, không có danh sách gói, tiêu đề là "Ủng hộ EzCV" thay cho "Mua thêm lượt". |
| Tạm nghỉ vì hết ngân sách (`paused`), không tính lượt (`unlimited`), đang bán (`open`) | Như hiện nay, không có bảng. |
| Chưa cài đặt tài khoản donate | Như hiện nay ở mọi tình trạng. |

- Lời trên bảng: **"Chủ quán nghèo quá, chưa có tiền mua domain!"** "Không có domain nên chưa có chức năng thanh toán, gói AI vì vậy chưa mua được. {Đại ca} thương tình thì bố thí ly trà đá, tiểu đệ đội ơn." **[Chủ]** Câu nói lý do này luôn có trên bảng, ở cả hai tình trạng `soon` và `off`. **[Chủ]** Không có câu "không đổi ra lượt AI" (file mẫu vẫn còn câu này): đã gọi là donate thì người ta hiểu.
- Có tên ngân hàng, tên chủ tài khoản, số tài khoản với nút **Chép**, và QR rộng ít nhất 160px. Người chuyển tự nhập số tiền; nội dung điền sẵn "Ung ho EzCV".
- Điện thoại: số tài khoản trước, QR sau.
- Ngôn ngữ khác tiếng Việt: thêm một dòng nói đây là tài khoản ngân hàng ở Việt Nam.
- Ảnh QR không tải được thì ẩn khung QR; số tài khoản vẫn đủ để chuyển.
- **[Tự chọn]** Ở đây linh vật không hỏi xưng hô: dùng câu trả lời đã nhớ, chưa có thì "đại hiệp".

### Cài đặt

- Ba biến trên máy chủ: `DONATE_BANK`, `DONATE_ACCOUNT`, `DONATE_HOLDER`. Không ghi vào mã nguồn, vì mã nguồn công khai và người chép web về chạy không được hiện QR của chủ dự án.
- Đặt đủ ba hoặc không đặt biến nào; đặt thiếu thì máy chủ không khởi động và nói thiếu gì, giống nhóm `PAYMENT_*`. Không phụ thuộc vào SePay, email hay khóa AI.
- **[Tự chọn]** Trùng với `PAYMENT_ACCOUNT` thì ghi cảnh báo lúc khởi động, vì mỗi khoản donate sẽ thành "khoản tiền cần xem".
- `GET /billing/packs` trả thêm `donation`: `{bank, account, holder, qrUrl}` hoặc `null`. Trang cũ và máy chủ cũ phải chạy được với nhau trong lúc triển khai.
- QR dùng dịch vụ ảnh `vietqr.app` như trang thanh toán đang dùng, bỏ số tiền. Đã thử: dịch vụ trả về ảnh khi không có số tiền. **Còn phải thử:** quét bằng ít nhất một app ngân hàng thật xem QR không có số tiền có mở đúng không. Nếu không, hỏi lại chủ dự án.
- Bổ sung vào các file mẫu `.env`, compose, và `docs/01`, `docs/04`, `docs/05`.

## Ràng buộc

- Trang Bảng giá không được tải React Aria hay trang soạn CV. Vì vậy phần vẽ và khung doodle là mã thuần, dùng chung; vòng dẫn và gợi ý thuộc trang soạn CV.
- Tuân theo `frontend/AGENTS.md`, luật tầng của ESLint, và kiểm tra 6 ngôn ngữ cùng khóa.
- Chỉ nhớ trong trình duyệt: đã chào chưa, cách xưng hô, có đang giấu không. Trình duyệt chặn lưu trữ thì mọi thứ vẫn chạy, chỉ là chào lại. **[Tự chọn]** Đăng xuất hoặc xóa phiên khách thì xóa cả phần này, để người sau được chào; đổi lại, chính người đó đăng nhập lại cũng được chào lại. Ở chế độ máy dùng chung thì chỉ nhớ trong phiên đang mở.
- PDF xuất ra không đổi.
- Tiếp cận: linh vật là một nút có tên; bong bóng đọc được bằng trình đọc màn hình; bấm mở thì con trỏ vào bong bóng, đóng thì về chỗ cũ; hình vẽ là trang trí. Nút cao ít nhất 48px trên màn hình cảm ứng. Chữ đạt tương phản AA. Có đường thay thế cho chế độ tương phản cao của Windows.

## Kiểm tra khi xong

- Kiểm thử tự động: luồng chào và vòng dẫn (kể cả thiếu một chỗ), chọn gợi ý theo mục và chế độ, xưng hô theo ngôn ngữ, bảng tình trạng cửa hàng ở trên, câu "Nên viết" qua bộ kiểm tra cách viết, cấu hình `DONATE_*` thiếu/đủ/trùng.
- Xem tận mắt ở 360, 768, 900, 1280px, sáng và tối, cả 6 ngôn ngữ; đi hết vòng dẫn chỉ bằng bàn phím.
- So dung lượng JavaScript của trang Bảng giá trước và sau, và báo con số.

## Để người làm quyết định

Cách chia file, cách sinh nét vẽ (tính trước hay lúc chạy), cách đo vị trí vòng khoanh, tên khóa lưu trữ, chia việc thành các bước.
