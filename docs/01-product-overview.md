# 01. Tổng quan Sản phẩm & Nghiệp vụ

Tài liệu này tóm tắt **EzCV đang giải quyết bài toán gì**, có những nhóm màn hình nào và các **quy tắc nghiệp vụ cốt lõi** đang chạy trong hệ thống.

---

## 1. Mục tiêu sản phẩm

EzCV giúp ứng viên viết CV và Cover Letter đạt chuẩn **ATS (Applicant Tracking System)**, kiểm tra mức độ khớp với mô tả công việc (JD) và xuất file PDF sắc nét:

- **Riêng tư & nhanh**: File PDF được biên dịch trực tiếp trong trình duyệt bằng WASM thay vì gửi nội dung thô lên một server render nặng.
- **Đa thị trường tuyển dụng**: Hỗ trợ 6 ngôn ngữ (`vi`, `en`, `zh-CN`, `zh-TW`, `ja`, `ko`) cho ứng viên Việt Nam ứng tuyển cả công ty trong nước lẫn doanh nghiệp Mỹ/Âu, Trung Quốc, Đài Loan, Nhật Bản và Hàn Quốc.
- **Sẵn sàng làm việc cùng AI**: Trong web có **AI của EzCV** (trả theo lượt, không cần khóa API), AI khác bằng khóa hay máy chủ của người dùng, và gợi ý theo mẫu (không phải AI). Ngoài ra người dùng có thể kết nối các AI Agent bên ngoài (Claude Code, Codex, Antigravity, Cursor) qua giao thức MCP để Agent đọc và chỉnh sửa CV trực tiếp.

---

## 2. Nhóm người dùng & chế độ truy cập

| Vai trò | Cách bắt đầu | Quyền hạn & giới hạn nghiệp vụ |
| :--- | :--- | :--- |
| **Khách (Guest / Anonymous)** | Truy cập `/cv-builder` hoặc `/dashboard` tự động khởi tạo phiên ẩn danh qua BFF `/api/auth/guest` (giới hạn tạo mới **5 phiên / giờ / IP**). | Tạo/sửa tối đa **5 tài liệu** (tính cả thùng rác là **30**), **20 đơn ứng tuyển** và **2 Pairing Token** cho AI Agent; chưa được mở liên kết chia sẻ công khai (`isPublic`) hoặc cấp PAT dài hạn. Tài khoản ẩn danh tự động bị dọn dẹp nếu **không hoạt động quá 90 ngày**. |
| **Người dùng đăng ký (User)** | Đăng ký tại `/register` hoặc đăng nhập `/login`. | Lưu tài liệu vĩnh viễn trên PostgreSQL, đồng bộ đa thiết bị, tạo link chia sẻ công khai `/r/{username}/{slug}` (phải xác nhận email trước khi bật, khi máy chủ có cấu hình email), cấp và thu hồi Personal Access Token (PAT) dài hạn cho MCP. |
| **Nâng cấp từ Guest → User** | Khi Guest bấm **Lưu tài khoản** (đăng ký) hoặc đăng nhập tài khoản có sẵn (tùy chọn `mergeGuest`). | Hệ thống tự động chuyển quyền sở hữu toàn bộ `documents` và `job_applications` của phiên Guest sang tài khoản chính thức và thu hồi các token tạm cũ. |

*(Ở môi trường dev cục bộ khi `NEXT_PUBLIC_USE_MOCK=true`, frontend có thể hoạt động ở chế độ dữ liệu mock offline không cần backend).*

---

## 3. Bản đồ các màn hình chính

