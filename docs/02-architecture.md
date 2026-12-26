# 02. Kiến trúc Tổng thể & Bản đồ Thư mục

Tài liệu này mô tả **cách các thành phần giao tiếp với nhau** và **vai trò từng thư mục lớn** trong mã nguồn để bạn dễ định vị khi cần đọc hoặc chỉnh sửa code.

---

## 1. Sơ đồ kiến trúc hệ thống

```mermaid
flowchart LR
    subgraph Client["Trình duyệt (Browser)"]
        UI["Next.js React UI (6 ngôn ngữ)"]
        WASM["PDF Engine (@formepdf WASM + pdfjs-dist)"]
        Cache["Browser Storage (localStorage + CacheStorage font CJK)"]
    end

    subgraph NextBFF["Next.js Server / BFF (port 3000)"]
        EdgeProxy["Edge Proxy (proxy.ts JWT Verify)"]
        SSR["App Router Pages & DAL (verifySession)"]
        AuthBFF["Auth Cookies BFF (/api/auth/*)"]
        Rewrite["Vercel rewrite /api/v1/* + /mcp (cùng origin)"]
        FontProxy["CJK Font Proxy (/api/fonts/[pack])"]
    end

    subgraph Backend["Go API Server (Vercel Go service hoặc container :8080)"]
        HTTP["REST API (/api/v1/*) + SecurityHeaders + TrustedRealIP"]
        MCP["MCP Endpoint (/mcp)"]
        DDD["5 DDD Modules + Unit of Work"]
    end

    DB[("PostgreSQL 17")]
    CDN["jsDelivr / GitHub Fonts CDN"]
    Agents["AI Agents (Claude Code, Codex, Cursor, Antigravity)"]

    UI <--> WASM
    WASM <--> Cache
    UI --> EdgeProxy
    EdgeProxy --> SSR
    UI <--> AuthBFF
    UI <--> Rewrite
    WASM -->|"Tải lazy khi cần CJK"| FontProxy
    FontProxy -->|"Fetch & cache RAM"| CDN
    AuthBFF -->|"X-Forwarded-For"| HTTP
    Rewrite -->|"Origin check + HttpOnly cookie JWT"| HTTP
    Agents -->|"Bearer PAT / Pair Token"| MCP
    HTTP --> DDD
    MCP --> DDD
    DDD <-->|"sqlc + pgx/v5 + TxManager"| DB
```

### 3 quyết định kiến trúc cốt lõi cần nhớ

1. **Next.js đóng vai trò BFF (Backend-for-Frontend) & Edge Guard giữ phiên đăng nhập**:
   - Browser không tự giữ JWT thô trong `localStorage`; JWT nằm trong **HttpOnly cookies** do các route `/api/auth/{guest,logout,refresh}` và Server Action đăng nhập/đăng ký đặt; trình duyệt gọi Go API trực tiếp cùng origin qua `/api/v1/*`, Go kiểm tra Origin (cùng host với request, hoặc nằm trong `ALLOWED_ORIGINS`) với request dùng cookie và `apiClient` tự refresh khi access token hết hạn.
   - `proxy.ts` ở tầng Edge và `dal.ts` ở Server Component đều xác thực chữ ký HMAC-SHA256 (`HS256`, `iss: ezcv-api`, `aud: ezcv-web`) trực tiếp thay vì tin cookie JSON phía client; mật khẩu chia sẻ CV không bao giờ lưu plaintext ở Web Storage.
2. **PDF render & khôi phục dữ liệu bằng WASM (`@formepdf/core`)**:
   - Mọi mẫu CV và Cover Letter được render bằng `@formepdf/core` (Rust/WASM) + `pdfjs-dist` ngay tại trình duyệt (với bản đồ tọa độ `PageMap` sửa inline và nhúng `forme-data.json`, chỉ gồm những gì có trên trang, để import lại).
   - Engine và font chạy trong một Web Worker (`pdf.worker.ts`), mỗi lần một tài liệu, nên gõ chữ không bị khựng. Trình duyệt không mở được worker thì vẽ ngay trong trang như cũ.
   - Giá trị thiết kế không được lưu nghĩa là "theo mẫu" (`design-values.ts`): trình duyệt, server và mọi thao tác sửa đều dùng một quy tắc này.
   - Ngoài ra, Next.js server có route nội bộ `/api/internal/render-pdf` (bảo vệ bằng `X-Internal-Render-Token` HMAC) dùng chung chính bộ template React + WASM đó để Go MCP (`export_document_pdf`) render và xuất file PDF trực tiếp cho AI Agent.
