# 03. Các Luồng chạy Cốt lõi

Tài liệu này minh họa **11 luồng hoạt động quan trọng nhất** của EzCV để bạn nắm nhanh đường đi của dữ liệu từ giao diện đến database hoặc AI Agent.

---

## 1. Xác thực phiên Guest & Nâng cấp lên tài khoản chính thức

Người dùng vào web không cần đăng nhập vẫn thao tác đầy đủ, nhờ cơ chế phiên Guest qua BFF:

```mermaid
sequenceDiagram
    participant U as Trình duyệt
    participant BFF as Next.js BFF (/api/auth/*)
    participant API as Go Identity Service
    participant DB as PostgreSQL

    Note over U,BFF: Lần đầu mở Workspace / CV Builder chưa có cookie
    U->>BFF: POST /api/auth/guest
    BFF->>API: POST /api/v1/auth/guest (IP rate limit 5/h)
    API->>DB: Tạo user (is_anonymous = true)
    API-->>BFF: accessToken + refreshToken + user
    BFF-->>U: Set HttpOnly cookies

    Note over U,BFF: Khi Guest quyết định lưu tài khoản
    U->>BFF: Server Action login/register (gửi kèm cookie Guest)
    BFF->>API: Server gọi POST /api/v1/auth/login hoặc /auth/register (mergeGuest=true)
    API->>DB: Unit of Work: chuyển documents & job_applications từ Guest → User, thu hồi token Guest
    API-->>BFF: Token của tài khoản chính thức
    BFF-->>U: Ghi đè HttpOnly cookies mới
```

- **Điểm cần biết**:
  - Nếu người dùng đăng nhập qua `/login` khi đang có bản nháp Guest, màn hình sẽ hỏi có giữ và gộp dữ liệu Guest hiện tại vào tài khoản hay không (dựa vào `GET /api/v1/auth/guest/summary`).
  - Access Token JWT có thời hạn ngắn **30 phút** (`iss: ezcv-api`, `aud: ezcv-web`, có `jti`), trong khi cookie `access_token` và `ezcv_user` giữ thời hạn theo phiên `refresh_token` khi bật Remember Me để `apiClient` tự động silent-refresh qua `POST /api/auth/refresh`.
  - Đăng xuất gọi `DELETE /api/auth/refresh`, vì cookie `refresh_token` chỉ được gửi tới đường dẫn đó; nhờ vậy phiên vẫn bị thu hồi khi access token đã hết hạn.
  - Mọi route bảo vệ và `/auth/{me,guest/summary}` đều dùng `RequireAuthWithUserCheck`: nếu DB không còn `user_id` (stale session sau reset DB), API trả `401 SESSION_INVALID`, frontend tự động xóa phiên cũ và khởi tạo phiên mới thay vì lưu dữ liệu vào UUID ma cục bộ.
  - Các route BFF còn lại (`/api/auth/{guest,logout,refresh}`) và mọi request ghi dùng cookie tới `/api/v1/*` đều bị kiểm tra Origin (phải cùng host với request hoặc nằm trong `ALLOWED_ORIGINS`, middleware `OriginGuard` ở Go; request mang Bearer token được bỏ qua). Đăng nhập/đăng ký là Server Action gọi thẳng Go, có chống brute-force theo IP & email và kiểm tra bcrypt thời gian hằng số cho email không tồn tại.

---

## 2. Chỉnh sửa CV & Đồng bộ Preview PDF 2 chiều

Đây là trái tim của màn hình `/cv-builder` (`cv-workbench`):

```mermaid
flowchart LR
    Editor["Form Editor / Design Panel / Builder Toolbar"] -->|"Cập nhật state + Undo/Redo"| Hook["useCvBuilder"]
    Hook -->|"Debounce auto-save"| Store["workspace-store (localStorage + /api/v1/documents)"]
    Hook -->|"Build cây @formepdf + PageMap"| Engine["resume-pdf-document.tsx + forme-client.ts (WASM)"]
    Engine -->|"PDF Blob + tọa độ từng khối/trường"| Canvas["PdfLiveCanvas (pdfjs-dist + PdfPageOverlay)"]
    Canvas -->|"Click vào chữ hoặc vùng block trên PDF"| Inline["Sửa inline / Composite Popover"]
    Inline -->|"applyInlinePatch (coalesced Undo)"| Hook
```

