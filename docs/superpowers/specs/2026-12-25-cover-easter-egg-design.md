# Easter egg trên ảnh bìa template: thiết kế

Ngày: 2026-12-25 · Trạng thái: chờ chủ dự án duyệt

## Mục đích

Ảnh bìa hiện rất chung chung: 32 bìa không chân dung đều là "Alex Mercer", 14 bìa có chân dung
xoay quanh 7 người. Thay bằng nhân vật nổi tiếng kể theo giọng CV hài hước. Đây chỉ là easter egg:
ai để ý kỹ mới thấy, không có gì trên giao diện chỉ vào nó.

## Mục tiêu

- Render lại 46 ảnh bìa với 16 nhân vật lịch sử (tiếng Anh) và 8 nhân vật cổ tích (tiếng Việt).
- Vẽ mới 8 chân dung minh họa cho nhóm cổ tích.
- CV mẫu để người dùng sửa: chỉ đổi danh tính, nội dung giữ nghiêm túc.

## Không làm

- Không đổi giao diện: không khung xem lớn, không chú thích, không hiệu ứng khi rê chuột.
- Không đổi tên, thứ tự, bố cục hay màu của template.
- Không đổi chữ gợi ý trong ô nhập ("e.g. Alex Mercer") và dữ liệu dùng để so sánh PDF.

## Điều phải tránh

- Người đương thời, hoặc người mất chưa tới 100 năm. Ảnh người thật.
- Chuyện lịch sử sai: sự kiện và năm phải đúng, chỉ giọng kể là đùa.
- Đùa về cái chết, tôn giáo, giới tính, dân tộc.
- Câu đùa lọt vào nội dung CV mẫu mà người dùng có thể gửi đi.
- Nhãn "Việt Nam" cho nhóm có ảnh, trong tên, danh mục hay id.

## Các cách đã cân nhắc

1. **Chỉ thay ảnh bìa (đã chọn).** Không đổi giao diện. Ảnh chỉ hiện rộng khoảng 240px nên câu đùa
   chính phải nằm ở tên và chức danh; phần còn lại dành cho người soi kỹ.
2. Thêm khung bấm để xem lớn. Đọc được cả CV, nhưng thêm giao diện cho một thứ chỉ là easter egg.
3. Thêm câu đùa dưới mỗi thẻ. Ai cũng thấy, nhưng làm rối thư viện và không còn là easter egg.

Chủ dự án chọn cách 1: "nó chỉ là easter egg thôi mà, ai để ý kĩ thì mới thấy thôi".

## Nhân vật lịch sử: 32 bìa tiếng Anh

Mỗi người có một CV đầy đủ và đứng trên 2 bìa không cạnh nhau.

| Nhân vật | Chức danh trên bìa | Template |
|---|---|---|
| Leonardo da Vinci | Military Engineer & Architect \| Can Also Paint | harvard-ats-clean, ditto |
| Ada Lovelace | Programmer \| Awaiting First Computer | tech-minimal, azurill |
| Charles Babbage | Hardware Founder \| Prototype Almost Ready Since 1822 | terminal-noir, brutalist-mono |
| Napoleon Bonaparte | Emperor \| Open to Relocation, Except Islands | executive-serif, glalie |
| Isaac Newton | Mathematician \| Remote During the Plague | compact-dense, timeline-atlas |
| William Shakespeare | Playwright \| Fluent in Words He Made Up | editorial-kicker, monolith-dark |
| Florence Nightingale | Nurse & Statistician \| Saves Lives With Charts | bronzor, leafish |
| Charles Darwin | Naturalist \| Five-Year Unpaid Internship at Sea | kakuna, ribbon-creative |
| Gustave Eiffel | Engineer \| Temporary Structures Since 1889 | lapras, nordic-pastel |
| Sun Tzu | Strategy Consultant \| Best Battles Never Fought | meowth, gengar |
| Johannes Gutenberg | Printing Founder \| Went Viral in 1455 | onyx, modern-split |
| Niccolò Machiavelli | Management Consultant \| Feared, Ideally Also Loved | persian, corporate-clean |
| Galileo Galilei | Astronomer \| Working From Home Since 1633 | porygon, ditgar |
| Michelangelo | Sculptor \| Ceilings on Request | rhyhorn, swiss-grid |
| Cleopatra VII | Head of State \| Seldom Needs an Interpreter | scizor, chikorita |
| Wolfgang Amadeus Mozart | Composer \| 30 Years' Experience at 35 | smeargle, pikachu |