3. **Ngăn chứa dữ liệu linh hoạt bằng JSONB ở Backend**:
   - Backend Go lưu `content` và `design_config` của CV dạng `JSONB` (kèm validate JSON Schema đối với MCP tools), giúp Frontend dễ bổ sung trường mới (như `documentLanguage`, `avatar`, `showAvatar`, `avatarShape`, `customSections`…) mà không phải sửa bảng SQL liên tục.

---

## 2. Cấu trúc Frontend (`frontend/src/`)

Frontend tổ chức theo mô hình **Feature-Sliced + Thin Routing Layer** (được kiểm soát bằng ESLint `eslint-plugin-boundaries`):

| Thư mục       | Vai trò chính                                                                                                                                                                                                                                                       | Ghi chú ranh giới                                                                                          |
| :-------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `app/`        | Các trang App Router (`page.tsx`, `loading.tsx`) và API routes BFF (`api/auth/{guest,logout,refresh}`, `api/fonts/[pack]`, `api/internal/render-pdf`), kèm `proxy.ts` ở gốc `src/` để kiểm tra JWT trên Edge.                                                                                                                                      | Server Component mỏng: xử lý metadata, kiểm tra session rồi nhường UI cho `features/`.               |
| `features/`   | 12 module nghiệp vụ độc lập: `cv-workbench`, `cover-letter`, `dashboard`, `job-tracker`, `agent-integrations`, `auth`, `account`, `ai-credits` (số lượt, bảng giá, đơn mua, gửi yêu cầu AI), `ai-provider-picker`, `public-viewer`, `portfolio`, `blog`.                                                          | Feature chỉ giao tiếp với feature khác qua file barrel `index.ts`; không import ngược vào `app/`. |
| `components/` | UI dùng chung toàn app, mỗi component một thư mục: bộ component Material 3 (`button`, `text-field`, `select`, `dialog`, `menu`, `snackbar`, `card`, `card-button`, `tabs`, …) và `header`, `footer`, `page-header`, `workspace-shell` (khung các trang quản lý), `editor-shell` (khung hai trình soạn thảo), `pdf-live-canvas`, `language-switcher`, `skeleton`, `lazy-preview-image`. | **Không** import từ `features/` hoặc `app/`. |
| `lib/`        | Tiện ích cốt lõi: `pdf-engine/` (WASM engine, spec của từng mẫu, `embedData`), `cv-import/` (đọc PDF/DOCX/JSON/TXT/MD, tách `forme-data.json`, dựng bố cục tọa độ & rà soát import), `auth/` (`dal.ts`, `session.ts`, `security-helpers.ts`), `workspace/` (repo client, đồng bộ session & chặn ID giả), `resume-presets.ts`, `starter-cv-locales.ts`, `api-client.ts`, `url-state.ts`. | Tầng nền dùng chung; không import `features/` hay `app/`.                                             |
| `contracts/`  | Schema Zod & TypeScript types dùng chung (`cv.contract.ts`, `cover-letter.contract.ts`, `agent.contract.ts`, `job-tracker.contract.ts`, `auth.contract.ts`, `ai.contract.ts`, `billing.contract.ts`).                                                                           | Pure types & validation; không chứa code UI.                                                               |
| `i18n/`       | Cấu hình`next-intl`, bảng metadata 6 ngôn ngữ (`locales.ts`), và 36 file từ điển (`messages/{vi,en,zh-CN,zh-TW,ja,ko}/{common,editorial,workbench,workspace,billing,credits}.json`).                                                                                   | Có unit test`i18n-parity.test.ts` khóa khớp 100% key và biến `{...}` giữa cả 6 ngôn ngữ, và `message-keys.test.ts` tìm key không còn ai dùng.        |

### Design system (Material 3 Expressive)