- **Đồng bộ URL**: Chuyển công cụ (Mẫu CV, Thiết kế, Trợ lý AI, Kiểm tra) và mở từng mục trong Editor đều đồng bộ qua URL query (`?tab=...&section=...&entry=...`) bằng cơ chế Hub & Spoke để bấm Back trên trình duyệt hoạt động tự nhiên.
- **Sửa trên PDF**: `page-map.ts` gắn tag ngữ nghĩa cho từng section/item/field trước khi serialize sang WASM. Sau khi render xong, Engine trả lại tọa độ chính xác tính bằng point để `PdfPageOverlay` đặt nút thao tác và ô sửa trực tiếp khớp từng milimet trên ảnh trang A4.
- **Chống lẻ dòng contact & nhúng schema PDF**: `contact-layout.ts` ước lượng bề rộng khả dụng theo từng mẫu header và gói từng dòng contact trước khi nối `•` / `|` để tránh dấu chấm bị rơi lẻ ở cuối dòng; khi xuất PDF, `@formepdf/core` (`embedData`) nhúng JSON (`forme-data.json`) vào PDF để có thể import lại; JSON này do `shown-cv.ts` ghi từng trường và chỉ gồm những gì có trên trang (không có mục ẩn, ảnh đã tắt, `id` hay tên CV trong EzCV), và không bao giờ lưu mật khẩu chia sẻ dạng plaintext ở client storage.

---

## 3. Đa ngôn ngữ 2 lớp & Tải font CJK theo nhu cầu

Để trang web nhẹ với người dùng tiếng Việt/Anh nhưng vẫn xuất PDF tiếng Trung/Nhật/Hàn chuẩn font:

```mermaid
flowchart TD
    UI["1. UI Locale (Header / Sidebar / Toolbar Dropdown)"] -->|"Cookie NEXT_LOCALE + router.refresh()"| Web["Cập nhật giao diện Web (vi, en, zh-CN, zh-TW, ja, ko)"]
    Doc["2. CV Document Language (designConfig.documentLanguage)"] -->|"auto (theo UI) hoặc chọn cố định"| Labels["Đổi tiêu đề mục PDF, 'Hiện tại', trình độ ngoại ngữ, mẫu CV khởi tạo"]
    Labels --> Check{"Tài liệu là CJK hoặc nội dung có ký tự Han/Kana/Hangul?"}
    Check -->|"Không"| Latin["Chỉ dùng font Liberation Serif/Sans & JetBrains Mono local (/fonts/*.ttf)"]
    Check -->|"Có"| CJK["Gọi lazy /api/fonts/cjk-{sc,tc,jp,kr} và bản -bold, ?v=3"]
    CJK --> Cache["Cache RAM trên Next.js Server + CacheStorage trình duyệt (ezcv-cjk-fonts-v3)"]
    Cache --> Subset["Forme WASM subset font thành PDF (~25–35 KB) giữ nguyên dấu tiếng Việt + glyph CJK"]
```

- **Lưu ý thực tế**: Nếu người dùng **tự gõ tên mục tùy chỉnh** (ví dụ `"Thành tựu M&A"`), hệ thống giữ nguyên tiêu đề đó khi đổi ngôn ngữ; còn các tiêu đề mặc định hệ thống (như `"Education"`, `"Học vấn"`) sẽ tự dịch sang ngôn ngữ tài liệu mới (`resolveSectionHeading`).

---

## 4. Chấm điểm ATS & Trợ lý AI

