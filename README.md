# EzCV — Trình tạo CV & Cover Letter chuẩn ATS

**EzCV** là nền tảng mã nguồn mở tạo CV và Cover Letter (thư xin việc) chuẩn ATS, biên dịch PDF **100% ở phía trình duyệt** bằng Rust/WASM (`@formepdf/core`), cho phép chỉnh sửa trực tiếp hai chiều trên bản xem trước A4 và kết nối các AI Agent (Claude Code, Codex, Cursor, Antigravity) thông qua **Model Context Protocol (MCP)**.

---

## Điểm nổi bật

- **46 mẫu CV & biên dịch PDF bằng WASM tại client**: Bản xem trước trên trình duyệt (`pdfjs-dist`) và file PDF tải về dùng chung một cây render (`@formepdf/react`), giống nhau 100% và không tốn CPU backend để render PDF.
- **Sửa trực tiếp 2 chiều (Two-Way PDF Editing)**: Bấm vào bất kỳ vùng chữ/contact nào trên trang A4 để sửa inline hoặc qua popover.
- **Đa ngôn ngữ 2 lớp (`vi`, `en`, `zh-CN`, `zh-TW`, `ja`, `ko`)**: Tách biệt ngôn ngữ giao diện Web và ngôn ngữ tài liệu CV (`documentLanguage`). Font chữ tượng hình CJK (`Noto Sans SC/TC/JP/KR`) chỉ được tải khi tài liệu cần đến và cache lại.
- **Chấm điểm ATS đa ngôn ngữ & Trợ lý AI**: Đánh giá theo cấu trúc XYZ (động từ hành động + số liệu định lượng), so khớp từ khóa Job Description, hỗ trợ viết lại câu bằng Built-in XYZ, OpenAI, Gemini hoặc Ollama local.
- **Ảnh đại diện (Avatar) tùy chọn**: Tải và cắt vuông ngay tại trình duyệt trên mọi mẫu, kèm cảnh báo ATS cho các cổng tuyển dụng Âu/Mỹ.
- **Không gian làm việc & theo dõi ứng tuyển**: Dashboard quản lý CV/Cover Letter, thùng rác khôi phục 30 ngày, lịch sử phiên bản (snapshot), link chia sẻ công khai (`/r/{username}/{slug}`) có mật khẩu, và Kanban Job Tracker nhập/xuất CSV.
- **Tích hợp AI Agent từ xa (`/mcp`)**: Cấp Pairing Token nhanh hoặc Personal Access Token (PAT) để Agent đọc/sửa CV có kiểm soát xung đột phiên bản và tự động tạo snapshot an toàn.

---

## Công nghệ sử dụng

| Thành phần | Công nghệ chính |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, `next-intl` (6 ngôn ngữ) |
| **PDF Engine (Client)** | `@formepdf/core` + `@formepdf/react` (WASM), `pdfjs-dist` |
| **Backend API & MCP** | Go 1.25, `chi/v5`, `pgx/v5`, `golang-jwt/jwt/v5`, `modelcontextprotocol/go-sdk` |
| **Cơ sở dữ liệu** | PostgreSQL 17 (SQL migrations nhúng trong binary Go) |
| **Hạ tầng & CI** | Docker Compose (`compose.yml`, `compose.dev.yml`), GitHub Actions |

---

## Chạy nhanh bằng Docker Compose

```bash
git clone https://github.com/nguyendinhhieu47/resume-builder.git
cd resume-builder
cp .env.example .env
docker compose up --build -d
```

- **Web App (EzCV)**: http://localhost:3000
- **Backend Health Check**: http://localhost:8080/api/v1/health
- **PostgreSQL**: `localhost:5432`

---

## Tài liệu dự án (`docs/`)

Bộ tài liệu này được viết ở mức **tổng quan nghiệp vụ & kỹ thuật dành cho người đọc** (chi tiết quy ước code cho AI coding agent nằm riêng ở [backend/AGENTS.md](backend/AGENTS.md), [frontend/AGENTS.md](frontend/AGENTS.md) và `.agents/`):

| Tài liệu | Nội dung chính |
| :--- | :--- |
| [01. Tổng quan sản phẩm & nghiệp vụ](docs/01-product-overview.md) | Đối tượng dùng, bản đồ màn hình, quy tắc Guest/User, Trash 30 ngày, đa ngôn ngữ, Avatar, Job Tracker |
| [02. Kiến trúc tổng thể & cấu trúc thư mục](docs/02-architecture.md) | Sơ đồ hệ thống, ranh giới Frontend Feature-Sliced + BFF và Backend 4-layer DDD + Unit of Work |
| [03. Các luồng chạy cốt lõi](docs/03-core-flows.md) | Auth & nâng cấp Guest, Preview PDF 2 chiều, tải font CJK, chấm điểm ATS/AI, đồng bộ MCP & activity polling |
| [04. Mô hình dữ liệu & bản đồ API](docs/04-data-and-api.md) | Sơ đồ 9 bảng PostgreSQL (7 nghiệp vụ + 2 hệ thống), nhóm endpoint `/api/v1/*`, Next.js BFF `/api/*` và danh sách MCP Tools |
| [05. Hướng dẫn chạy Local, Biến môi trường & Triển khai](docs/05-dev-and-deploy.md) | 3 cách chạy dev, bảng biến môi trường, kiểm tra CI, **hướng dẫn triển khai Vercel (`vercel.json`)** và lưu ý vận hành |

## Triển khai

Production chạy trên một project Vercel (Next.js + Go service, cấu hình ở `vercel.json`) với Supabase Postgres và Cloudflare chỉ làm DNS. Xem [docs/05-dev-and-deploy.md](docs/05-dev-and-deploy.md), mục 6, kèm cổng kiểm tra bắt buộc trước khi tin cậy production.

## Giấy phép

Copyright (C) 2026 EzCV contributors. EzCV dùng giấy phép [GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`): ai sửa mã rồi mở thành dịch vụ qua mạng thì phải công khai mã đã sửa cho người dùng dịch vụ đó. Phần lấy từ dự án khác và font chữ có giấy phép riêng, xem [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