- **Token 3 lớp**: bảng màu gốc và vai trò màu trong `styles/tokens.generated.css` (sinh bằng `npm run tokens`, không sửa tay) → token hệ thống (chữ, bo góc, độ nổi, chuyển động) trong `styles/tokens.css` → token riêng của component trong CSS Module của nó.
- Giao diện mặc định là sáng, có thêm giao diện tối.
- Chỉ các component tương tác mới bọc React Aria Components. `LinkButton`, `Card`, `CardLink`, `Divider`, thanh điều hướng và các component tĩnh khác không tải React Aria, và có test giữ ranh giới này.
- Trang `/dev/ui` (chỉ khi phát triển) trưng bày các component Material 3, không phải mọi thứ trong `components/`. Quy ước viết component: mục 2 của [`frontend/AGENTS.md`](../frontend/AGENTS.md).
- Component, class và token của giao diện cũ đã xóa; có test chặn chúng quay lại.

---

## 3. Cấu trúc Backend (`backend/`)

Backend viết bằng **Go 1.25** theo kiến trúc **4-Layer DDD + Unit of Work**:

```text
backend/
├── cmd/ezcv                    # Entrypoint: subcommand api / migrate up|status / credits / healthcheck / version; Composition Root: khởi tạo DB, UoW, 6 module, HTTP router & MCP
├── migrations/                 # Migration goose nhúng vào binary, áp bằng `ezcv migrate up`
├── scripts/sepay-notify        # Đóng vai SePay khi thử mua lượt ở máy mình (không nằm trong binary)
└── internal/
    ├── shared/                 # Kiểu lỗi chuẩn (errs), phân trang dùng chung
    ├── platform/               # Hạ tầng cắt ngang: config, postgres (TxManager), middleware (TrustedRealIP, SecurityHeaders, JWT iss/aud/exp, RequireAuthWithUserCheck), mcpserver, ratelimit (bộ đếm lưu trong Postgres & TrustedProxy IP), idempotency, httpx
    └── modules/                # 6 Bounded Context độc lập:
        ├── identity/           # User, Guest ẩn danh, JWT 30m / Refresh token, constant-time login check, dọn Guest 90 ngày, gộp dữ liệu Guest→User
        ├── document/           # CV & Cover Letter, kiểm tra quyền sở hữu LinkedResumeID, Trash 30 ngày, Snapshot lịch sử, Public Share (header-only), Schema/ATS MCP
        ├── tracker/            # Quản lý Job Applications (Kanban/Table) kèm kiểm tra sở hữu Resume/CoverLetter
        ├── agentaccess/        # Pairing Token (kiểm tra sở hữu DocumentID), PAT (dài hạn), Audit Log cho AI Agent
        ├── ai/                 # AI Assistant & Rewrite XYZ (AI của EzCV / gợi ý theo mẫu / OpenAI / Gemini / Ollama)
        └── billing/            # Lượt AI: số dư và lịch sử, ngân sách tháng, đơn mua, tiền từ SePay. `ai` chỉ biết giữ, tính, trả một lượt
```

### Quy ước 4 tầng trong mỗi module

Mỗi module trong `backend/internal/modules/<tên>/` chia làm 4 thư mục con theo chiều phụ thuộc một chiều vào trong (`delivery → app → domain ← infra`):

| Tầng                   | Trách nhiệm                                                                                                                                                                                                                                |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`domain/`**   | Thực thể nghiệp vụ, quy tắc bất biến và interface Repository (không phụ thuộc SQL hay HTTP).                                                                                                                                      |
| **`app/`**      | Use-case điều phối nghiệp vụ; mở transaction qua **Unit of Work** (`WithinUserTransaction` cho dữ liệu của một người dùng, bật RLS; `WithinTx` cho việc của hệ thống). Ví dụ: AI Agent sửa document và tự lưu version snapshot trong cùng 1 transaction; audit log ghi sau đó. |
| **`infra/`**    | Triển khai repository bằng **sqlc + pgx/v5** (`queries.sql` + code sinh `sqlcgen/` riêng từng module), băm mật khẩu `bcrypt`, phát hành JWT, gọi HTTP tới LLM provider.                                                              |
| **`delivery/`** | Adapter giao tiếp bên ngoài:`delivery/http/` (REST endpoints qua `chi`) và `delivery/mcp/` (đăng ký tool MCP & validate input).                                                                                                 |