1. **Chấm điểm ATS tức thời ở Client (`ats-evaluator.ts`)**:
   - Tính điểm tổng và 3 chỉ số thành phần (`parseability`, `xyzFormula`, `keywordMatch`) ngay khi người dùng gõ.
   - Bộ kiểm tra XYZ nhận diện động từ hành động mạnh và con số/đơn vị đo lường ở cả **tiếng Anh, tiếng Việt, tiếng Trung (giản/phồn), tiếng Nhật và tiếng Hàn**.
   - So khớp với Job Description (kể cả JD tiếng Nhật/Trung/Hàn) để liệt kê từ khóa đã có / còn thiếu và gợi ý thêm nhanh vào CV.
2. **Trợ lý AI & viết lại câu**:
   - Người dùng chọn AI ở khung **Trợ lý AI** hoặc trang thư xin việc (khung **Kiểm tra** dùng AI đang chọn, và có nút mở **Trợ lý AI** để đổi): **AI của EzCV** (mặc định của người đã đăng ký, mỗi yêu cầu một lượt, xem mục 10), **Gợi ý theo mẫu (không phải AI)** (mặc định của khách), hoặc **OpenAI**, **Gemini**, **Ollama** bằng khóa hay máy chủ của họ.
   - Khóa của chủ dự án **chỉ** dùng cho AI của EzCV. Chọn OpenAI hay Gemini mà không có khóa thì server trả `API_KEY_REQUIRED`, không lặng lẽ dùng khóa của chủ dự án.
   - AI của EzCV lỗi thì báo lỗi và trả lại lượt, không bao giờ thay bằng câu mẫu. Nhận xét CV chỉ chạy khi người dùng bấm nút.
   - Yêu cầu đi qua `/api/v1/ai/{chat,assist,review}` (cùng origin, tới thẳng Go), cần phiên đăng nhập, kể cả phiên Guest.

---

## 5. Kết nối AI Agent qua MCP & Đồng bộ Realtime

Luồng này cho phép trợ lý AI bên ngoài chỉnh sửa CV an toàn song song với người dùng đang mở trình duyệt:

```mermaid
sequenceDiagram
    participant U as Trình duyệt (CV Builder)
    participant API as Go Backend (/api/v1)
    participant MCP as Go MCP Server (/mcp)
    participant AI as AI Agent (Claude Code / Cursor / Codex...)

    U->>API: Tạo Pairing Token (hoặc PAT tại /settings/integrations)
    API-->>U: Snippet cấu hình MCP chứa token (hiện 1 lần)
    U->>AI: Dán cấu hình MCP vào AI Client
    AI->>MCP: initialize + get_document (đọc nội dung + updatedAt mới nhất)
    AI->>MCP: patch_document_content (gửi kèm expectedUpdatedAt)
    MCP->>API: Kiểm tra quyền + expectedUpdatedAt
    Note over API: Tự tạo Snapshot trước khi ghi + Lưu audit log + Kiểm tra xung đột
    API-->>MCP: Thành công (hoặc CONFLICT_STALE_DOCUMENT nếu web vừa sửa)
    U->>API: Polling GET /api/v1/agent/activity?since= phát hiện cập nhật từ Agent
    U-->>U: Hiện thông báo áp dụng bản mới hoặc giữ bản nháp đang gõ
```

- **Cơ chế an toàn**: Pairing Token mặc định giới hạn quyền vào **1 CV duy nhất** (đã xác minh quyền sở hữu `documentId`, hết hạn sau 2 giờ idle, tối đa 24 giờ), mọi ghi đè đều có Snapshot để khôi phục 1 chạm trên `/settings/integrations`.

---

## 6. Nhập CV có sẵn & Khôi phục nguyên bản (CV Import)

Người dùng có thể bấm **Nhập CV** ngay trên `/dashboard` để đưa CV từ tệp bên ngoài hoặc PDF xuất bởi chính EzCV vào chỉnh sửa tiếp và lưu lên PostgreSQL:

