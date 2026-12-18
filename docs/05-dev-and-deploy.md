# 05. Hướng dẫn Chạy Local, Biến môi trường & Triển khai

Tài liệu này tóm tắt cách dựng môi trường phát triển, các biến cấu hình cần lưu ý và các lệnh kiểm tra trước khi commit/deploy.

---

## 1. Yêu cầu công cụ

- **Node.js**: 22 trở lên (CI đang chạy Node 22).
- **Go**: 1.24 / 1.25 (`go.mod` khai báo Go `1.25.0`; CI chạy Go `1.24`).
- **Docker & Docker Compose**: Dùng để chạy PostgreSQL 17 hoặc cả stack chỉ với một lệnh.

---

## 2. Ba cách chạy dự án phổ biến

### Cách 1: Chạy toàn bộ bằng Docker Compose (`compose.yml`)

Phù hợp khi muốn chạy đầy đủ PostgreSQL 17 + Backend + Frontend bằng các container chuẩn hóa (`ezcv-postgres`, `ezcv-backend`, `ezcv-frontend`):

```bash
cp .env.local.example .env.local
docker compose --env-file .env.local --profile local-db up --build -d
```

- Web App: `http://localhost:3000`
- Backend Health: `http://localhost:8080/api/v1/health`
- Local Postgres Docker: `127.0.0.1:5433` (chỉ mở khi bật `--profile local-db`)

### Cách 2: Chạy DB + Backend trong Docker, Frontend chạy trực tiếp trên máy (`compose.dev.yml`)

Phù hợp nhất khi phát triển giao diện Next.js (hot reload nhanh):

```bash
# Terminal 1: Khởi động PostgreSQL 17 + Go Backend
docker compose -f compose.dev.yml up --build

# Terminal 2: Khởi động Next.js dev server
cd frontend
cp .env.example .env.local   # Chỉnh NEXT_PUBLIC_USE_MOCK=false nếu dùng Backend thật
npm install
npm run dev
```

### Cách 3: Chạy thuần local cả Backend Go và Frontend Next.js

Cần PostgreSQL đang chạy sẵn trên `localhost:5432`:

```bash
# Terminal 1: Chạy Backend (SQL migrations sẽ tự chạy khi startup)
cd backend
go run ./cmd/api

# Terminal 2: Chạy Frontend
cd frontend
npm run dev
```

*(Nếu chỉ muốn sửa UI/PDF mà không bật Postgres + Go, có thể đặt `NEXT_PUBLIC_USE_MOCK=true` trong `frontend/.env.local` ở môi trường development).*

---

## 3. Các biến môi trường quan trọng

### Backend Go (`backend/internal/platform/config/config.go`)

| Biến | Mặc định (Dev) | Ý nghĩa & Lưu ý |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | Nhận `development`, `staging`, hoặc `production` (2 môi trường sau bật thêm kiểm tra nghiêm ngặt khi boot). |
| `PORT` | `8080` | Cổng HTTP của Go API và `/mcp`. |
| `DATABASE_URL` | `postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable` | Chuỗi kết nối PostgreSQL 17 (trên Supabase ưu tiên **Transaction Pooler port `6543`**; `staging`/`production` cấm trỏ DB local). |
| `DATABASE_DIRECT_URL` | *(trống)* | Tuỳ chọn: chuỗi **Session Pooler port `5432`** để chạy DDL migrations lúc khởi động tách biệt khỏi pool `6543`. |
| `AUTO_MIGRATE` | `true` | Tự động chạy embedded migrations lúc startup (đặt `false` trên staging/prod nếu quản lý migration bằng CI/Supabase MCP). |
| `DB_MAX_CONNS` / `DB_MIN_CONNS` | `10` / `1` | Giới hạn connection pool an toàn cho Supabase Free/Pro. |
| `DB_QUERY_EXEC_MODE` | `auto` | Khi là `auto`, backend tự chuyển sang `simple_protocol` nếu phát hiện Supabase Pooler (`:6543` / `pooler.supabase.com`) để tránh lỗi prepared statement `42P05`. |
| `JWT_SECRET` | key dev mặc định | **Bắt buộc** đặt chuỗi ngẫu nhiên tối thiểu 32 ký tự khi `APP_ENV` là `staging` hoặc `production`. |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin được phép CORS và gọi `/mcp` từ trình duyệt. |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_BASE_URL` | *(trống)* | Key/URL mặc định phía server nếu dùng AI Tailor qua backend (hoặc người dùng tự nhập key ở client). |

### Frontend Next.js (`frontend/src/lib/env.server.ts` & `compose.yml`)

| Biến | Ý nghĩa & Lưu ý |
| :--- | :--- |
| `BACKEND_INTERNAL_URL` | URL nội bộ để Next.js Server/BFF gọi Go API (trong Docker là `http://backend:8080/api/v1`, mặc định local là `http://localhost:8080/api/v1`). |
| `NEXT_PUBLIC_API_URL` | URL API backend công khai (mặc định `http://localhost:8080/api/v1`). |
| `NEXT_PUBLIC_SSE_URL` | URL stream SSE nhận thông báo realtime khi AI Agent chỉnh sửa CV. |
| `NEXT_PUBLIC_USE_MOCK` | `true` cho phép fallback mock offline trong môi trường dev; luôn đặt `"false"` ở Docker/staging/production. |
| `COOKIE_SECURE` | `false` cho phép chạy local Docker qua `http://localhost:3000`; đặt `true` trên `staging`/`production` để bật cookie `Secure` và header `Strict-Transport-Security`. |
| `JWT_SECRET` / `JWT_SECRET_KEY` | Khớp với `JWT_SECRET` của backend để cả Next.js Edge Proxy (`proxy.ts`) và DAL (`dal.ts`) xác thực chữ ký JWT (`HS256`, `ezcv-api`/`ezcv-web`). |

