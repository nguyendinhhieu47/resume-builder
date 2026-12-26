# 04. Mô hình Dữ liệu & Bản đồ API

Tài liệu này tóm tắt **18 bảng dữ liệu** trong PostgreSQL (7 bảng nghiệp vụ trong sơ đồ dưới đây, 7 bảng về lượt AI ở mục 1.B, và 4 bảng hệ thống `rate_limit_counters`, `idempotency_keys`, `email_challenges`, `former_usernames`) và **bản đồ các nhóm API / MCP tools** hiện có của hệ thống.

---

## 1. Mô hình dữ liệu tổng quan (PostgreSQL)

Schema được quản lý bằng goose migrations trong `backend/migrations/` (`0001_init.sql` đến `0012_cleanup_indexes.sql`), áp bằng `ezcv migrate up` (backend chỉ tự áp khi `AUTO_MIGRATE=true`, xem `docs/05-dev-and-deploy.md`):

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "co"
    users ||--o{ documents : "so huu"
    users ||--o{ job_applications : "theo doi"
    users ||--o{ agent_tokens : "cap phat"
    users ||--o{ agent_audit_logs : "nhat ky"

    documents ||--o{ document_versions : "luu snapshot"
    documents ||--o{ agent_tokens : "gioi han pham vi"
    documents ||--o{ job_applications : "duoc gan vao"

    users {
        uuid id PK
        string email
        string username
        boolean is_anonymous "true neu la Guest"
        timestamp email_verified_at "null = chua xac nhan"
        timestamp sessions_valid_after "token cap truoc moc nay bi tu choi"
        timestamp last_seen_at
    }

    documents {
        uuid id PK
        uuid user_id FK
        string doc_type "resume | cover_letter"
        string slug
        string template_id
        jsonb design_config "paper, font, CJK docLang, avatar..."
        jsonb content "personalInfo, experience, skills..."
        boolean is_public
        timestamp deleted_at "Trash mem 30 ngay"
    }

    document_versions {
        uuid id PK
        uuid document_id FK
        string label
        jsonb design_config
        jsonb content
    }

    job_applications {
        uuid id PK
        uuid user_id FK
        uuid resume_id FK
        uuid cover_letter_id FK
        string company
        string position
        string status "saved | applied | interviewing | offer | rejected"
    }

    agent_tokens {
        uuid id PK
        uuid user_id FK
        string kind "pat | pair"
        string[] scopes
        uuid document_id FK
        timestamp expires_at
    }

    agent_audit_logs {
        uuid id PK
        uuid user_id FK
        uuid token_id FK
        string tool_name
        uuid target_id "Document ID"
        uuid version_id "Pre-edit Snapshot ID"
    }
```

### Giải thích nhanh các bảng

- **`users` & `refresh_tokens`**: Lưu cả tài khoản đăng ký đầy đủ lẫn tài khoản Guest (`is_anonymous = true`, không cần email/mật khẩu). `last_seen_at` dùng để dọn tự động tài khoản Guest sau 90 ngày không hoạt động.
- **`documents` & `document_versions`**: Dùng chung cho cả CV (`resume`) và Thư xin việc (`cover_letter`). Nội dung chi tiết và thiết kế nằm trong hai cột `JSONB` (`content`, `design_config`). Xóa mềm đánh dấu `deleted_at`; lịch sử chỉnh sửa/snapshot nằm ở `document_versions`.
- **`job_applications`**: Lưu từng cơ hội việc làm, liên kết tùy chọn tới `resume_id` và `cover_letter_id` để ứng viên biết mình đã nộp bản CV nào cho công ty nào.
- **`agent_tokens` & `agent_audit_logs`**: Quản lý token cấp cho AI Agent (`pair` ngắn hạn gắn phiên, `pat` dài hạn) và lưu lịch sử gọi tool MCP kèm `version_id` snapshot trước khi chỉnh sửa.
- **`rate_limit_counters` & `idempotency_keys`** (bảng hệ thống, không có trong sơ đồ): bộ đếm rate limit theo cửa sổ thời gian và khoá `Idempotency-Key` của các request tạo mới. Cả hai được dọn bởi job maintenance; role `ezcv_user_scope` không có quyền trên chúng.
- **`email_challenges`** (hệ thống, migration `0009`): mã 6 số đang chờ, tối đa một dòng cho mỗi người và mỗi mục đích (`verify_email`, `change_email`, `reset_password`): địa chỉ nhận, mã đã băm HMAC-SHA256 (khóa suy ra từ `JWT_SECRET`), số lần thử, giờ gửi, giờ hết hạn, giờ đã dùng. Job maintenance xóa dòng hết hạn.
- **`former_usernames`** (hệ thống, migration `0009`): tên người dùng đã bỏ và chủ của nó, để link cũ chuyển đúng chỗ và người khác không lấy được tên.
- `email_challenges` và `former_usernames` bật RLS, không có policy và không cấp quyền cho `ezcv_user_scope`. Xóa tài khoản thì dòng của cả hai bảng xóa theo.

### 1.B. Lượt AI và thanh toán (migration `0010`)

| Bảng | Giữ gì | Khi xóa tài khoản |
| :--- | :--- | :--- |
| `credit_accounts` | Số dư miễn phí và đã mua của mỗi người, không bao giờ âm; đã xét tặng lượt lúc nào | Xóa |
| `credit_entries` | Lịch sử, chỉ thêm: `kind` (`free`, `paid`), `delta`, `reason` (`trial`, `purchase`, `hold`, `return`, `grant`, `refund`), ghi chú. Tổng `delta` luôn bằng số dư | Xóa |
| `ai_requests` | Mỗi yêu cầu AI của EzCV: loại, trạng thái (`held`, `spent`, `returned`), model, số token, chi phí tính bằng phần triệu USD. **Không có nội dung CV, câu hỏi hay câu trả lời** | Ở lại, bỏ người dùng |
| `ai_budget_months` | Chi phí đã dùng của từng tháng (giờ Việt Nam), và đã báo chủ dự án tới mức nào (50, 80, 100%) của ngân sách nào; đổi ngân sách thì báo lại từ đầu | |
| `credit_orders` | Đơn mua: mã, gói, giá, số lượt, lúc trả tiền | Ở lại, bỏ người dùng |
| `bank_transactions` | Mỗi khoản tiền vào: mã giao dịch của SePay, số tiền, nội dung, trạng thái, lý do cần xem, số lượt đã cộng, ghi chú của chủ dự án | Ở lại |
| `trial_addresses` | Hộp thư đã được tặng lượt, chỉ lưu dạng băm có khóa | Ở lại |

Trạng thái của `bank_transactions`: `credited` (tự cộng), `attention` (chờ chủ dự án), `settled` (đã xử lý bằng `grant`, hoặc khoản chuyển thừa đã đóng bằng `dismiss`), `refunded`, `dismissed`. Cả bảy bảng bật RLS, không có policy và không cấp quyền cho `ezcv_user_scope`.

---

## 2. Bản đồ API Backend (`backend/cmd/ezcv/api.go`)

### A. REST API (`/api/v1/*`)

| Nhóm | Endpoint tiêu biểu | Chức năng chính | Xác thực |
| :--- | :--- | :--- | :--- |
| **Hệ thống & Công khai** | `GET /health` | Readiness: ping DB, trả `{"status":"ok"}` (hoặc 503 `{"status":"unavailable"}`); cũng có `/healthz`, `/readyz` | Công khai |
| | `GET /public/{username}/{slug}` | Đọc CV chia sẻ công khai; chỉ trả về những gì trang hiển thị, không có mục đã ẩn hay thông tin tài khoản (mật khẩu chỉ gửi qua header `X-Share-Password`; limit `60/phút/IP` đọc & `10/15 phút/(IP+username+slug)` thử mật khẩu) | Công khai (Rate limit) |
| **Xác thực (`identity`)** | `POST /auth/guest` | Khởi tạo phiên Guest ẩn danh | Công khai (`5 req/giờ/IP`) |
| | `POST /auth/register`, `POST /auth/login` | Đăng ký (`5/15m/IP`, pass <= 72B) / Đăng nhập (`10/15m/IP`, `8/15m/email`, timing-safe, hỗ trợ gộp Guest) | Công khai / Guest |
| | `POST /auth/refresh` | Cấp lại access token ngắn hạn (`30 phút`) & xoay vòng refresh token (`30 req/15m/IP`) | Refresh token |
| | `POST /auth/logout` | Đăng xuất: thu hồi mọi refresh token của người đó. Chỉ cần `refreshToken` trong body, nên vẫn chạy khi access token đã hết hạn | Refresh token, hoặc JWT + DB User Check |
| | `GET /auth/me`, `GET /auth/guest/summary` | Lấy thông tin user & đếm tài liệu Guest | JWT + DB User Check |
| **Tài khoản (`identity`)** | xem mục 2.B | Xác nhận email, quên mật khẩu, đổi hồ sơ, email, mật khẩu, xóa tài khoản | tùy endpoint |
| **Tài liệu (`document`)** | `GET /cv/active` | Lấy CV đang hoạt động gần nhất | JWT + DB User Check |
| | `GET`, `POST /documents` | Liệt kê (còn hiệu lực hoặc Trash), tạo mới (kiểm tra sở hữu `linkedResumeId`) | JWT + DB User Check |
| | `GET`, `PATCH`, `DELETE /documents/{id}` | Đọc, cập nhật (kiểm tra `expectedUpdatedAt`, `sharePassword` <= 72B), xóa mềm vào Trash | JWT + DB User Check |
| | `POST /documents/{id}/restore`, `/duplicate` | Khôi phục từ Trash hoặc nhân bản tài liệu | JWT + DB User Check |
| | `GET`, `POST /documents/{id}/versions`, `GET .../{versionId}`, `POST .../{versionId}/restore` | Xem danh sách (không kèm nội dung), tạo mới, đọc một bản và khôi phục snapshot lịch sử | JWT + DB User Check |
| **Job Tracker (`tracker`)** | `GET`, `POST /applications`, `PATCH`, `DELETE /applications/{id}` | CRUD hồ sơ ứng tuyển theo 5 giai đoạn Kanban (kiểm tra sở hữu `resumeId` / `coverLetterId`) | JWT + DB User Check |
| **AI (`ai`)** | `POST /ai/assist`, `/ai/chat`, `/ai/review` | Viết lại câu và thư xin việc (`30/phút/người`); trò chuyện (`15/phút/người`) và nhận xét CV (`15/phút/người`, đếm chung với trò chuyện), xem mục 2.C | JWT + DB User Check |
| **Lượt AI (`billing`)** | xem mục 2.C | Số dư, lịch sử, đơn mua, webhook của SePay | tùy endpoint |
| **AI Agent & Realtime** | `POST`, `GET`, `DELETE /agent/pairings` | Tạo/xem/ngắt kết nối Pairing Token (kiểm tra sở hữu `documentId`) trong CV Builder | JWT + DB User Check |
| | `POST`, `GET`, `DELETE /me/tokens` | Tạo/xem/thu hồi Personal Access Token (PAT) | JWT + DB User Check |
| | `GET /agent/activity?since=` | Client polling (thay luồng SSE `/events` cũ) để biết Agent vừa sửa CV; trả `nextSince` làm cursor | JWT + DB User Check |

### B. Tài khoản (`/api/v1/auth/*`)

Lỗi có dạng `{code, message, traceId}`; một số mã kèm `attemptsLeft` hoặc `retryAfterSeconds`. "Đăng nhập" nghĩa là tài khoản đã đăng ký (khách nhận `403 REGISTRATION_REQUIRED`).

| Endpoint | Gửi lên | Trả về | Xác thực |
| :--- | :--- | :--- | :--- |
| `POST /register` | `name, email, password, locale` | `201`, phiên đăng nhập + `verificationSent` | Công khai / Guest |
| `POST /email/verification/send` | `locale` | `204` | Đăng nhập |
| `POST /email/verification/confirm` | `code` | `200`, user | Đăng nhập |
| `POST /password/forgot` | `email, locale` | `202 {}` (sau ít nhất 6,5 giây) | Công khai |
| `POST /password/reset` | `email, code` hoặc `token`, cùng `newPassword, locale` | `204` (sau ít nhất 1 giây) | Công khai |
| `PATCH /profile` | `name?, username?` | `200`, như `/me` | Đăng nhập, kiểm tra phiên không cache |
| `POST /email/change` | `newEmail, currentPassword, locale` | `200`, như `/me` | như trên |
| `POST /email/change/resend` | `locale` | `204` | như trên |
| `POST /email/change/confirm` | `code, locale` | `200`, như `/me` | như trên |
| `DELETE /email/change` | | `204` | như trên |
| `POST /password/change` | `currentPassword, newPassword, locale` | `200`, phiên mới | như trên |
| `POST /sessions/revoke-others` | | `200`, phiên mới | như trên |
| `POST /account/delete` | `currentPassword, locale` | `204` | như trên |

- `POST /password/change` và `POST /sessions/revoke-others` chỉ nhận header `Authorization: Bearer`; chỉ có cookie thì trả `401 UNAUTHORIZED` và không đổi gì. Hai endpoint này trả token trong body, nên script chạy trong trang (chỉ có cookie HttpOnly) không được lấy token bằng cách gọi chúng. Cũng vì vậy `POST /register` và `POST /login` chỉ nhận ra khách qua header này. Server Action đọc cookie rồi gửi header, nên giao diện không bị ảnh hưởng.
- `name` dài 2 đến 100 ký tự (đếm theo ký tự, không theo byte), giống nhau ở `POST /register` và `PATCH /profile`.
- Mọi đối tượng user có thêm `emailVerified` và `emailServiceEnabled`. `GET /me` có thêm `pendingEmail`, `resendAvailableAt` (của mã xác nhận email) và `pendingEmailResendAvailableAt` (của mã đổi email).
- Ở hai nhóm khác: `PATCH /documents/{id}` bật `isPublic` khi email chưa xác nhận trả `403 EMAIL_NOT_VERIFIED` (cả request không lưu gì); `GET /public/{tên cũ}/{slug}` trả `404 USERNAME_CHANGED` kèm `username` hiện tại, chỉ khi CV đó đang công khai.

**Mã lỗi:**

| Mã | HTTP | Khi nào |
| :--- | :--- | :--- |
| `CODE_INVALID` | 400 | Sai mã (kèm `attemptsLeft`) |
| `CODE_EXPIRED` | 400 | Mã hết hạn, đã dùng, hoặc không có |
| `CODE_ATTEMPTS_EXCEEDED` | 400 | Đã sai đủ 5 lần |
| `RESET_CODE_INVALID` | 422 | Mọi lỗi về mã ở bước đặt lại mật khẩu |
| `RESET_LINK_INVALID` | 422 | Nút trong email đặt lại mật khẩu không còn dùng được |
| `CODE_COOLDOWN` | 429 | Xin email quá sớm (kèm `retryAfterSeconds`) |
| `EMAIL_LIMIT` | 429 | Hết hạn mức gửi email của tài khoản hoặc IP |
| `EMAIL_DAILY_LIMIT` | 503 | Cả hệ thống đã hết số email chứa mã của hôm nay (kèm `retryAfterSeconds`: đến 0 giờ UTC, tức 7 giờ sáng Việt Nam). Mã đã gửi trước đó vẫn dùng được |
| `RATE_LIMITED` | 429 | Thử mã hoặc nhập mật khẩu hiện tại quá nhiều |
| `EMAIL_NOT_CONFIGURED` | 503 | Máy chủ chưa bật email |
| `EMAIL_SEND_FAILED` | 503 | Nhà cung cấp email lỗi |
| `EMAIL_ALREADY_VERIFIED` | 409 | Email đã xác nhận (ứng dụng coi là thành công) |
| `EMAIL_TAKEN` | 409 | Địa chỉ đã có người dùng |
| `EMAIL_UNCHANGED` | 422 | Địa chỉ mới trùng địa chỉ cũ |
| `USERNAME_INVALID`, `USERNAME_RESERVED` | 422 | Tên sai định dạng, hoặc tên dành riêng / bắt đầu bằng `guest-`. Tên cũ của chính người đó thì được miễn quy tắc này |
| `USERNAME_TAKEN` | 409 | Tên đang hoặc đã từng thuộc người khác |
| `USERNAME_CHANGE_LIMIT` | 429 | Quá 3 lần đổi trong 30 ngày |
| `CURRENT_PASSWORD_WRONG` | 403 | Sai mật khẩu hiện tại |
| `PASSWORD_TOO_LONG` | 400 | Mật khẩu quá 72 byte (ngắn dưới 8 ký tự: `VALIDATION_ERROR`) |
| `SESSION_INVALID` | 401 | Phiên đã bị cắt hoặc tài khoản đã xóa |

**Giới hạn của backend** (đây là lớp bảo vệ chính):

| Việc | Hạn mức |
| :--- | :--- |
| Email xác nhận và đổi email | 5 mỗi giờ, 10 mỗi ngày cho mỗi tài khoản |
| Email đặt lại mật khẩu | 3 mỗi giờ, 5 mỗi ngày cho mỗi cặp địa chỉ email + IP, và 15 mỗi ngày cho mỗi địa chỉ email (vượt thì vẫn trả `202`, không gửi). Tính theo cặp để một người không dùng hết lượt của người khác |
| Đăng nhập | 10 lần / 15 phút / IP, và 60 lần / 15 phút cho mỗi địa chỉ email. Mức theo email cao hơn hẳn để một IP không khóa được tài khoản người khác |
| Mọi yêu cầu gửi email | 10 mỗi giờ cho mỗi IP; **mỗi lần bấm "quên mật khẩu" đều tính**. Email gửi lúc đăng ký không tính vào đây (đăng ký đã giới hạn 5 lần / 15 phút / IP) |
| Phần của một IP trong hạn mức email cả hệ thống | 1/4 `EMAIL_DAILY_CODE_LIMIT` mỗi ngày (mặc định 20, ít nhất 3), gồm cả email lúc đăng ký. Hết thì đăng ký vẫn thành công với `verificationSent: false` |
| MCP | 60 mỗi phút cho mỗi PAT, 30 cho mỗi pairing token, 20 cho mỗi IP khi không có token, và 120 cho mỗi người cộng mọi token |
| Email chứa mã của cả hệ thống | `EMAIL_DAILY_CODE_LIMIT` mỗi ngày (mặc định 80), đếm chung cho đăng ký, xác nhận và đổi email; gửi lỗi cũng tính. Hết thì đăng ký vẫn thành công với `verificationSent: false`. Mã đặt lại mật khẩu và email báo không tính và không bao giờ bị chặn ở đây |
| Thử mã | 30 lần / 15 phút / IP, và 5 lần sai cho mỗi mã |
| Kiểm tra mật khẩu hiện tại | 10 lần / 15 phút / tài khoản (chung cho đổi email, đổi mật khẩu, xóa) |

**Email được gửi:** mã xác nhận email, mã xác nhận địa chỉ mới, email đặt lại mật khẩu (nút và mã), và 3 email báo (đã đổi mật khẩu, đã đổi email, đã xóa tài khoản), theo ngôn ngữ giao diện lúc thao tác.

### C. Lượt AI, mua lượt và webhook (`/api/v1/billing/*`)

| Endpoint | Gửi lên | Trả về | Xác thực |
| :--- | :--- | :--- | :--- |
| `GET /billing/packs` | | `configured` (có AI của EzCV), `unlimited`, `selling`, `resumesAt`, `supportEmail`, `packs[]` (`id`, `priceVnd`, `credits`), `donation` (`bank`, `account`, `holder`, `qrUrl`; `null` khi chưa đặt `DONATE_*`) | Công khai |
| `GET /billing/credits` | | `configured`, `unlimited`, `available`, `reason` (mã lỗi, nếu chưa dùng được), `free`, `paid`, `next`, `trialExhausted` (lượt miễn phí nghỉ tới tháng sau), `trialPending` (hôm nay mạng này đã đủ 3 người nhận, hôm khác vào lại sẽ có), `trialUsedBefore` (hộp thư đã nhận ở tài khoản khác, sẽ không có nữa), `resumesAt`. Lần đọc đầu sau khi xác nhận email cũng là lúc tặng lượt | Đăng nhập |
| `GET /billing/history?cursor=` | | 30 dòng mỗi trang, mới nhất trước | Đăng nhập |
| `POST /billing/orders` | `pack` (`small`, `medium`, `large`) | `201` đơn mới, `200` đơn đang mở của cùng gói | Đăng nhập, đã xác nhận email |
| `GET /billing/orders/{id}` | | `state` (`waiting`, `expired`, `short`, `paid`), `receivedVnd`, `missingVnd`, `creditsGranted`, `refundedVnd`, `creditsRefunded`, `bank` | Chủ đơn (người khác nhận 404) |
| `POST /billing/webhooks/sepay` | JSON của SePay, tối đa 64 KB | `200 {"success":true}` | Chữ ký |

**Chữ ký của webhook:** header `X-SePay-Timestamp` và `X-SePay-Signature: sha256=<hex>`, là HMAC-SHA256 của chuỗi `<timestamp>.<body nguyên gốc>` với khóa `SEPAY_WEBHOOK_SECRET`. Nhận chữ ký cũ tới 24 giờ và sớm hơn giờ server tối đa 5 phút. Lưu không được thì trả 500 để SePay gửi lại. Chưa cấu hình thanh toán thì địa chỉ này là 404.

**Ba endpoint AI** nhận `provider`: `ezcv`, `builtin` (gợi ý theo mẫu), `openai`, `gemini` hoặc `ollama`. `/ai/chat` trả SSE với các event `status`, `tool_start`, `tool_done`, `proposal`, `delta`, `notice` (`INPUT_SHORTENED`, `ANSWER_CUT`), `credit` (`spent` hoặc `returned`), `error`, `done`.

**Mã lỗi của AI và mua lượt** (mã có dấu * kèm `resumesAt`, là lúc dùng lại được):

| Mã | HTTP | Khi nào |
| :--- | :--- | :--- |
| `REGISTRATION_REQUIRED`, `EMAIL_NOT_VERIFIED` | 403 | Khách; tài khoản chưa xác nhận email |
| `CREDITS_EXHAUSTED` | 402 | Hết lượt. Kèm `resumesAt` khi còn lượt miễn phí nhưng ngân sách cho lượt miễn phí của tháng đã hết |
| `AI_PAUSED_TODAY`* | 429 | Trong ngày có 10 yêu cầu đang chạy, hoặc đã được trả lại lượt mà vẫn tốn tiền AI (kể cả khi không rõ chi phí). Yêu cầu lỗi không tốn gì thì không tính |
| `AI_BUDGET_REACHED`* | 503 | Hết ngân sách tổng của tháng |
| `AI_NOT_CONFIGURED` | 503 | Server không có khóa Gemini hay OpenAI |
| `AI_BUSY` | 503 | Đang có quá nhiều việc cùng lúc, thử lại sau |
| `AI_FAILED` | 502 | AI lỗi hoặc không trả lời được; lượt được trả lại |
| `AI_INPUT_TOO_LARGE` | 422 | Nội dung quá dài dù đã rút gọn; chưa trừ lượt |
| `API_KEY_REQUIRED` | 422 | Chọn OpenAI hay Gemini mà không gửi khóa |
| `SALES_CLOSED`* | 503 | Chưa mở bán hoặc chủ dự án đã ngừng bán (không có `resumesAt`), hoặc tạm dừng vì hết ngân sách |
| `PACK_UNKNOWN` | 422 | Không có gói đó |
| `TOO_MANY_ORDERS`* | 429 | Quá 20 đơn mới trong ngày |
| `ORDER_NOT_FOUND`, `INVALID_CURSOR` | 404, 400 | |
| `INVALID_SIGNATURE` | 401 | Webhook sai chữ ký hoặc quá cũ |
| `INVALID_BODY`, `PAYLOAD_TOO_LARGE` | 400 | Không đọc được nội dung webhook (đứt kết nối), hoặc quá 64 KB. Nội dung **có chữ ký đúng** mà không phải JSON thì được lưu lại cho chủ dự án xem, và trả `200` |
| `TRANSFER_NOT_STORED` | 500 | Chưa lưu được giao dịch; SePay sẽ gửi lại |

---

## 3. Next.js BFF & Font Routes (`frontend/src/app/api/*`)

| Route Next.js | Nhiệm vụ |
| :--- | :--- |
| `/api/auth/{guest,logout,refresh}` | Quản lý phiên bằng **HttpOnly Cookie**, kiểm tra Origin cùng origin, truyền IP client về Go backend và giữ nguyên mã lỗi `429 RATE_LIMITED`. Đăng nhập/đăng ký không còn là route mà là Server Action gọi thẳng `POST /api/v1/auth/{login,register}`. |
| Server Action của `/verify-email`, `/forgot-password`, `/settings/account` | Gọi các endpoint ở mục 2.B từ server Next.js. Token mới (đổi mật khẩu, đăng xuất thiết bị khác) được ghi thẳng vào cookie HttpOnly, không trả về trình duyệt. |
| `/api/v1/*`, `/mcp` | Không phải route Next.js: trình duyệt gọi Go cùng origin (Vercel Services rewrite; local dùng `BACKEND_REWRITE_ORIGIN`). Request dùng cookie bị kiểm tra Origin: cùng host với request hoặc nằm trong `ALLOWED_ORIGINS` (`403` nếu sai), request Bearer (PAT/MCP) được bỏ qua. |
| `/api/fonts/[pack]` | Tải theo nhu cầu các file TTF đầy đủ của **Noto Sans SC / TC / JP / KR** từ CDN, kiểm tra tính hợp lệ (`>= 500 KB`, header TrueType) và cache trên RAM server để trình duyệt tải cho `@formepdf` WASM. |
| `/api/internal/render-pdf` | Endpoint nội bộ (bảo vệ bằng `X-Internal-Render-Token` HMAC) render CV/Cover Letter bằng `@formepdf` WASM phía server để phục vụ tool MCP `export_document_pdf`. |

---

## 4. MCP Tools (`/mcp`)

Endpoint `/mcp` chạy chuẩn Streamable HTTP (cần header Bearer token cho thao tác có trạng thái, hoặc không cần auth với nhóm công khai):

| Nhóm Tool | Các Tool hiện có |
| :--- | :--- |
| **Công khai (Stateless)** | `get_content_schema`, `validate_cv_content`, `list_templates`, `analyze_ats`, `rewrite_bullet` |
| **Quản lý Tài liệu & AI** | `list_documents`, `get_document`, `export_document_pdf`, `create_document`, `update_document_content`, `patch_document_content`, `update_document_design`, `list_versions`, `get_version`, `restore_version`, `tailor_resume_to_jd`, `write_cover_letter` |
| **Job Tracker** | `list_applications`, `create_application`, `update_application` |

- `update_document_design` chỉ đổi những thiết lập được gửi; gửi `null` thì thiết lập đó trở về theo mẫu.
- Mã mẫu không có trong danh sách bị từ chối (`UNKNOWN_TEMPLATE`). Danh sách ở `backend/internal/shared/templates/templates.json`, do `frontend/scripts/export-schemas.mjs` xuất ra.
- Khi sửa một đơn ứng tuyển qua API, trường không gửi thì giữ nguyên, gửi `null` thì xóa. Với `update_application`, chuỗi rỗng gỡ CV hoặc thư đã gắn.

---

## 5. Tóm tắt Cơ chế Bảo mật & Xác thực (Security Hardening)

- **JWT & Edge/Server Verification**: Backend phát hành access token **30 phút** (`HS256`, `iss: ezcv-api`, `aud: ezcv-web`, có `jti`). Cả Go middleware, Next.js Edge Proxy (`proxy.ts`) và `dal.ts` đều xác thực chữ ký và đầy đủ claims thay vì tin cookie `ezcv_user`.
- **Cắt phiên**: token cấp trước `users.sessions_valid_after` bị từ chối ở `/api/v1` và `/mcp` (cache kiểm tra phiên tối đa 30 giây mỗi instance; endpoint đổi tài khoản và tạo token không dùng cache).
- **Chống CSRF**: Request ghi (`POST/PUT/PATCH/DELETE`) tới `/api/v1/*` xác thực bằng cookie bị Go từ chối nếu `Origin` (hoặc `Referer`) không cùng host với chính request (`X-Forwarded-Host` khi `TRUST_PROXY_HEADERS=true`, ngược lại `Host`) và không nằm trong `ALLOWED_ORIGINS`; route `/api/auth/*` kiểm tra same-origin phía Next.
- **Trusted Proxy IP & Bounded Rate Limiting**: Middleware `TrustedRealIP` chỉ tin header forwarding khi `TRUST_PROXY_HEADERS=true` (bật trên Vercel cho cả backend và frontend: server Next.js chuyển `X-Real-IP` của người dùng sang Go trên các lời gọi server-side). Bộ đếm rate limit lưu trong Postgres nên dùng chung giữa các instance serverless. Bộ đếm theo email lưu HMAC của địa chỉ (khóa suy ra từ `JWT_SECRET`), không lưu địa chỉ. Với IPv6, mọi giới hạn theo IP đếm theo mạng `/64`, vì một khách hàng thường có cả dải đó.
- **Chống IDOR & Bảo vệ bí mật**: Xác minh quyền sở hữu tài liệu trên `linkedResumeId` (`document`), `documentId` (`agentaccess`), `resumeId`/`coverLetterId` (`tracker`); không truyền mật khẩu chia sẻ qua URL query hay lưu plaintext trên Web Storage.
- **Security Headers**: Cả Go backend và `next.config.ts` gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, `Content-Security-Policy` và bật `Strict-Transport-Security` trên môi trường HTTPS/production.