```mermaid
flowchart TD
    Upload["Dashboard: Modal Nhập CV (PDF / DOCX / JSON / TXT / MD)"] --> Extract["extract-file.ts: Kiểm tra kích thước & loại tệp"]
    Extract -->|"PDF từ EzCV"| Embedded["extract-embedded.ts: Giải mã FlateDecode forme-data.json"]
    Extract -->|"PDF ngoài"| PdfGeo["pdf-layout.ts: Trích text kèm tọa độ (X, Y) + tách cột/dòng"]
    Extract -->|"DOCX"| Docx["extract-docx.ts: Giải nén word/document.xml"]
    Extract -->|"JSON / TXT / MD"| Raw["parse-json.ts / Đọc text"]
    PdfGeo --> Parser["parse-text.ts: Nhận diện mục, ngày tháng, bullets đa ngôn ngữ"]
    Docx --> Parser
    Raw --> Parser
    Embedded -->|"Đủ nội dung trên PDF"| Review["normalize-cv.ts + review-import.ts: Chuẩn hóa & rà soát cảnh báo"]
    Parser --> Review
    Review -->|"Người dùng xác nhận Lưu"| Save["POST /api/v1/documents → PostgreSQL"]
    Save --> Builder["Chuyển thẳng sang /cv-builder?id=… để sửa tiếp & auto-save"]
```

- **Điểm cần biết**:
  - `createWorkspaceDocument` luôn yêu cầu lưu thật lên backend khi tạo từ luồng Import (nếu phiên Guest bị hết hạn/invalid sẽ tự recover session và retry, không giữ ID cục bộ giả gây lỗi `404` khi `PATCH` auto-save trong builder).

---

## 7. Đăng ký, xác nhận email và bật link công khai

```mermaid
sequenceDiagram
    participant U as Trình duyệt
    participant N as Next.js (Server Action)
    participant API as Go Backend
    participant DB as PostgreSQL
    participant M as Nhà cung cấp email

    U->>N: Đăng ký
    N->>API: POST /api/v1/auth/register (kèm locale)
    API->>DB: Tạo tài khoản
    API->>DB: Lưu mã (chỉ lưu dạng băm HMAC)
    API->>M: Gửi email chứa mã 6 số
    API-->>N: Phiên đăng nhập + verificationSent
    N-->>U: Chuyển tới /verify-email
    U->>N: Nhập mã
    N->>API: POST /api/v1/auth/email/verification/confirm
    API->>DB: Ghi users.email_verified_at
    API-->>U: Đã xác nhận, đi tiếp tới trang định đến
```

- Gửi email lỗi thì đăng ký **vẫn thành công**; màn hình báo chưa gửi được và cho bấm gửi lại.
- Hết số email chứa mã của ngày (`EMAIL_DAILY_CODE_LIMIT`, mặc định 80 cho cả hệ thống) thì cũng vậy: đăng ký vẫn thành công, bấm gửi lại sẽ thấy hệ thống tạm hết lượt gửi và khoảng mấy giờ nữa thử lại. Quên mật khẩu không bị ảnh hưởng.
- Máy chủ không trả lời trong 20 giây thì form đăng nhập và đăng ký dừng chờ. Riêng đăng ký, thông báo nói tài khoản có thể đã được tạo và nên thử đăng nhập trước.
- Email được gửi ngay trong request (không có tiến trình chạy nền), mỗi lần gửi có giới hạn thời gian.
- Tải lại trang không gửi thêm email. Bấm đúp hay mở hai tab chỉ tạo một email và một lần xác nhận.
- Bấm **Để sau** rồi bật link công khai: hộp thoại chia sẻ khóa công tắc và dẫn tới màn xác nhận. Server cũng từ chối (`403 EMAIL_NOT_VERIFIED`), nên gọi thẳng API không lách được.

---

## 8. Quên mật khẩu

1. Ở `/login` bấm **Quên mật khẩu?**, nhập email. `POST /api/v1/auth/password/forgot` luôn trả `202` và **không sớm hơn 6,5 giây** (Gmail cần tới 3–4 giây để nhận một thư), dù email có tài khoản hay không.
2. Nhập mã 6 số cùng mật khẩu mới. `POST /api/v1/auth/password/reset` trả lời không sớm hơn 1 giây; mọi lỗi về mã đều là một thông báo (`RESET_CODE_INVALID`).
   - Hoặc bấm **Đặt mật khẩu mới** trong email: nút mở `/forgot-password#token=…`, trang chỉ hỏi mật khẩu mới rồi gửi `token` thay cho `email` và `code`. Token gồm id người dùng và một HMAC gắn với đúng email đó, không lưu trong database. Nó không đoán được nên **không tính vào 5 lần thử**: người lạ nhập sai làm hỏng mã 6 số nhưng không làm hỏng nút. Nút và mã cùng hết hạn sau 30 phút, và dùng một cái là cái kia hết hiệu lực. Mở link chưa thay đổi gì, nên bộ quét thư mở trước cũng không sao. Mọi lỗi là `RESET_LINK_INVALID`.
