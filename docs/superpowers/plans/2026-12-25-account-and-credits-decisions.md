# Tài khoản và lượt AI: quyết định đã đưa ra và việc còn lại

Đi kèm bản thiết kế [tài khoản](../specs/2026-12-25-account-identity-design.md) và [lượt AI](../specs/2026-12-25-ai-credits-design.md). Trong lúc làm có nhiều chỗ bản thiết kế không nói rõ; tài liệu này ghi lại đã chọn gì, vì sao, và cái giá nếu chọn sai.

## Tài khoản

| Quyết định | Vì sao | Cái giá |
|---|---|---|
| Email chỉ có mã 6 số, không có nút hay link | Chủ dự án chọn OTP 6 số | Muốn có link thì thêm token và một trang |
| Tài khoản có từ trước tính là chưa xác nhận; CV đã công khai vẫn công khai | Chưa ai từng xác nhận | Người cũ thấy dòng nhắc xác nhận |
| Khôi phục từ thùng rác một CV vốn đã công khai không tính là "công khai mới" | Giữ đúng hiện trạng | Người chưa xác nhận vẫn mở lại được link cũ |
| Tên hiển thị dài 2 đến 100 ký tự | Theo bản thiết kế | |
| Tối đa 80 mã đăng ký, xác nhận, đổi email mỗi ngày cho cả trang (`EMAIL_DAILY_CODE_LIMIT`); mã quên mật khẩu và thông báo không tính. Lần gửi lỗi cũng tính | Gói Resend miễn phí gửi khoảng 100 email mỗi ngày, và người quên mật khẩu phải luôn lấy lại được | Hơn 80 người đăng ký một ngày thì người sau phải chờ: nâng gói và nâng số này |
| Email lúc đăng ký không tính vào giới hạn gửi theo mạng; giới hạn đăng ký 5 lần mỗi 15 phút đã chặn | Nhiều người dùng chung một mạng vẫn phải đăng ký được | Mỗi mạng gửi được nhiều email hơn một chút |
| Trang quên mật khẩu trả lời sau ít nhất 2,5 giây và nói như nhau với mọi địa chỉ; lần bấm nào cũng tính vào giới hạn theo mạng | Không để lộ email nào có tài khoản | Người bấm liên tục hết lượt gửi sớm hơn |
| Gửi email xác nhận quá giờ thì mã bị xóa; gửi email quên mật khẩu quá giờ thì mã được giữ | Email có thể vẫn tới; xóa mã quên mật khẩu còn làm lộ tài khoản có tồn tại | Đôi khi phải xin mã mới, hoặc chờ 60 giây |
| Đổi tên người dùng: bỏ tối đa 3 tên khác nhau trong 30 ngày; lấy lại tên cũ của mình thì không tính | Chống giữ chỗ tên | |
| Địa chỉ công khai cũ chuyển hướng trong trình duyệt, máy chủ vẫn trả 200 | Chuyển hướng ở máy chủ sẽ tính thêm lượt xem | Địa chỉ cũ còn trong kết quả tìm kiếm một thời gian |
| Đăng xuất là đăng xuất mọi thiết bị, nhưng thiết bị khác còn dùng được tối đa 30 phút | Phiên ngắn hạn không thu hồi được ngay | |
| Khách đặt lại mật khẩu vẫn giữ phiên khách và CV đang làm | Không làm mất việc đang làm | |
| Xóa tài khoản mà không nhận được trả lời, sau đó phiên bị từ chối: coi như đã xóa, dọn dữ liệu trên máy | Người dùng đã yêu cầu xóa hết | Nếu phiên hết vì lý do khác thì chữ chưa lưu mất |
| Trang AI Agents vẫn tạo được token cho agent chỉ bằng cookie | Trang đó cần, và token không đổi được tài khoản | Script lạ chèn vào trang có thể tạo một token; token đó hiện trong danh sách và thu hồi được |

## Lượt AI: điều người dùng thấy

