# 04. Mô hình Dữ liệu & Bản đồ API

Tài liệu này tóm tắt **7 bảng dữ liệu cốt lõi** trong PostgreSQL và **bản đồ các nhóm API / MCP tools** hiện có của hệ thống.

---

## 1. Mô hình dữ liệu tổng quan (PostgreSQL)

Schema được quản lý bằng SQL migrations trong `backend/migrations/` (`0001_init.up.sql`, `0002_guest_and_mcp.up.sql`, `0003_supabase_rls_lockdown.up.sql`) và tự động chạy khi backend khởi động:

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

---

## 2. Bản đồ API Backend (`backend/cmd/api/main.go`)

### A. REST API (`/api/v1/*`)

| Nhóm | Endpoint tiêu biểu | Chức năng chính | Xác thực |
| :--- | :--- | :--- | :--- |
| **Hệ thống & Công khai** | `GET /health` | Kiểm tra DB, kiến trúc & trạng thái MCP | Công khai |
| | `GET /public/{username}/{slug}` | Đọc CV chia sẻ công khai (mật khẩu chỉ gửi qua header `X-Share-Password`; limit `60/phút/IP` đọc & `10/15 phút/(IP+username+slug)` thử mật khẩu) | Công khai (Rate limit) |
| | `POST /ai/assist` | Gợi ý viết lại bullet XYZ, tailor summary, viết cover letter (`30 req/phút/IP`) | Công khai (Rate limit) |
| **Xác thực (`identity`)** | `POST /auth/guest` | Khởi tạo phiên Guest ẩn danh | Công khai (`5 req/giờ/IP`) |
| | `POST /auth/register`, `POST /auth/login` | Đăng ký (`5/15m/IP`, pass <= 72B) / Đăng nhập (`10/15m/IP`, `8/15m/email`, timing-safe, hỗ trợ gộp Guest) | Công khai / Guest |
| | `POST /auth/refresh` | Cấp lại access token ngắn hạn (`30 phút`) & xoay vòng refresh token (`30 req/15m/IP`) | Refresh token |
| | `POST /auth/logout`, `GET /auth/me`, `GET /auth/guest/summary` | Đăng xuất (thu hồi refresh token), lấy thông tin user & đếm tài liệu Guest | JWT + DB User Check |
| **Tài liệu (`document`)** | `GET /cv/active` | Lấy CV đang hoạt động gần nhất | JWT + DB User Check |
| | `GET`, `POST /documents`, `POST /documents/import` | Liệt kê (còn hiệu lực hoặc Trash), tạo mới (kiểm tra sở hữu `linkedResumeId`), import JSON | JWT + DB User Check |
| | `GET`, `PATCH`, `DELETE /documents/{id}` | Đọc, cập nhật (kiểm tra `expectedUpdatedAt`, `sharePassword` <= 72B), xóa mềm vào Trash | JWT + DB User Check |
| | `POST /documents/{id}/restore`, `/duplicate` | Khôi phục từ Trash hoặc nhân bản tài liệu | JWT + DB User Check |
| | `GET`, `POST /documents/{id}/versions`, `.../restore` | Xem danh sách, tạo mới và khôi phục snapshot lịch sử | JWT + DB User Check |
| **Job Tracker (`tracker`)** | `GET`, `POST /applications`, `PATCH`, `DELETE /applications/{id}` | CRUD hồ sơ ứng tuyển theo 5 giai đoạn Kanban (kiểm tra sở hữu `resumeId` / `coverLetterId`) | JWT + DB User Check |
| **AI Agent & Realtime** | `POST`, `GET`, `DELETE /agent/pairings` | Tạo/xem/ngắt kết nối Pairing Token (kiểm tra sở hữu `documentId`) trong CV Builder | JWT + DB User Check |
| | `POST`, `GET`, `DELETE /me/tokens` | Tạo/xem/thu hồi Personal Access Token (PAT) | JWT + DB User Check |
| | `GET /agent/activity` | Xem nhật ký AI Agent đã sửa tài liệu nào | JWT + DB User Check |
| | `GET /events` | Luồng Server-Sent Events (SSE) đẩy thông báo khi AI Agent kết nối hoặc cập nhật CV | JWT + DB User Check |