3. Thành công thì trong **một transaction**: đổi mật khẩu, đánh dấu email đã xác nhận, xóa refresh token, ghi `users.sessions_valid_after` (access token cũ bị từ chối), thu hồi token AI Agent, hủy lần đổi email đang chờ mã. Sau đó gửi email báo "mật khẩu đã đổi" và đưa về trang đăng nhập.

Trang định đến (`redirectTo`, ví dụ gói lượt đang mua) đi theo qua đăng ký, đăng nhập và quên mật khẩu. Mỗi trang kiểm tra lại và chỉ nhận đường dẫn trong chính site này. Người đã đăng nhập mở `/login` hay `/register` được đưa thẳng tới đó.

Access token sống 30 phút nhưng phiên bị cắt không phải chờ lâu vậy: kiểm tra phiên được cache tối đa **30 giây** mỗi instance. Các thao tác đổi tài khoản và tạo token AI Agent luôn hỏi thẳng database.

---

## 9. Trang Tài khoản: đổi email, đổi tên người dùng, xóa

```mermaid
flowchart TD
    Page["/settings/account"] --> Email["Đổi email: mật khẩu + địa chỉ mới"]
    Email --> Code["Mã gửi tới địa chỉ MỚI"]
    Code --> Done["Xác nhận xong mới chuyển; báo cho địa chỉ cũ nếu nó đã xác nhận"]
    Page --> Name["Đổi tên người dùng"]
    Name --> Former["Tên cũ vào former_usernames"]
    Former --> Redirect["/r/tên-cũ/slug: API trả 404 USERNAME_CHANGED, trình duyệt chuyển sang tên mới rồi mới hỏi mật khẩu CV"]
    Page --> Delete["Xóa tài khoản: mật khẩu + nút xóa"]
    Delete --> Cascade["Xóa dòng users, mọi dữ liệu liên quan xóa theo; gửi email báo"]
```

- Đổi mật khẩu cũng hủy lần đổi email đang chờ mã, để người vừa bị đăng xuất không chuyển được tài khoản sang địa chỉ của họ.
- Bạn lấy lại được tên người dùng cũ của chính mình, kể cả khi tên đó không còn đúng quy tắc hôm nay (ví dụ dài hơn 40 ký tự).
- Xóa tài khoản mà không nhận được trả lời: trình duyệt hỏi lại phiên. Chỉ khi máy chủ xác nhận tài khoản hoặc phiên không còn thì dữ liệu trong trình duyệt mới bị xóa.
- Access token hết hạn khi trang đang mở: trình duyệt tự làm mới phiên rồi làm lại thao tác, không đăng xuất.
- Trang `/settings/account` không bị `proxy.ts` chặn: trang tự kiểm tra cookie, để người quay lại sau 30 phút (ví dụ đi đọc mã trong hộp thư) không bị đẩy ra màn đăng nhập. Người chưa đăng nhập được chuyển tới `/login`, khách tới `/register`.
- Trang `/r/<tên cũ>/...` vẫn trả HTTP 200 rồi mới chuyển bằng JavaScript, nên công cụ tìm kiếm không chạy JavaScript có thể giữ địa chỉ cũ một thời gian.

---

## 10. Dùng một lượt AI của EzCV