| Quyết định | Vì sao | Cái giá |
|---|---|---|
| Người đã đăng ký dùng AI của EzCV theo mặc định, khách dùng gợi ý theo mẫu. Ai từng để mặc định cũ được chuyển sang một lần | Không cần cài đặt gì | |
| Lượt miễn phí được tặng khi mở trang có AI của EzCV. Mỗi ngày tối đa 3 người trên một mạng (IPv6 tính theo /64), mỗi địa chỉ email một lần | Chống tạo tài khoản hàng loạt | Ký túc xá, văn phòng: người thứ tư phải chờ hôm sau (trang nói rõ) |
| Mọi nút dùng AI đều báo trước giá 1 lượt; AI nhận xét chỉ chạy khi bấm | Không ai mất lượt mà không biết | |
| Câu trả lời bị cắt vì quá dài: trò chuyện vẫn tính lượt và nói rõ; thư và nhận xét thì trả lại lượt | Nửa lá thư không dùng được | Chủ dự án chịu phí lần đó, tối đa 0,02 USD |
| AI chỉ viết câu mở đầu rồi lỗi thì trả lại lượt | Đó chưa phải câu trả lời | Như trên |
| Câu hỏi của người dùng quá dài thì bị từ chối, không bao giờ bị cắt ngầm; CV hay tin tuyển dụng dài thì được rút gọn và có thông báo | Không mất chữ trong im lặng | Phải tự rút gọn câu hỏi |
| Kết quả nhận xét và thư nháp đã trả lượt được giữ khi rời trang trong ứng dụng, nhưng mất khi tải lại hoặc đóng tab | Chỉ giữ trong bộ nhớ | Có thể phải trả thêm 1 lượt |
| Mẫu thư có sẵn chỉ được đề nghị khi AI lỗi, không tự chèn | Không ghi đè thư | |
| 10 yêu cầu trong ngày bị trả lại lượt mà vẫn tốn tiền (tính cả yêu cầu đang chạy) thì nghỉ tới hôm sau. Lần lỗi không tốn tiền không tính | Chống dùng chùa bằng nút Dừng, nhưng sự cố của Google không khóa người mua | |
| Mỗi gói ghi thêm "khoảng 833đ mỗi lượt" | Dễ so sánh | Xóa một dòng nếu không thích |
| Đơn quá hạn 24 giờ không còn hiện mã QR; tiền tới muộn vẫn tính trong 30 ngày | Tránh trả theo giá cũ | |
| Chuyển thiếu thì không cộng dồn nhiều lần chuyển; trang khuyên viết cho địa chỉ hỗ trợ | Hệ thống không đoán ý người chuyển | Chủ dự án xử lý bằng tay |
| Xóa tài khoản: báo số lượt đã mua sẽ mất; khi chưa tải được số thì nói chung chung | Thà cảnh báo thừa | Câu đó có thể hiện thoáng qua |
| Tiếng Anh gọi lượt là "credits" | Từ quen thuộc | |

## Lượt AI: tiền và vận hành

| Quyết định | Vì sao | Cái giá |
|---|---|---|
| Khoản tiền nào không chắc (có thể trùng, sai tài khoản, thiếu, không có mã) đều chờ chủ dự án xem, không tự cộng và không bỏ qua | Không cộng hai lần, không làm mất tiền của khách | Thỉnh thoảng phải kiểm tra bằng tay |
| Giao dịch báo từ hai đường (webhook và API) là một khi trùng id, số tiền, tài khoản, đơn, thời gian và không trái mã tham chiếu | Trùng id là bằng chứng mạnh, không tuyệt đối | |
| Lệnh `ezcv credits`: ngoài `unmatched`, `grant`, `refund`, `report` có thêm `find` và `dismiss`. Cộng hai lần cho cùng giao dịch phải xác nhận riêng | Tìm được đơn thường để hoàn tiền, đóng được báo động nhầm và tiền thừa đã trả | |
| Người mua đang có yêu cầu chạy lúc hoàn tiền có thể giữ lại 1 lượt | Không dừng yêu cầu đang chạy | Khoảng 700đ |
| `EZCV_SALES_PAUSED` ngừng bán nhưng vẫn nhận tiền của đơn cũ | Đơn nhận tiền muộn tới 30 ngày | Thêm một biến |
| Email về ngân sách (50, 80, 100%) và khoản tiền cần xem do job định kỳ gửi, muộn tối đa 6 giờ. Hết ngân sách thì AI vẫn dừng ngay | Không có tiến trình nền | |
| Chỉ có khóa OpenAI thì dùng `gpt-4o-mini` với giá ghi cố định trong mã | Không trộn giá hai nhà cung cấp | Chữ trên trang vẫn nói Gemini: hãy dùng khóa Gemini |
| Không rõ chi phí thì tính mức cao nhất 0,02 USD; yêu cầu bị bỏ dở do máy chủ sập cũng giữ mức đó | Ngân sách không bao giờ bị tính thiếu | Dừng sớm hơn một chút |
| Trong một yêu cầu, các lần gọi AI tiếp theo chỉ dùng phần còn lại của 0,02 USD | Chặn trên cho mỗi lượt | Câu trả lời cuối của yêu cầu phức tạp có thể ngắn hơn |
| SePay API bản v1 để đối soát | Có tài liệu và đang chạy | Sau này thay một file |
| VietinBank chỉ cảnh báo lúc khởi động | Tài khoản doanh nghiệp có thể dùng được | |
| Docker Compose chỉ mở cổng 3000 cho chính máy đó (`FRONTEND_BIND_ADDRESS`) | Người ngoài không giả được địa chỉ IP | Muốn mở bằng điện thoại thì đặt `0.0.0.0` |