| Nhóm màn hình | Đường dẫn URL | Mục đích nghiệp vụ |
| :--- | :--- | :--- |
| **Trang giới thiệu & Editorial** | `/` | Trang chủ tổng quan EzCV, minh họa cách hệ thống hoạt động |
| | `/templates` | Thư viện công khai xem trước và lọc **các mẫu CV** theo ngành/bố cục (1 cột, 2 cột) |
| | `/pricing` | Bảng giá: những gì miễn phí, ba gói lượt AI, câu hỏi thường gặp |
| | `/blog`, `/blog/[slug]` | Các bài viết & hướng dẫn viết CV, kiến trúc hệ thống (`vi`/`en`; UI CJK hiển thị bản `en` kèm thông báo) |
| **Xưởng soạn thảo (Workbench)** | `/cv-builder` | Trình soạn thảo CV chính: Form theo từng mục (hợp nhất Thông tin cá nhân + Mạng xã hội), chọn mẫu, Thiết kế, Trợ lý AI, Kiểm tra (điểm ATS và so với JD), Preview PDF tương tác 2 chiều |
| | (trong `/cv-builder`) | **Linh vật hướng dẫn**: chào lần đầu, dẫn đi 4 chỗ chính, và khi bấm vào thì nói nên viết gì ở mục đang mở. Có thể cho nghỉ và gọi lại từ menu ⋯ |
| | `/cover-letter-builder` | Soạn thảo Thư xin việc, đồng bộ thông tin người gửi & thiết kế từ CV đang mở, AI gợi ý nội dung từ JD, xuất PDF/Word/Markdown/JSON |
| **Không gian quản lý (Workspace)** | `/dashboard` | Quản lý danh sách CV, Cover Letter, **Nhập CV có sẵn** (`PDF`, `DOCX`, `JSON`, `TXT`, `MD`) để sửa tiếp trong `/cv-builder`, tìm kiếm, đổi tên, nhân bản, link chia sẻ công khai và **Thùng rác 30 ngày** |
| | `/dashboard/templates` | Chọn mẫu CV trực tiếp trong Workspace để khởi tạo tài liệu mới |
| | `/applications` | **Job Tracker**: theo dõi tiến độ ứng tuyển dạng bảng Kanban hoặc Table, gắn CV/Cover Letter cho từng job, nhập/xuất CSV |
| | `/settings/integrations` | Tạo/thu hồi Personal Access Token (PAT) cho AI Agent và xem nhật ký thao tác MCP + khôi phục snapshot trước khi Agent sửa |
| **Xác thực** | `/login`, `/register` | Đăng nhập, đăng ký (có tóm tắt số CV / đơn ứng tuyển của Guest để gộp) |
| | `/verify-email` | Nhập mã 6 số để xác nhận email (mở ngay sau khi đăng ký; có nút **Để sau**) |
| | `/forgot-password` | Quên mật khẩu: nhập email, rồi bấm nút trong email (hoặc nhập mã 6 số) và đặt mật khẩu mới |
| **Tài khoản** | `/settings/account` | Đổi họ tên, tên người dùng, email, mật khẩu; đăng xuất thiết bị khác; xóa tài khoản (mở từ menu avatar) |
| | `/settings/credits` | **Lượt AI**: số lượt còn lại, mua thêm, lịch sử mua và dùng (mở từ menu avatar) |
| | `/settings/credits/orders/[id]` | Một đơn mua: mã QR, thông tin chuyển khoản, tự báo khi tiền đến |
| **Chia sẻ công khai** | `/r/[username]/[slug]` | Trang xem CV công khai dạng chỉ đọc (read-only), hỗ trợ đặt mật khẩu, xem PDF trực tiếp, tải PDF và thống kê lượt xem / tải |

---

## 4. Các quy tắc nghiệp vụ quan trọng

1. **Hai lớp ngôn ngữ độc lập**:
   - **Ngôn ngữ giao diện Web (UI Locale)**: Đổi toàn bộ menu, nút bấm, nhãn form và metadata SEO trong **6 ngôn ngữ** (`vi`, `en`, `zh-CN`, `zh-TW`, `ja`, `ko`).
   - **Ngôn ngữ tài liệu CV (`documentLanguage`)**: Chọn `Auto (Match UI)` hoặc ép riêng một ngôn ngữ cho từng CV. Thông số này điều khiển tiêu đề mục mặc định trên PDF, chữ `"Hiện tại"` / `"Present"` / `"至今"` / `"現在"` / `"현재"`, trình độ ngoại ngữ và việc tải gói font CJK tương ứng.