```mermaid
sequenceDiagram
    participant U as Trình duyệt
    participant AI as Go: module ai
    participant B as Go: module billing
    participant DB as PostgreSQL
    participant G as Gemini

    U->>AI: POST /ai/chat (provider = ezcv)
    AI->>B: Giữ một lượt
    B->>DB: Một transaction: kiểm tra quyền, số dư, ngân sách; trừ 1 lượt, giữ chỗ 0,02 USD
    B-->>AI: Được, hoặc mã lỗi (hết lượt, tạm nghỉ...)
    AI->>G: Gọi AI (ngoài transaction)
    G-->>AI: Câu trả lời
    AI-->>U: Chữ đầu tiên hoặc đề xuất đầu tiên
    AI->>B: Chốt: đã dùng, hoặc trả lại
    B->>DB: Ghi chi phí thật; trả lại thì cộng lại 1 lượt
    AI-->>U: Báo lượt đã tính hay đã trả lại
```

- Lượt bị trừ **trước** khi gọi AI, nên bấm nhiều nơi cùng lúc với một lượt còn lại chỉ dùng được đúng một lần.
- Server chết giữa chừng thì lượt đang giữ quá 15 phút được trả lại khi người đó mở số dư, hoặc khi job maintenance chạy. Vì không biết AI đã tốn bao nhiêu, ngân sách vẫn tính đủ phần giữ chỗ.
- Chỉ ghi token, chi phí và loại yêu cầu. Nội dung CV, câu hỏi và câu trả lời không được lưu ở đây và không vào log.
- Nhiều tab: số lượt ở các tab khác tự cập nhật sau mỗi yêu cầu.
- Rời trang khi AI đang trả lời: câu hỏi và phần đã nhận được giữ trong trình duyệt, mở lại sẽ thấy câu trả lời bị ngắt và biết rằng chưa rõ lượt đó có được tính hay không. Bản nháp thư xong khi thư đã đóng thì chờ ở thư đó, người dùng bấm mới được chèn; tải lại trang thì mất.
- Lượt miễn phí chỉ cấp cho 3 người mỗi ngày trên một mạng. Người thứ tư được báo quay lại vào ngày mai, không bị báo là đã hết lượt.

---

## 11. Mua lượt bằng chuyển khoản

```mermaid
sequenceDiagram
    participant U as Người mua
    participant W as Trang đơn
    participant API as Go: module billing
    participant S as SePay
    participant O as Chủ dự án

    U->>W: Bấm Mua ở /pricing hoặc /settings/credits
    W->>API: POST /billing/orders
    API-->>W: Mã đơn EZCV + 8 ký tự, thông tin chuyển khoản, QR
    U->>S: Chuyển khoản trong app ngân hàng (SePay thấy tiền vào tài khoản)
    S->>API: POST /billing/webhooks/sepay (có chữ ký HMAC)
    API->>API: Kiểm chữ ký, lưu giao dịch, tìm mã đơn, cộng lượt trong một transaction
    API-->>S: 200
    W->>API: Trang hỏi lại đơn đều đặn
    API-->>W: Đã nhận 30 lượt
    API-->>O: Email, nếu khoản tiền cần người xem
```

- Bấm Mua lại cùng gói khi đơn cũ chưa trả và chưa quá 30 phút thì mở lại đúng đơn đó.
- Trang chờ 30 phút. Tiền đến muộn hơn vẫn cộng; quá **30 ngày** thì cần chủ dự án xem.
- Cùng một giao dịch dù được báo bao nhiêu lần cũng chỉ tính một lần.
- SePay không gọi được server thì tự thử lại trong khoảng 33 phút. Nếu có `SEPAY_API_TOKEN`, job maintenance còn đọc danh sách giao dịch 3 ngày gần nhất để bắt những khoản bị sót.
- Những khoản không tự cộng được: chuyển thiếu, không có mã đơn, đơn quá 30 ngày, tài khoản đã xóa, vào tài khoản ngân hàng khác, có thể là khoản đã ghi, hoặc không đọc được. Chuyển thừa thì gói vẫn được cộng, phần thừa cần người xem. Cách xử lý: `docs/05`, mục 6.13.
- Xóa tài khoản thì số dư và lịch sử lượt mất theo; đơn, giao dịch và số liệu chi phí AI ở lại cho sổ sách, không còn gắn với người đó.
