import type { Article } from './article-types.ts';

/** Vietnamese article bodies. Slugs, order and categories mirror `articles-en.ts`. */
export const ARTICLES_VI: Article[] = [
  {
    slug: 'resume-structure',
    category: 'basics',
    publishedAt: '2026-12-19',
    readMinutes: 6,
    title: 'Cấu trúc một CV chuẩn: cần những mục gì và sắp xếp ra sao',
    excerpt:
      'Nhà tuyển dụng thường chỉ lướt CV trong vài chục giây. Một cấu trúc quen thuộc giúp họ tìm thấy đúng thông tin cần tìm, đúng chỗ họ chờ đợi.',
    content: `
      <p class="lead">Một CV tốt không cần sáng tạo về bố cục. Người đọc đã quen một thứ tự nhất định, và CV của bạn càng đi theo thứ tự đó thì họ càng ít tốn công để thấy điểm mạnh của bạn.</p>

      <h3>Các mục nên có</h3>
      <ul>
        <li><strong>Phần đầu (header):</strong> họ tên, chức danh bạn đang nhắm tới, email, số điện thoại, thành phố và một đường dẫn chuyên môn như LinkedIn hoặc portfolio.</li>
        <li><strong>Tóm tắt:</strong> 2 đến 4 câu nói bạn là ai, giỏi gì và đang tìm vị trí nào.</li>
        <li><strong>Kinh nghiệm làm việc:</strong> công việc gần nhất đặt trên cùng, mỗi vị trí có tên công ty, chức danh, thời gian và 3 đến 5 gạch đầu dòng về kết quả.</li>
        <li><strong>Học vấn:</strong> trường, ngành, năm tốt nghiệp. Chỉ ghi điểm GPA khi nó là điểm cộng.</li>
        <li><strong>Kỹ năng:</strong> nhóm theo loại (chuyên môn, công cụ, ngôn ngữ) thay vì liệt kê một dòng dài.</li>
        <li><strong>Mục bổ sung khi liên quan:</strong> dự án, chứng chỉ, giải thưởng, hoạt động tình nguyện, ngoại ngữ.</li>
      </ul>

      <h3>Thứ tự phụ thuộc vào giai đoạn sự nghiệp</h3>
      <p>Nguyên tắc chung: điều thuyết phục nhất đặt lên trước.</p>
      <ul>
        <li><strong>Đã đi làm vài năm:</strong> Tóm tắt, Kinh nghiệm, Kỹ năng, Học vấn.</li>
        <li><strong>Sinh viên hoặc mới tốt nghiệp:</strong> Tóm tắt, Học vấn, Dự án, Hoạt động, Kỹ năng. Dự án và hoạt động ngoại khóa lúc này đóng vai trò kinh nghiệm.</li>
        <li><strong>Chuyển ngành:</strong> đưa Kỹ năng và Dự án liên quan tới ngành mới lên trên Kinh nghiệm cũ.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">MẸO TRONG EZCV</div>
        Trong trình soạn thảo, bạn có thể kéo thả để đổi thứ tự các mục và ẩn mục chưa cần mà không mất dữ liệu đã nhập.
      </div>

      <h3>CV nên dài bao nhiêu?</h3>
      <p>Với phần lớn người dưới khoảng 7 năm kinh nghiệm, một trang là đủ và dễ đọc nhất. Hai trang hợp lý khi bạn có nhiều vị trí liên quan trực tiếp tới công việc đang ứng tuyển. Đừng kéo dài CV bằng cách tăng cỡ chữ hay lề; cũng đừng ép xuống một trang bằng chữ quá nhỏ.</p>

      <h3>Những thứ nên bỏ</h3>
      <ul>
        <li>Tiêu đề "CV" hay "Sơ yếu lý lịch" ở đầu trang: tên của bạn mới là tiêu đề.</li>
        <li>Câu "Người tham chiếu sẽ cung cấp khi được yêu cầu": ai cũng biết điều đó.</li>
        <li>Kinh nghiệm quá cũ hoặc không liên quan, trừ khi nó lấp một khoảng trống lớn.</li>
        <li>Đoạn văn dài kín trang: người đọc lướt theo gạch đầu dòng, không đọc theo đoạn.</li>
      </ul>

      <h3>Kiểm tra nhanh trước khi gửi</h3>
      <p>Đặt CV trước mặt trong khoảng 10 giây rồi tự hỏi: người đọc đã biết bạn làm nghề gì, ở cấp độ nào, và thành tích đáng chú ý nhất là gì chưa? Nếu chưa, hãy đưa thông tin đó lên phần đầu và phần tóm tắt.</p>
    `,
  },
  {
    slug: 'ats-friendly-resume',
    category: 'ats',
    publishedAt: '2026-12-17',
    readMinutes: 7,
    title: 'CV chuẩn ATS là gì? 7 nguyên tắc để hệ thống đọc đúng CV của bạn',
    excerpt:
      'ATS hiếm khi tự "loại" bạn. Rủi ro thật là CV bị đọc sai thông tin, khiến bạn không hiện ra khi nhà tuyển dụng tìm kiếm ứng viên.',
    content: `
      <p class="lead">ATS (Applicant Tracking System) là phần mềm doanh nghiệp dùng để nhận và quản lý hồ sơ. Nhiều hệ thống tự tách CV thành các trường dữ liệu như họ tên, kinh nghiệm, kỹ năng, để nhà tuyển dụng lọc và tìm kiếm. "Chuẩn ATS" nghĩa là CV được tách đúng.</p>

      <h3>Hiểu đúng về ATS</h3>
      <p>Có một quan niệm phổ biến rằng ATS tự động loại phần lớn CV. Thực tế, quyết định thường vẫn do người đọc. Điều ATS ảnh hưởng là CV của bạn có được tìm thấy và hiển thị đúng hay không. Một CV đẹp nhưng bị đọc thành chữ lộn xộn sẽ khó lọt vào danh sách mà nhà tuyển dụng mở ra xem.</p>

      <h3>1. Dùng bố cục một cột</h3>
      <p>Bố cục hai cột có thể khiến trình đọc ghép chữ của cột trái và cột phải thành cùng một dòng. Bố cục một cột giữ đúng thứ tự đọc từ trên xuống dưới.</p>

      <h3>2. Đặt tên mục quen thuộc</h3>
      <p>Dùng "Kinh nghiệm làm việc", "Học vấn", "Kỹ năng" thay vì những tên sáng tạo như "Hành trình của tôi". Hệ thống nhận diện mục dựa vào những tiêu đề phổ biến.</p>

      <h3>3. Không giấu thông tin trong bảng, hộp chữ hay ảnh</h3>
      <p>Chữ nằm trong hình ảnh không đọc được. Bảng và hộp chữ đôi khi bị bỏ qua hoặc đọc sai thứ tự. Thông tin liên hệ đặt trong phần header/footer của Word cũng có thể bị bỏ sót.</p>

      <h3>4. Xuất PDF có lớp chữ thật</h3>
      <p>Hãy thử bôi đen chữ trong file PDF. Nếu chọn được từng chữ, hệ thống cũng đọc được. Nếu là bản scan hoặc ảnh chụp, bạn cần xuất lại. Khi tin tuyển dụng yêu cầu DOCX, hãy gửi đúng định dạng đó.</p>

      <h3>5. Viết ngày tháng nhất quán</h3>
      <p>Chọn một định dạng như <code>03/2022 – 08/2024</code> và giữ nguyên trong toàn bộ CV. Định dạng lẫn lộn dễ khiến hệ thống tính sai số năm kinh nghiệm.</p>

      <h3>6. Dùng đúng thuật ngữ trong tin tuyển dụng</h3>
      <p>Nếu tin tuyển dụng viết "Quản lý dự án", đừng chỉ viết "Điều phối công việc". Với tên viết tắt, ghi cả hai dạng một lần, ví dụ "Tối ưu hóa công cụ tìm kiếm (SEO)", vì nhà tuyển dụng có thể tìm bằng một trong hai.</p>

      <h3>7. Giữ font và định dạng đơn giản</h3>
      <p>Font phổ biến, cỡ chữ thân bài khoảng 10 đến 11, gạch đầu dòng tiêu chuẩn. Ký hiệu trang trí và biểu tượng thay chữ (ví dụ icon điện thoại thay cho số điện thoại) có thể bị đọc thành ký tự lạ.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">KIỂM TRA TRONG EZCV</div>
        Các mẫu CV của EzCV xuất PDF có lớp chữ thật. Mở thẻ <strong>Kiểm tra</strong> trong trình soạn thảo để xem điểm CV và những chỗ cần sửa trước khi nộp.
      </div>

      <h3>Tóm lại</h3>
      <p>CV chuẩn ATS không cần xấu hay đơn điệu. Nó chỉ cần cấu trúc rõ ràng để cả phần mềm lẫn con người đọc đúng điều bạn muốn nói.</p>
    `,
  },
  {
    slug: 'xyz-bullet-points',
    category: 'writing',
    publishedAt: '2026-12-15',
    readMinutes: 7,
    title: 'Viết gạch đầu dòng kinh nghiệm theo công thức XYZ',
    excerpt:
      '"Chịu trách nhiệm quản lý fanpage" không cho người đọc biết bạn làm tốt đến đâu. Công thức XYZ biến mô tả công việc thành thành tích có thể đo được.',
    content: `
      <p class="lead">Phần lớn CV mô tả nhiệm vụ: bạn được giao làm gì. Nhà tuyển dụng muốn biết kết quả: bạn đã làm được gì và nó tạo ra khác biệt ra sao. Công thức XYZ giúp bạn viết theo hướng thứ hai.</p>

      <h3>Công thức</h3>
      <p><strong>Đạt được [X], đo bằng [Y], nhờ làm [Z].</strong></p>
      <ul>
        <li><strong>X</strong> là kết quả hoặc thành tích.</li>
        <li><strong>Y</strong> là con số hoặc bằng chứng cho thấy mức độ của kết quả.</li>
        <li><strong>Z</strong> là việc cụ thể bạn đã làm để tạo ra kết quả đó.</li>
      </ul>
      <p>Thứ tự trong câu có thể linh hoạt. Điều quan trọng là có đủ cả ba phần.</p>

      <h3>Trước và sau</h3>
      <div class="schematic-callout">
        <div class="schematic-callout__label">MARKETING</div>
        <p><strong>Trước:</strong> Chịu trách nhiệm quản lý fanpage công ty.</p>
        <p><strong>Sau:</strong> Tăng lượng tương tác trung bình mỗi bài lên 45% trong 6 tháng bằng cách xây lịch nội dung theo tuần và thử nghiệm 3 định dạng video ngắn.</p>
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">KINH DOANH</div>
        <p><strong>Trước:</strong> Tìm kiếm và chăm sóc khách hàng doanh nghiệp.</p>
        <p><strong>Sau:</strong> Ký mới 18 khách hàng doanh nghiệp, đạt 120% chỉ tiêu doanh số năm 2025, nhờ xây danh sách khách hàng mục tiêu theo ngành và quy trình gọi lại sau 48 giờ.</p>
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">KẾ TOÁN</div>
        <p><strong>Trước:</strong> Làm báo cáo tài chính hằng tháng.</p>
        <p><strong>Sau:</strong> Rút thời gian khóa sổ cuối tháng từ 8 xuống 5 ngày làm việc bằng cách chuẩn hóa mẫu đối chiếu và tự động hóa bảng tính công nợ.</p>
      </div>

      <h3>Khi không có con số</h3>
      <p>Không phải công việc nào cũng có doanh số. Bạn vẫn có thể đo bằng:</p>
      <ul>
        <li><strong>Quy mô:</strong> số người, số khách hàng, số dự án, ngân sách bạn phụ trách.</li>
        <li><strong>Tần suất:</strong> bao nhiêu báo cáo mỗi tuần, bao nhiêu sự kiện mỗi quý.</li>
        <li><strong>Thời gian:</strong> nhanh hơn bao nhiêu, xong trước hạn bao lâu.</li>
        <li><strong>Chất lượng:</strong> giảm lỗi, được khen thưởng, được giao thêm trách nhiệm.</li>
      </ul>
      <p>Chỉ dùng con số bạn có thể giải thích trong buổi phỏng vấn. Một con số ước lượng trung thực tốt hơn một con số đẹp nhưng không có cơ sở.</p>

      <h3>Mẹo viết</h3>
      <ul>
        <li>Mở đầu bằng động từ mạnh: tăng, giảm, xây dựng, triển khai, dẫn dắt, đàm phán.</li>
        <li>Tránh "chịu trách nhiệm", "tham gia", "hỗ trợ" khi bạn có thể nói rõ kết quả.</li>
        <li>Mỗi vị trí 3 đến 5 gạch đầu dòng, thành tích nổi bật nhất đặt đầu tiên.</li>
        <li>Mỗi gạch đầu dòng gói trong một đến hai dòng.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">TRONG EZCV</div>
        Trình chấm điểm ATS của EzCV đánh giá từng gạch đầu dòng: có động từ hành động không, có số liệu định lượng không. Bạn cũng có thể nhờ AI gợi ý viết lại theo cấu trúc XYZ, rồi tự sửa cho đúng sự thật.
      </div>
    `,
  },
  {
    slug: 'resume-summary',
    category: 'writing',
    publishedAt: '2026-12-12',
    readMinutes: 5,
    title: 'Viết phần tóm tắt CV trong 3 câu khiến nhà tuyển dụng muốn đọc tiếp',
    excerpt:
      'Phần tóm tắt là đoạn đầu tiên người đọc thấy. "Năng động, chăm chỉ, ham học hỏi" không nói lên điều gì. Đây là cách viết một đoạn cụ thể và đáng tin.',
    content: `
      <p class="lead">Phần tóm tắt (Summary) là lời giới thiệu ngắn ở đầu CV. Nó trả lời ba câu hỏi: bạn là ai, bạn mạnh ở đâu, và bạn đang tìm gì.</p>

      <h3>Cấu trúc 3 câu</h3>
      <ol>
        <li><strong>Bạn là ai:</strong> chức danh, số năm kinh nghiệm, lĩnh vực chuyên sâu.</li>
        <li><strong>Bằng chứng:</strong> một hoặc hai thành tích tiêu biểu, có con số nếu được.</li>
        <li><strong>Hướng đi:</strong> loại vị trí hoặc giá trị bạn muốn mang tới cho công ty.</li>
      </ol>

      <h3>Ví dụ theo từng trường hợp</h3>
      <div class="schematic-callout">
        <div class="schematic-callout__label">ĐÃ CÓ KINH NGHIỆM</div>
        Chuyên viên tuyển dụng với 5 năm kinh nghiệm tuyển vị trí kỹ thuật cho công ty công nghệ. Đã xây quy trình phỏng vấn giúp rút thời gian tuyển trung bình từ 45 xuống 30 ngày. Đang tìm vai trò dẫn dắt mảng tuyển dụng tại doanh nghiệp đang mở rộng.
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">CHUYỂN NGÀNH</div>
        Giáo viên tiếng Anh 4 năm chuyển sang thiết kế trải nghiệm học tập. Đã tự thiết kế 3 khóa học trực tuyến với hơn 600 học viên và hoàn thành chứng chỉ thiết kế UX. Mong muốn xây dựng nội dung đào tạo cho đội ngũ sản phẩm.
      </div>
      <div class="schematic-callout">
        <div class="schematic-callout__label">MỚI TỐT NGHIỆP</div>
        Cử nhân Tài chính, tốt nghiệp loại Giỏi. Trưởng nhóm dự án phân tích dữ liệu bán lẻ đạt giải nhì cuộc thi cấp trường, thành thạo Excel và Power BI. Tìm vị trí chuyên viên phân tích tài chính để phát triển trong môi trường số liệu.
      </div>

      <h3>Những lỗi thường gặp</h3>
      <ul>
        <li><strong>Tính từ không có bằng chứng:</strong> "năng động", "nhiệt huyết", "có trách nhiệm". Hãy để thành tích nói thay.</li>
        <li><strong>Viết về điều bạn muốn nhận:</strong> "tìm môi trường để học hỏi". Hãy nói bạn đóng góp được gì.</li>
        <li><strong>Quá dài:</strong> quá 4 câu thì người đọc bỏ qua.</li>
        <li><strong>Dùng một bản cho mọi nơi:</strong> chỉnh lại chức danh và thành tích theo từng vị trí ứng tuyển.</li>
      </ul>

      <h3>Tóm tắt hay mục tiêu nghề nghiệp?</h3>
      <p>Mục tiêu nghề nghiệp (Objective) chỉ nói điều bạn muốn. Tóm tắt nói điều bạn đã làm được và hướng đi tiếp theo. Với hầu hết ứng viên, tóm tắt hiệu quả hơn. Sinh viên chưa có thành tích có thể viết mục tiêu, nhưng vẫn nên kèm một điểm mạnh cụ thể.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">MẸO</div>
        Viết phần tóm tắt sau cùng, khi phần kinh nghiệm đã xong. Lúc đó bạn chỉ cần chọn ra thành tích mạnh nhất để đưa lên đầu.
      </div>
    `,
  },
  {
    slug: 'tailor-resume-to-job-description',
    category: 'ats',
    publishedAt: '2026-12-09',
    readMinutes: 6,
    title: 'Điều chỉnh CV theo từng tin tuyển dụng mà không nhồi từ khóa',
    excerpt:
      'Một CV dùng chung cho mọi vị trí hiếm khi nổi bật. Chỉ cần 15 phút đối chiếu với tin tuyển dụng là CV của bạn đã sát yêu cầu hơn nhiều.',
    content: `
      <p class="lead">Nhà tuyển dụng tìm người khớp với một vị trí cụ thể. Điều chỉnh CV theo từng tin tuyển dụng (JD) không có nghĩa là viết lại từ đầu, mà là đưa đúng kinh nghiệm liên quan lên trước và gọi tên nó bằng ngôn ngữ của nhà tuyển dụng.</p>

      <h3>Bước 1: Đọc tin tuyển dụng và đánh dấu</h3>
      <p>Chia các yêu cầu thành hai nhóm:</p>
      <ul>
        <li><strong>Bắt buộc:</strong> những gì xuất hiện trong phần "Yêu cầu", được nhắc nhiều lần, hoặc nằm ngay trong chức danh.</li>
        <li><strong>Ưu tiên:</strong> những gì có cụm "là một lợi thế", "ưu tiên ứng viên".</li>
      </ul>

      <h3>Bước 2: Đối chiếu với CV của bạn</h3>
      <p>Với mỗi yêu cầu bắt buộc, tìm bằng chứng trong CV. Có ba khả năng: đã có và rõ ràng; có nhưng đang viết bằng từ khác; hoặc chưa có. Trường hợp thứ hai là chỗ bạn được lợi nhiều nhất khi sửa.</p>

      <h3>Bước 3: Sửa những chỗ có tác động lớn nhất</h3>
      <ul>
        <li><strong>Chức danh mục tiêu ở đầu CV:</strong> dùng đúng tên vị trí trong tin tuyển dụng nếu nó phản ánh đúng bạn.</li>
        <li><strong>Phần tóm tắt:</strong> nêu 1 hoặc 2 thế mạnh khớp với yêu cầu bắt buộc.</li>
        <li><strong>Thứ tự gạch đầu dòng:</strong> đưa thành tích liên quan nhất lên đầu mỗi vị trí.</li>
        <li><strong>Mục kỹ năng:</strong> dùng đúng tên công cụ và thuật ngữ trong tin tuyển dụng.</li>
      </ul>

      <h3>Ranh giới giữa điều chỉnh và nhồi từ khóa</h3>
      <p>Mỗi từ khóa nên xuất hiện trong một câu có ngữ cảnh, ví dụ một thành tích dùng kỹ năng đó. Lặp một từ nhiều lần, chèn chữ trắng ẩn, hay ghi kỹ năng bạn không có đều phản tác dụng: người đọc nhận ra ngay, và câu hỏi phỏng vấn sẽ đi thẳng vào những chỗ đó.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">QUY TẮC</div>
        Chỉ thêm điều bạn sẵn sàng giải thích bằng một ví dụ cụ thể trong buổi phỏng vấn.
      </div>

      <h3>Bước 4: Lưu thành bản riêng</h3>
      <p>Giữ một bản CV gốc đầy đủ, rồi tạo bản sao cho từng nhóm vị trí. Đặt tên file rõ ràng, ví dụ <code>NguyenVanA_ChuyenVienMarketing.pdf</code>, và ghi lại bản nào đã gửi cho công ty nào.</p>

      <div class="schematic-callout">
        <div class="schematic-callout__label">TRONG EZCV</div>
        Dán tin tuyển dụng vào mục "Đối chiếu JD" của phần "Kiểm tra" để xem từ khóa nào đã có và còn thiếu. Dùng "Nhân bản" để tạo bản riêng cho từng vị trí, và gắn CV đã gửi vào đơn ứng tuyển trong trang "Ứng tuyển".
      </div>
    `,
  },
  {
    slug: 'resume-photo-and-personal-details',
    category: 'basics',
    publishedAt: '2026-12-05',
    readMinutes: 5,
    title: 'Ảnh, ngày sinh, địa chỉ: thông tin cá nhân nào nên có trên CV?',
    excerpt:
      'Câu trả lời phụ thuộc vào thị trường bạn ứng tuyển. Một tấm ảnh được mong đợi ở nơi này có thể gây bất lợi ở nơi khác.',
    content: `
      <p class="lead">Phần thông tin cá nhân là nơi thói quen của từng quốc gia khác nhau nhiều nhất. Hãy quyết định dựa trên nơi bạn nộp hồ sơ, không phải thói quen viết CV ở nơi bạn lớn lên.</p>

      <h3>Thông tin luôn nên có</h3>
      <ul>
        <li><strong>Họ tên</strong> và <strong>chức danh mục tiêu</strong>.</li>
        <li><strong>Email chuyên nghiệp:</strong> tốt nhất là theo họ tên, tránh địa chỉ kiểu biệt danh.</li>
        <li><strong>Số điện thoại</strong> có mã quốc gia khi ứng tuyển ở nước ngoài.</li>
        <li><strong>Thành phố nơi bạn sống:</strong> không cần số nhà và tên đường.</li>
        <li><strong>Một đường dẫn chuyên môn:</strong> LinkedIn, portfolio hoặc GitHub nếu liên quan tới công việc.</li>
      </ul>

      <h3>Ảnh đại diện: tùy thị trường</h3>
      <ul>
        <li><strong>Việt Nam:</strong> nhiều nhà tuyển dụng quen với CV có ảnh, nhưng ảnh không bắt buộc. Nếu dùng, hãy chọn ảnh chân dung rõ mặt, nền trơn, trang phục lịch sự.</li>
        <li><strong>Nhật Bản, Hàn Quốc:</strong> mẫu hồ sơ truyền thống thường có ô dán ảnh, nên ảnh thường được mong đợi.</li>
        <li><strong>Mỹ, Anh, Canada, Úc:</strong> thường khuyên không để ảnh. Nhiều công ty tránh nhận CV có ảnh để hạn chế thiên kiến khi tuyển chọn.</li>
        <li><strong>Châu Âu:</strong> khác nhau theo từng nước. Một số nơi như Đức vẫn quen với ảnh, nhưng xu hướng chung đang bớt dần.</li>
      </ul>
      <p>Khi không chắc, hãy xem CV của người đang làm đúng vị trí đó tại thị trường đó, hoặc đọc kỹ hướng dẫn trong tin tuyển dụng.</p>

      <h3>Ngày sinh, giới tính, tình trạng hôn nhân</h3>
      <p>Ở Mỹ, Anh và nhiều nước châu Âu, những thông tin này thường được khuyên bỏ đi vì không liên quan tới năng lực và có thể dẫn tới phân biệt đối xử. Ở Việt Nam và một số nước châu Á, một số nhà tuyển dụng vẫn hỏi, nhưng ngày càng ít CV ghi các thông tin này. Nếu không được yêu cầu, bạn không cần ghi.</p>

      <h3>Những thứ không nên đưa vào</h3>
      <ul>
        <li>Số CMND/CCCD, số hộ chiếu, số tài khoản ngân hàng.</li>
        <li>Địa chỉ nhà đầy đủ.</li>
        <li>Mức lương hiện tại, trừ khi được yêu cầu rõ.</li>
        <li>Đường dẫn tới mạng xã hội cá nhân không liên quan tới công việc.</li>
      </ul>

      <div class="schematic-callout">
        <div class="schematic-callout__label">TRONG EZCV</div>
        Ảnh đại diện là tùy chọn trên mọi mẫu CV và được cắt vuông ngay trong trình duyệt. Bạn có thể tắt hiển thị ảnh cho bản nộp vào công ty Âu/Mỹ mà không mất ảnh đã tải lên.
      </div>
    `,
  },
];