---

## 4. Bộ lệnh kiểm tra chất lượng & CI (`.github/workflows/ci.yml`)

Trước khi push code lên `main`, GitHub Actions sẽ chạy các bước kiểm tra sau:

**Frontend (`frontend/`)**:

```bash
npm run lint        # ESLint + kiểm tra ranh giới Feature-Sliced
npm run typecheck   # tsc --noEmit
npm test            # Chạy 8 suite unit test (59 test case) bằng Node test runner
npm run build       # Next.js production build
```

**Backend (`backend/`)**:

```bash
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate   # Kiểm tra đồng bộ code sinh từ queries.sql
go vet ./...
go test ./...
go build ./cmd/api
```

---

## 5. Lưu ý vận hành thực tế

- **Database Migrations & `sqlc`**: Không cần chạy tool migrate ngoài bằng tay — hàm `migrations.Apply` trong `backend/cmd/api/main.go` tự động chạy các file `backend/migrations/*.up.sql` mỗi khi server khởi động. Khi sửa schema (`migrations/*.up.sql`) hoặc SQL (`internal/modules/<ctx>/infra/queries.sql`), cần chạy lại `go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate` trong `backend/` để cập nhật các package `sqlcgen/`.
- **Tải font CJK lần đầu (`/api/fonts/[pack]`)**: Lần đầu người dùng mở hoặc xuất CV tiếng Trung/Nhật/Hàn, Next.js server cần kết nối mạng ra ngoài tới **jsDelivr** (hoặc fallback **GitHub raw**) để tải file font `NotoSans{SC,TC,JP,KR}[wght].ttf` (`5–17 MB`). Sau đó font được giữ trong RAM server và `CacheStorage` của trình duyệt (`ezcv-cjk-fonts-v2`).
- **Dọn dữ liệu Guest**: Backend tự chạy goroutine định kỳ dọn các tài khoản Guest ẩn danh không hoạt động quá **90 ngày**.

---

## 6. Triển khai Backend với Supabase PostgreSQL (Production)

1. **Lấy chuỗi kết nối trong Supabase Dashboard** (*Project Settings → Database → Connect*):
   - **`DATABASE_URL`**: Chọn **Transaction Pooler** (cổng `6543`, dạng `postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require`) — tương thích IPv4 với mọi nền tảng như Render, Railway, Fly.io, Cloud Run, VPS.
   - **`DATABASE_DIRECT_URL`** *(khuyên dùng)*: Chọn **Session Pooler** (cổng `5432`) để backend chạy DDL `migrations/*.up.sql` ổn định khi khởi động rồi đóng kết nối migration ngay lập tức.
   - *Lưu ý mật khẩu*: Nếu mật khẩu DB chứa ký tự đặc biệt (`@`, `#`, `?`, `/`, `%`, `&`), cần **URL-encode** trước khi dán vào URL kết nối.
2. **Prepared Statement & TLS tự động**:
   - Backend tự động ép `sslmode=require` cho domain `*.supabase.co` / `*.supabase.com` và tự động bật `pgx.QueryExecModeSimpleProtocol` khi nối qua Supavisor (`:6543` / `pooler.supabase.com`), tránh lỗi `prepared statement already exists (42P05)`.
