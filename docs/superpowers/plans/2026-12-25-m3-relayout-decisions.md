# Relayout Material 3: quyết định đã đưa ra và việc còn lại

Đi kèm [bản thiết kế](../specs/2026-12-25-m3-relayout-design.md) và [kế hoạch](2026-12-25-m3-relayout.md). Trong lúc làm có nhiều chỗ bản thiết kế không nói rõ; tài liệu này ghi lại đã chọn gì, vì sao, và cái giá nếu chọn sai.

## Quyết định thay đổi điều người dùng thấy

| Quyết định | Vì sao | Cái giá |
|---|---|---|
| Khách mới thấy trang Ứng tuyển trống, không còn 3 hồ sơ mẫu | Không lưu nội dung bịa như của người dùng | Trang trống lúc đầu (`git revert 5a76247` để lấy lại) |
| Mục CV mới thêm là mục trống; câu của AI có sẵn dùng `[số liệu]` và có ghi chú là câu mẫu | Như trên | Người dùng phải tự điền. CV đã lưu từ trước vẫn giữ câu mẫu cũ |
| Cách tính điểm ATS đổi: phần liên hệ và nội dung đo thật từ 0 đến 100 | Màn hình không được nói điều nó không đo | CV còn thiếu bị giảm điểm. Điểm cũ giữ nguyên tới lần lưu sau |
| Mở một CV chưa có điểm sẽ lưu điểm cho nó | Danh sách cần điểm | Thời gian "đã sửa" của CV đó đổi theo |
| AI nhận xét CV chỉ chạy khi bấm | Gửi nội dung cá nhân và tốn tiền của người dùng | Thêm một lần bấm |
| Hoàn tác AI chỉ gỡ phần chữ còn đúng nguyên văn của AI | Không động vào chữ người dùng đã sửa | Câu AI đã sửa nhẹ phải xoá tay |
| Nhãn "ATS đọc được" chỉ dành cho mẫu một cột | Mẫu hai cột có thể bị đọc lẫn | Hai mẫu mất nhãn |
| CV công khai tải về giống hệt bản xem trước | Trước đây hai bản khác nhau | Vài CV đang chia sẻ đổi hình thức |
| Một số mẫu được sửa chữ khó đọc hoặc bị đè; dòng dài không còn bị cắt ở cuối trang | Đó là lỗi trong chính file CV | Vài CV cũ dài thêm trang |
| Mẫu `pikachu` và `photo-sunrise` giữ màu cam sáng, chữ trên dải màu chuyển sang màu tối | Làm đậm màu cam thì thành màu gỉ | Tên và liên hệ đổi từ trắng sang tối |
| PDF chỉ chứa những gì in ra | Người nhận file đọc được dữ liệu kèm theo | Nhập lại PDF không lấy lại được mục đã ẩn; file JSON thì có |
| Đăng nhập và đăng ký đều hỏi có giữ CV đang làm dở không | Không tự chuyển hay tự xoá | Thêm một ô chọn |
| Phiên hết hạn thì chữ chưa lưu được giữ lại trên máy | Hết phiên không phải là yêu cầu xoá | Chữ nằm trên máy đó tới lần đăng nhập sau |
| Hỏi trước khi đóng tab khi chữ chỉ có trong tab đó | Đóng là mất | Cũng hỏi khi tải lại trang |
| Mô tả công việc chỉ lưu trên máy | Backend chưa có chỗ lưu | Không theo sang máy khác |
| Không hiện số lượt tải cho người xem | Chưa có gì đếm số đó | |
| "Huỷ" trong form ứng tuyển bỏ luôn; Quay lại, X và Esc thì hỏi | Chữ trên nút đã nói rõ | |

## Quyết định kỹ thuật