Ba bìa ở trang chủ là Leonardo (đứng trước), Ada Lovelace và Newton.

## Nhân vật cổ tích: 14 bìa tiếng Việt có chân dung

| Vai trò | Nhân vật | Chức danh và ý đùa chính | Template |
|---|---|---|---|
| Kế toán | Tấm | Chuyên viên phân loại thóc gạo; quản lý đội chim sẻ, đối soát không lệch một hạt | photo-single, photo-burgundy |
| Nhân sự | Bà Nguyệt | Chuyên gia ghép đôi; hợp đồng trọn đời, công cụ chính là chỉ đỏ | photo-timeline, photo-blush |
| Marketing | Mai An Tiêm | Trưởng nhóm marketing dưa hấu; khắc tên lên dưa thả ra biển, chi phí quảng cáo 0 đồng | photo-sage, photo-twotone |
| IT hỗ trợ | Thạch Sanh | Nhân viên xử lý sự cố chằn tinh; niêu cơm tự mở rộng theo số người dùng | photo-navy, photo-band, photo-minimal |
| Kinh doanh | Thằng Bờm | Chuyên viên đàm phán; từ chối ba bò chín trâu, chốt đơn nắm xôi | photo-teal, photo-sunrise |
| Chăm sóc khách hàng | Ông Bụt | Chuyên viên hỗ trợ; luôn mở đầu bằng "Vì sao con khóc?" | photo-elegant |
| Thiết kế | Lang Liêu | Nhà thiết kế sản phẩm; hai hình cơ bản là vuông và tròn, thắng cuộc thi chọn người nối ngôi | photo-lavender |
| Mới ra trường | Thánh Gióng | Ứng viên mới ra trường; ba năm đầu không phát biểu, sau đó tăng trưởng vượt bậc | photo-graduate |

## CV mẫu để người dùng sửa

Đổi tên, email, trang web và tên tài khoản cho khớp nhau. Kinh nghiệm, kỹ năng, số liệu giữ nguyên.

| CV mẫu | Danh tính mới |
|---|---|
| Công nghệ (tiếng Anh), CV hiện khi mở trình soạn thảo mà chưa có CV | Ada Lovelace |
| Kinh doanh (tiếng Anh) | Cleopatra |
| Sáng tạo (tiếng Anh) | Leonardo da Vinci |
| Y khoa, học thuật (tiếng Anh) | Hippocrates |
| Tổng quát (tiếng Anh) | Gustave Eiffel |
| Công nghệ / các ngành khác (tiếng Việt) | Thạch Sanh / Mai An Tiêm |
| Nhật, Hàn, Trung giản thể, Trung phồn thể | Ada Lovelace, viết theo chữ của từng ngôn ngữ |

## Ràng buộc

- Ảnh bìa render bằng `frontend/scripts/render-templates.mjs`, từ đúng bộ máy PDF của sản phẩm,
  giữ cỡ 640×906 và lề, cỡ chữ riêng của từng template.
- Ngày tháng trong CV là chuỗi tự do, nên "51 BC" hay "Đời Hùng Vương thứ 6" ghi được.
- Bài kiểm tra CV mẫu theo vai trò đang đòi ngày sinh dạng dd/mm/yyyy: nới cho nhân vật cổ tích.
  Các bài kiểm tra còn lại giữ nguyên, gồm chân dung tối đa 40 KB.
- Email dùng `example.com`. Trang web và tài khoản trên bìa không được trỏ tới người thật.

## Để người làm quyết định

- Nơi đặt dữ liệu 16 CV lịch sử, miễn là không vào gói tải về trình duyệt.
- Câu chữ cụ thể trong từng CV, theo các quy tắc trên. Tra lại từng sự kiện lịch sử trước khi render.
- Nét vẽ 8 chân dung, theo phong cách các chân dung hiện có.

## Hoàn thành khi

- Đủ 46 bìa mới, không còn Alex Mercer trên bìa nào. Xem từng bìa: không tràn chữ, không chồng chữ,
  tên và chức danh đọc được ở cỡ 240px.
- Hai bìa cạnh nhau trong thư viện không trùng nhân vật.
- `npm run lint`, `npm run typecheck`, `npm test` đều qua.