## Để lại, chưa sửa

Đều là trường hợp hiếm hoặc nhẹ.

- Tài khoản: vài khe hẹp khi hai việc xảy ra cùng lúc (đăng nhập trùng lúc đặt lại mật khẩu khi đồng hồ máy chủ và database lệch nhau; làm mới phiên hai lần; bấm quên mật khẩu song song; một token agent tạo đúng lúc đặt lại mật khẩu). Thao tác tài khoản được gửi lại sau khi làm mới phiên không kiểm tra có còn cùng một người không.
- Đăng ký khi đã hết hạn mức email trong ngày: câu đầu tiên chỉ nói chung là chưa gửi được.
- Ctrl-click vào "Đổi email" hay "Để sau" ở trang xác nhận bị tính là đã rời trang.
- Cùng một CV mở ở hai tab: tab kia có thể còn hiện câu hỏi đã gửi hoặc bị trả lại; áp dụng một gợi ý ở tab chưa kịp cập nhật sẽ lưu lại cuộc trò chuyện vừa xóa.
- Bộ nhớ trình duyệt đầy: câu hỏi đã được trả lời có thể hiện lại trong ô nhập sau khi tải lại trang; một câu hỏi bị trả lại có thể lấy chỗ của cuộc trò chuyện cũ.
- Máy chủ sập giữa câu trả lời: trang nói lượt đã tính, sau đó lượt được trả lại.
- Yêu cầu chưa tới được máy chủ: trang chỉ nói "chưa rõ lượt có được tính không".
- Có 10 yêu cầu chạy cùng lúc: trang nói mai mới dùng lại được, dù thật ra sớm hơn. Khi AI trả lời qua nhiều bước, bước giữa bị cắt không được nhắc tới.
- Tab để mở hơn 24 giờ còn hiện mã QR tới khi bấm vào; lỗi mua có thể biến mất nếu AI bị tắt đúng lúc đó.
- `refund` sau `--other-account` ghi tên người mua, không ghi tài khoản bị trừ lượt; `find --email` hiện tổng của giao dịch.
- Hộp xóa tài khoản đôi khi đọc số dư hai lần. Một số nút trong bảng Kiểm tra còn nhỏ hơn 48px.
- Sau khi tải lại, đoạn thư do AI viết trước đó được coi là chữ của người dùng.
- Gợi ý theo mẫu vẫn viết tiếng Anh cho CV tiếng Việt.
- Cả dự án chưa có sitemap và hreflang.

## Chưa kiểm tra được

Resend, Gemini, SePay và ngân hàng thật; Firewall thật trên Vercel; điện thoại thật; Safari, Firefox; trình đọc màn hình. Bản dịch zh-CN, zh-TW, ja, ko chưa có người bản ngữ đọc. Các bước thử thật nằm ở [docs/05](../../05-dev-and-deploy.md), mục 6.11 và 6.12.