- Trang công khai không tải React Aria; có `NativeButton` nhẹ cho nút thường, và một test canh việc này.
- `apiClient` phân biệt "bị từ chối" (401) với "đang không vào được" (503): sự cố máy chủ không làm ai bị đăng xuất.
- Tài liệu trong trình duyệt được giữ khi danh sách từ máy chủ thiếu nó. Trò chuyện, phiên bản và mô tả công việc của CV đã xoá hẳn cũng ở lại, tốn ít dung lượng.
- Hai lần tạo có cùng đường dẫn và cùng nội dung được coi là một tài liệu.
- Hợp đồng dữ liệu (`contracts/`) giữ nguyên giá trị mặc định. CV đưa về "không có thiết kế" được đọc là cỡ chữ 10,5, lề 16 mm sau khi tải lại.
- Lịch sử cũ không ghi thuộc CV nào thì hiện thành nhóm riêng, không đoán và không xoá.
- Duyệt cuối chia cho ba người (dữ liệu, màn hình, dùng thử) vì phần thay đổi quá lớn cho một lượt đọc. Lỗi nằm giữa hai phần có thể bị sót.

## Cần đổi backend

1. ~~Link chia sẻ công khai trả về cả mục đã ẩn, cùng `userId`, `atsScore`, `linkedResumeId`.~~ Đã sửa ngày 25/12/2026 (`backend/internal/modules/document/domain/shared_view.go`).
2. Backend có cách tính điểm ATS riêng, khác điểm trên web.
3. `PATCH` hồ sơ ứng tuyển bỏ qua `null`, nên không xoá trắng được một số ô.
4. AI có sẵn của backend vẫn viết câu mẫu về lập trình cho mọi nghề; web chỉ che số liệu và ghi chú.
5. Agent kết nối qua MCP vẫn thấy ngày kết thúc đã ẩn.

## Lỗi nhỏ để lại

**Nhập CV**
- Cột bên cạnh lẫn vào công việc khi dưới hai cột có một câu chạy ngang trang.
- Bảng có ô xuống dòng có thể ghép nhầm công ty và ngày; bước xem lại có nhắc.
- Vài dòng của cột bên rơi sang trang 2 bị lẫn. Tiêu đề lạ viết hoa thường không nhận ra. Hai người tham chiếu cạnh nhau bị ghép sai. Dòng đầu bảng kỹ năng thành một kỹ năng. "英语 CET-6" bị tách. Công trình công bố thành dự án. Dấu đầu dòng vẽ bằng hình đôi khi bị nối.
- Khi nhập file JSON, mục không in ra (như giải thưởng chưa có tên) bị bỏ.

**Soạn và lưu**
- In từ trình soạn khi CV chưa có tên thì in cả dòng gợi ý tên. Tải PDF vẫn đúng.
- Hoàn tác AI bỏ sót một câu trong trường hợp rất hiếm (8 trên 24.000 lượt thử ngẫu nhiên).
- Hồ sơ vừa xoá mà đăng xuất ngay khi cửa sổ khác đang mở: việc xoá chạy ở lần đăng nhập sau trên trình duyệt này.
- Xoá cùng một hồ sơ ở hai tab rồi hoàn tác ở một tab: tab kia vẫn xoá.
- Bản sao của tài khoản đã hết phiên được giữ nhưng chưa có màn hình nào để xem.
- Điểm trên thẻ có thể chậm hơn sau khi một agent sửa CV.

**Giao diện và mã**
- Chữ Nhật, Hàn, Trung trong PDF hơi mảnh (có từ trước). Google Sans Flex không có số đo chữ dự phòng nên chữ có thể nhích nhẹ lúc tải trang.
- Nút đang tải và ô chọn bắt buộc chưa được trình đọc màn hình nói ra. Nút "Dismiss" ẩn trong hộp nổi còn tiếng Anh.
- Khoảng 134 câu chữ trùng nhau, vài hàm thông báo trùng nhau. Các file dài: `pdf-sections.tsx`, `use-cv-builder.ts`, `parse-text.ts`, `normalize-cv.ts`.

## Chưa ai kiểm tra

- Backend thật với tài khoản thật: nên thử lưu một email gõ dở rồi tải lại, tạo CV lúc mất mạng rồi có mạng lại, đăng ký từ tài khoản khách, chia sẻ có mật khẩu.
- Firefox, Safari, điện thoại thật, trình đọc màn hình thật.
- Nhà cung cấp AI thật; file Word mở bằng Word; CV thật làm từ Word hoặc Canva.
- Người bản ngữ đọc lại chữ Nhật, Hàn, Trung.