3. **Bảo mật Supabase Data API (RLS Lockdown)**:
   - Migration [`0003_supabase_rls_lockdown.up.sql`](file:///c:/Workspace/5_CV_PROJECT/backend/migrations/0003_supabase_rls_lockdown.up.sql) tự động bật `ROW LEVEL SECURITY` trên toàn bộ 7 bảng (`users`, `refresh_tokens`, `documents`, `document_versions`, `job_applications`, `agent_tokens`, `agent_audit_logs`) và **không mở policy nào** cho role `anon` / `authenticated` của Supabase PostgREST. Go backend kết nối bằng role `postgres` nên vẫn đọc/ghi bình thường.
4. **Kiểm tra sau khi deploy**:
   - Đặt `APP_ENV=production`, `JWT_SECRET` (>= 32 ký tự ngẫu nhiên), `FRONTEND_ORIGIN=https://<domain-frontend>`.
   - Gọi `GET /api/v1/health`: HTTP `200` kèm `"db": true` là đã thông Supabase thành công.

---

## 7. Cấu hình theo môi trường (`local` / `staging` / `production`)

| Môi trường | File env (gitignored) | Template | Database | Lệnh khởi chạy |
| :--- | :--- | :--- | :--- | :--- |
| `local` | `.env.local` | `.env.local.example` | Postgres Docker (`ezcv-postgres`, port `127.0.0.1:5433`) | `docker compose --env-file .env.local --profile local-db up --build -d` |
| `staging` | `.env.staging` | `.env.staging.example` | Supabase project **riêng** (`eibullzoajhnpyydzkzl`) | `docker compose --env-file .env.staging up --build -d` |
| `production` | `.env.production` | `.env.production.example` | Supabase project production | `docker compose --env-file .env.production up --build -d` |

- Tên container thống nhất trên cả stack là `ezcv-postgres`, `ezcv-backend` và `ezcv-frontend`.
- `compose.yml` bắt buộc khai báo `APP_ENV`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN` thông qua `--env-file` (không dùng fallback ngầm để tránh chạy nhầm môi trường).
- Backend chỉ chấp nhận `APP_ENV` trong `development | staging | production`; `staging` và `production` bắt buộc `JWT_SECRET` >= 32 ký tự và `DATABASE_URL` không trỏ về host local.
- Đặt `COOKIE_SECURE=false` chỉ khi chạy local qua `http://localhost:3000`; `staging` và `production` luôn đặt `COOKIE_SECURE=true` và sử dụng `JWT_SECRET` hoàn toàn tách biệt. Migration trên staging/production chạy qua CI hoặc Supabase MCP (`AUTO_MIGRATE=false`).

---

## 8. Uptime, keep-alive and backups

- **Supabase Free tự tạm dừng (pause)** sau khoảng 7 ngày không có hoạt động và phải được khôi phục thủ công từ dashboard Supabase. Lịch bảo trì chạy mỗi 6 giờ cùng với một uptime monitor giúp project luôn có hoạt động, nhưng Supabase **không đảm bảo** điều này; gói Pro không còn cơ chế pause.
- **Uptime monitor (miễn phí)**: tạo monitor trên UptimeRobot hoặc Better Stack gọi `GET https://<domain>/api/v1/readyz` mỗi 5 phút, cảnh báo sau 2 lần thất bại liên tiếp. Request định kỳ này cũng giữ các instance Vercel luôn "ấm", giảm cold start. Phía client, `apiClient` tự thử lại tối đa 2 lần (chờ 500 ms rồi 1500 ms) với lỗi 502/503/504 hoặc lỗi mạng, chỉ cho `GET`/`HEAD` hoặc request mang `Idempotency-Key`.
- **Backup hằng tuần**: workflow `.github/workflows/backup.yml` chạy theo cron `0 19 * * 0` (và có thể chạy tay bằng `workflow_dispatch`), dùng `pg_dump --format=custom` qua secret `DATABASE_DIRECT_URL`, mã hoá AES256 bằng secret `BACKUP_PASSPHRASE` và chỉ upload `ezcv.dump.gpg` làm artifact (giữ 30 ngày). Workflow thất bại nếu thiếu một trong hai secret.
- **Khôi phục từ backup**: tải artifact `ezcv-backup`, rồi chạy:

```bash
gpg --decrypt ezcv.dump.gpg > ezcv.dump && pg_restore --clean --if-exists --no-owner -d "$DATABASE_DIRECT_URL" ezcv.dump
```