---

## 3. Next.js BFF & Font Routes (`frontend/src/app/api/*`)

| Route Next.js | Nhiệm vụ |
| :--- | :--- |
| `/api/auth/{guest,login,logout,refresh}` | Quản lý phiên đăng nhập bằng **HttpOnly Cookie**, kiểm tra CSRF (`isSameOriginRequest`), truyền `X-Forwarded-For` về Go backend và giữ nguyên mã lỗi `429 RATE_LIMITED`. |
| `/api/proxy/[...path]` | Proxy sang Go `/api/v1/*`: kiểm tra CSRF (`403 CSRF_FORBIDDEN`), giới hạn allowlist `/auth/*` chỉ cho `GET /auth/me` & `GET /auth/guest/summary` (`403 FORBIDDEN_PROXY_PATH`), đính Bearer JWT từ cookie và forward `X-Forwarded-For`. |
| `/api/fonts/[pack]` | Tải theo nhu cầu các file TTF đầy đủ của **Noto Sans SC / TC / JP / KR** từ CDN, kiểm tra tính hợp lệ (`>= 500 KB`, header TrueType) và cache trên RAM server để trình duyệt tải cho `@formepdf` WASM. |
| `/api/internal/render-pdf` | Endpoint nội bộ (bảo vệ bằng `X-Internal-Render-Token` HMAC) render CV/Cover Letter bằng `@formepdf` WASM phía server để phục vụ tool MCP `export_document_pdf`. |

---

## 4. MCP Tools (`/mcp`)

Endpoint `/mcp` chạy chuẩn Streamable HTTP (cần header Bearer token cho thao tác có trạng thái, hoặc không cần auth với nhóm công khai):

| Nhóm Tool | Các Tool hiện có |
| :--- | :--- |
| **Công khai (Stateless)** | `get_content_schema`, `validate_cv_content`, `list_templates`, `analyze_ats`, `rewrite_bullet` |
| **Quản lý Tài liệu & AI** | `list_documents`, `get_document`, `export_document_pdf`, `create_document`, `update_document_content`, `patch_document_content`, `update_document_design`, `list_versions`, `restore_version`, `tailor_resume_to_jd`, `write_cover_letter` |
| **Job Tracker** | `list_applications`, `create_application`, `update_application` |

---

## 5. Tóm tắt Cơ chế Bảo mật & Xác thực (Security Hardening)

- **JWT & Edge/Server Verification**: Backend phát hành access token **30 phút** (`HS256`, `iss: ezcv-api`, `aud: ezcv-web`, có `jti`). Cả Go middleware, Next.js Edge Proxy (`proxy.ts`) và `dal.ts` đều xác thực chữ ký và đầy đủ claims thay vì tin cookie `ezcv_user`.
- **Chống CSRF & khóa bề mặt Proxy**: Mọi request ghi (`POST/PUT/PATCH/DELETE`) tới `/api/auth/*` và `/api/proxy/*` bị từ chối (`403 CSRF_FORBIDDEN`) nếu `Sec-Fetch-Site: cross-site`, `Origin: null` hoặc khác host; các luồng đăng nhập/đăng ký/refresh không thể gọi vòng qua `/api/proxy/auth/*`.
- **Trusted Proxy IP & Bounded Rate Limiting**: Middleware `TrustedRealIP` chỉ tin `X-Forwarded-For` / `X-Real-IP` khi peer là proxy nội bộ (loopback/Docker private/link-local). Bộ đếm `ratelimit.Limiter` giới hạn trần `10.000` bucket để tránh phình bộ nhớ dưới tải bất thường.
- **Chống IDOR & Bảo vệ bí mật**: Xác minh quyền sở hữu tài liệu trên `linkedResumeId` (`document`), `documentId` (`agentaccess`), `resumeId`/`coverLetterId` (`tracker`); không truyền mật khẩu chia sẻ qua URL query hay lưu plaintext trên Web Storage.
- **Security Headers**: Cả Go backend và `next.config.ts` gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, `Content-Security-Policy` và bật `Strict-Transport-Security` trên môi trường HTTPS/production.
