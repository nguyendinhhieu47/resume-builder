# EzCV — Trình tạo CV & Cover Letter chuẩn ATS

**EzCV** là nền tảng mã nguồn mở tạo CV và Cover Letter (thư xin việc) chuẩn ATS, biên dịch PDF **100% ở phía trình duyệt** bằng Rust/WASM (`@formepdf/core`), cho phép chỉnh sửa trực tiếp hai chiều trên bản xem trước A4 và kết nối các AI Agent (Claude Code, Codex, Cursor, Antigravity) thông qua **Model Context Protocol (MCP)**.

---

## Điểm nổi bật

- **46 mẫu CV & biên dịch PDF bằng WASM tại client**: Bản xem trước trên trình duyệt (`pdfjs-dist`) và file PDF tải về dùng chung một cây render (`@formepdf/react`), giống nhau 100% và không tốn CPU backend để render PDF.
- **Sửa trực tiếp 2 chiều (Two-Way PDF Editing)**: Bấm vào bất kỳ vùng chữ/contact nào trên trang A4 để sửa inline hoặc qua popover.
- **Đa ngôn ngữ 2 lớp (`vi`, `en`, `zh-CN`, `zh-TW`, `ja`, `ko`)**: Tách biệt ngôn ngữ giao diện Web và ngôn ngữ tài liệu CV (`documentLanguage`). Font chữ tượng hình CJK (`Noto Sans SC/TC/JP/KR`) chỉ được tải khi tài liệu cần đến và cache lại.
- **Chấm điểm ATS đa ngôn ngữ & Trợ lý AI**: Đánh giá theo cấu trúc XYZ (động từ hành động + số liệu định lượng), so khớp từ khóa Job Description, hỗ trợ viết lại câu bằng AI của EzCV (mua theo lượt, tùy chọn), OpenAI, Gemini hoặc Ollama bằng khóa hay máy chủ của bạn, và gợi ý theo mẫu (không phải AI).
- **Ảnh đại diện (Avatar) tùy chọn**: Tải và cắt vuông ngay tại trình duyệt trên mọi mẫu, kèm cảnh báo ATS cho các cổng tuyển dụng Âu/Mỹ.
- **Không gian làm việc & theo dõi ứng tuyển**: Dashboard quản lý CV/Cover Letter, thùng rác khôi phục 30 ngày, lịch sử phiên bản (snapshot), link chia sẻ công khai (`/r/{username}/{slug}`) có mật khẩu, và Kanban Job Tracker nhập/xuất CSV.
- **Tài khoản**: Xác nhận email và đặt lại mật khẩu bằng mã 6 số, trang Tài khoản (họ tên, tên người dùng, email, mật khẩu, đăng xuất thiết bị khác, xóa tài khoản); đổi tên người dùng thì link công khai cũ vẫn chạy.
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
cp .env.local.example .env.local
docker compose --env-file .env.local --profile local-db up --build -d
```

- **Web App (EzCV)**: http://localhost:3000
- **Backend Health Check**: http://localhost:8080/api/v1/health
- **PostgreSQL**: `127.0.0.1:5433` (chỉ có khi bật `--profile local-db`)

Không cần khóa nào để chạy thử: mã xác nhận email được in ra log backend (`docker compose --env-file .env.local logs backend`), AI của EzCV chỉ có khi bạn đặt `GEMINI_API_KEY`, và việc bán lượt tắt sẵn.

---

## Tài liệu dự án (`docs/`)

Bộ tài liệu này được viết ở mức **tổng quan nghiệp vụ & kỹ thuật dành cho người đọc** (chi tiết quy ước code cho AI coding agent nằm riêng ở [backend/AGENTS.md](backend/AGENTS.md), [frontend/AGENTS.md](frontend/AGENTS.md) và `.agents/`):

| Tài liệu | Nội dung chính |
| :--- | :--- |
| [01. Tổng quan sản phẩm & nghiệp vụ](docs/01-product-overview.md) | Đối tượng dùng, bản đồ màn hình, quy tắc Guest/User, Trash 30 ngày, đa ngôn ngữ, Avatar, Job Tracker, lượt AI |
| [02. Kiến trúc tổng thể & cấu trúc thư mục](docs/02-architecture.md) | Sơ đồ hệ thống, ranh giới Frontend Feature-Sliced + BFF và Backend 4-layer DDD + Unit of Work |
| [03. Các luồng chạy cốt lõi](docs/03-core-flows.md) | Auth & nâng cấp Guest, xác nhận email, quên mật khẩu, tài khoản, Preview PDF 2 chiều, tải font CJK, chấm điểm ATS/AI, dùng và mua lượt AI, đồng bộ MCP & activity polling |
| [04. Mô hình dữ liệu & bản đồ API](docs/04-data-and-api.md) | 18 bảng PostgreSQL (7 nghiệp vụ + 7 lượt AI + 4 hệ thống), nhóm endpoint `/api/v1/*`, Next.js BFF `/api/*` và danh sách MCP Tools |
| [05. Hướng dẫn chạy Local, Biến môi trường & Triển khai](docs/05-dev-and-deploy.md) | 3 cách chạy dev, bảng biến môi trường, kiểm tra CI, **hướng dẫn triển khai Vercel (`vercel.json`)**, **trước khi bán lượt AI** và lưu ý vận hành |

## Triển khai

Production chạy trên một project Vercel (Next.js + Go service, cấu hình ở `vercel.json`) với Supabase Postgres và Cloudflare chỉ làm DNS. Xem [docs/05-dev-and-deploy.md](docs/05-dev-and-deploy.md), mục 6, kèm cổng kiểm tra bắt buộc trước khi tin cậy production.

## Giấy phép

Copyright (C) 2026 EzCV contributors. EzCV dùng giấy phép [GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`): ai sửa mã rồi mở thành dịch vụ qua mạng thì phải công khai mã đã sửa cho người dùng dịch vụ đó. Phần lấy từ dự án khác và font chữ có giấy phép riêng, xem [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