2. **Thùng rác mềm 30 ngày & Phiên bản (Snapshot)**:
   - Xóa tài liệu trên Dashboard chỉ gắn `deleted_at` (soft delete), có thể bấm khôi phục từ tab Thùng rác trong vòng 30 ngày. Sau đó job maintenance xóa hẳn tài liệu và các phiên bản của nó.
   - Người dùng có thể lưu snapshot thủ công trong CV Builder (`History`), và hệ thống tự động tạo snapshot mỗi khi AI Agent chỉnh sửa CV qua MCP để tránh mất dữ liệu.
3. **Ảnh đại diện (Avatar) tùy chọn + cảnh báo ATS**:
   - Người dùng có thể tải ảnh lên ở mục Thông tin cá nhân (tự nén & cắt vuông tối đa `256px` ngay trên trình duyệt) và bật/tắt hoặc chọn khung (`circle`, `rounded`, `square`) trong tab Thiết kế cho mọi mẫu.
   - Giao diện luôn hiển thị cảnh báo: không khuyến khích chèn ảnh khi nộp cổng ATS Âu/Mỹ; hữu ích cho CV Nhật, Hàn, Trung hoặc doanh nghiệp nội địa.
4. **Pipeline theo dõi ứng tuyển (Job Tracker)**:
   - Gồm 5 giai đoạn cố định: `Saved` (Đã lưu) → `Applied` (Đã nộp) → `Interviewing` (Phỏng vấn) → `Offer` (Nhận Offer) / `Rejected` (Từ chối).
   - Mỗi thẻ ứng tuyển có thể liên kết tới 1 CV và 1 Cover Letter cụ thể trong Workspace, hỗ trợ kéo-thả giữa các cột và Import/Export CSV.
5. **Chia sẻ công khai & thống kê**:
   - Chủ sở hữu có thể bật/tắt chế độ công khai (`isPublic`) cho bất kỳ CV nào, tùy chọn đặt mật khẩu bảo vệ (`sharePassword`, tối đa 72 byte), hệ thống đếm `viewCount` và `downloadCount`. Mật khẩu mở khóa chỉ gửi qua header `X-Share-Password` và không lưu dạng plaintext trên trình duyệt.
6. **Nhập CV có sẵn & Khôi phục nguyên bản (CV Import)**:
   - Tại `/dashboard`, nút **Nhập CV** hỗ trợ các định dạng `PDF`, `DOCX`, `JSON` (JSON Resume / EzCV), `TXT` và `MD`.
   - Với file **PDF được xuất từ chính EzCV**, `@formepdf/core` đã nhúng kèm dữ liệu có cấu trúc (`forme-data.json`), nên hệ thống khôi phục đủ **mọi nội dung có trên trang PDF** cùng mẫu và thiết kế. Mục đang ẩn, ảnh đã tắt và tên CV trong EzCV không nằm trong file, vì người nhận PDF cũng đọc được phần dữ liệu này. Muốn giữ tất cả, hãy tải JSON.
   - Với PDF/DOCX từ bên ngoài, bộ phân tích theo tọa độ trang (`pdfjs-dist` + dựng lại dòng/cột) và parser đa ngôn ngữ trích xuất về schema chuẩn, hiển thị màn hình rà soát/cảnh báo trước khi lưu thẳng vào PostgreSQL qua `POST /api/v1/documents` và mở ngay `/cv-builder`.
7. **Xác nhận email bằng mã 6 số**:
   - Đăng ký xong là dùng được ngay; email chứa mã được gửi kèm. Không xác nhận vẫn soạn CV bình thường, nhưng **chưa bật được link công khai** cho CV đang để riêng tư, và **chưa dùng được AI của EzCV hay mua lượt**. CV đã công khai từ trước vẫn công khai và vẫn sửa được mật khẩu, đường dẫn.
   - Trang trong workspace (không phải trình soạn thảo) hiện một dòng nhắc, đóng được trong tab đang dùng (tab mới sẽ hiện lại).
   - Tài khoản tạo trước khi có tính năng này được coi là **chưa xác nhận**; không gửi email hàng loạt.
   - Mã dùng được **30 phút**, sai **5 lần** thì phải xin mã mới, hai email cùng loại cách nhau **60 giây**. Trong email chỉ có mã, không có nút hay link xác nhận.
8. **Quên mật khẩu**:
   - Màn hình trả lời giống nhau dù email có tài khoản hay không.
   - Đặt lại thành công sẽ đăng xuất mọi thiết bị, thu hồi mọi token của AI Agent (phải kết nối lại), và coi email đã được xác nhận.
9. **Đổi thông tin tài khoản**:
   - **Tên người dùng**: 3 đến 40 ký tự (chữ thường, số, gạch nối đơn), tối đa 3 lần đổi trong 30 ngày. Tên cũ được giữ riêng cho bạn: link `/r/<tên cũ>/...` tự chuyển sang địa chỉ mới, người khác không lấy được, còn bạn lấy lại được (cũng tính là một lần đổi).
   - **Email**: cần mật khẩu hiện tại; mã gửi tới địa chỉ **mới**; địa chỉ cũ vẫn dùng cho tới khi xác nhận xong.
   - **Mật khẩu**: 8 ký tự trở lên, tối đa 72 byte. Đổi xong, thiết bị khác bị đăng xuất, token AI Agent vẫn giữ.
10. **Xóa tài khoản**: cần mật khẩu; xóa ngay CV, thư, lịch sử phiên bản, đơn ứng tuyển, link công khai, token và **lượt AI còn lại** (hộp thoại nói rõ mất bao nhiêu lượt đã mua), **không có thùng rác 30 ngày**. Bản sao lưu database còn giữ dữ liệu một thời gian (xem `docs/05`, mục 8).
11. **Máy chủ chưa cấu hình email** (staging/production thiếu `EMAIL_DRIVER`): không đòi xác nhận, không hiện dòng nhắc; màn quên mật khẩu và đổi email báo là máy chủ chưa bật email.
12. **Lượt dùng AI của EzCV**: EzCV miễn phí; thứ duy nhất thu tiền là lượt dùng AI của EzCV.
   - **Một lượt = một yêu cầu**: một tin nhắn trong khung trò chuyện, một thư xin việc, hoặc một lần nhận xét CV. AI đề xuất nhiều hay ít chỗ sửa cũng là một lượt.
   - **Miễn phí 3 lượt**, một lần cho mỗi hộp thư, có sau khi xác nhận email. Lượt miễn phí được dùng trước lượt đã mua. Mỗi địa chỉ mạng chỉ có 3 tài khoản mỗi ngày nhận được; người đến sau được báo quay lại hôm khác. Xóa tài khoản rồi đăng ký lại cùng hộp thư thì không được tặng nữa.
   - **Ba gói**: Nhỏ 25.000đ / 30 lượt, Vừa 59.000đ / 80 lượt, Lớn 99.000đ / 150 lượt. Lượt không hết hạn, không tự gia hạn.
   - **Khi chưa bán gói nào**: nếu chủ web đã đặt tài khoản ủng hộ (`DONATE_*`), linh vật cầm bảng xin donate ở chỗ mua gói, trên trang Bảng giá và trang Lượt AI.
   - **Trả lại lượt** khi AI lỗi, hoặc người dùng bấm Dừng khi chưa có câu trả lời nào. Khi AI đã bắt đầu trả lời thì lượt được tính.
   - Một tài khoản có **10 lượt được trả lại trong ngày** thì AI của EzCV nghỉ với tài khoản đó tới 0 giờ hôm sau. Số lượt vẫn giữ nguyên. Lần nào dịch vụ AI lỗi mà không tốn tiền thì không tính, để người mua không bị khóa vì sự cố.
   - **Ngân sách tháng của chủ dự án** (giờ Việt Nam): hết phần cho lượt miễn phí thì chỉ lượt miễn phí nghỉ; hết ngân sách tổng thì AI của EzCV và việc bán lượt cùng nghỉ tới đầu tháng sau.
   - **Khách (Guest)** không dùng AI của EzCV; mặc định của họ là gợi ý theo mẫu.
13. **Tiền chuyển khoản**: đủ tiền là cộng lượt, kể cả tiền đến sau 30 phút chờ của trang. Chuyển hai lần cùng một mã thì cộng hai lần. Chuyển **thiếu** thì chưa cộng, và các lần chuyển thiếu không tự cộng lại với nhau. Khoản nào hệ thống không tự xử lý được thì chủ dự án nhận email (`docs/05`, mục 6.13).
