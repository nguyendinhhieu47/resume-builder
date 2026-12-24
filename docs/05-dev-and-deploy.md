# 05. Hướng dẫn Chạy Local, Biến môi trường & Triển khai

Tài liệu này tóm tắt cách dựng môi trường phát triển, các biến cấu hình cần lưu ý, các lệnh kiểm tra trước khi commit và **hướng dẫn triển khai lên Vercel** (do chủ dự án tự thực hiện; agent không bao giờ chạy `vercel`, đổi DNS hay chạm vào Supabase thật).

---

## 1. Yêu cầu công cụ

- **Node.js**: 22 trở lên (CI đang chạy Node 22).
- **Go**: `backend/go.mod` khai báo `go 1.25.0` kèm dòng `toolchain go1.26.12`. CI dùng `go-version-file: backend/go.mod`. Dockerfile dùng `golang:1.25-alpine` và tự tải toolchain mới hơn lúc build (`GOTOOLCHAIN=auto`), nên **`docker build` cần truy cập mạng**.
- **Docker & Docker Compose**: Dùng để chạy PostgreSQL 17 hoặc cả stack chỉ với một lệnh.

---

## 2. Ba cách chạy dự án phổ biến

Trình duyệt luôn gọi Go API **cùng origin** qua `/api/v1/*` (và agent gọi `/mcp`). Khi chạy local, Next.js chuyển tiếp hai đường dẫn này sang backend nhờ biến `BACKEND_REWRITE_ORIGIN` (xem `frontend/next.config.ts`); trên Vercel biến này **không được đặt** vì Services định tuyến hai đường dẫn đó trước khi tới Next.

### Cách 1: Chạy toàn bộ bằng Docker Compose (`compose.yml`)

Phù hợp khi muốn chạy đầy đủ PostgreSQL 17 + migrate + Backend + Frontend bằng các container chuẩn hóa (`ezcv-postgres`, `ezcv-backend`, `ezcv-frontend`):

```bash
cp .env.local.example .env.local
docker compose --env-file .env.local --profile local-db up --build -d
```

- Web App: `http://localhost:3000`
- Backend Health: `http://localhost:8080/api/v1/health`
- Local Postgres Docker: `127.0.0.1:5433` (chỉ mở khi bật `--profile local-db`)
- `compose.yml` truyền `BACKEND_REWRITE_ORIGIN=http://backend:8080` làm build arg cho frontend và đặt `BACKEND_ORIGIN=http://backend:8080` cho server Next.js.

### Cách 2: Chạy DB + Backend trong Docker, Frontend chạy trực tiếp trên máy (`compose.dev.yml`)

Phù hợp nhất khi phát triển giao diện Next.js (hot reload nhanh):

```bash
# Terminal 1: Khởi động PostgreSQL 17 + Go Backend
docker compose -f compose.dev.yml up --build
# Muốn bật AI (GEMINI_API_KEY, OPENAI_API_KEY trong .env.local) thì thêm --env-file:
#   docker compose -f compose.dev.yml --env-file .env.local up --build

# Terminal 2: Khởi động Next.js dev server
cd frontend
cp .env.example .env.local
# Thêm vào frontend/.env.local để /api/v1 và /mcp được chuyển tiếp sang backend:
#   BACKEND_REWRITE_ORIGIN=http://localhost:8080
npm install
npm run dev
```

`BACKEND_REWRITE_ORIGIN` được đọc lúc Next nạp `next.config.ts`; đổi giá trị thì phải khởi động lại `npm run dev`. Nếu không đặt, `/api/v1/*` trên `localhost:3000` sẽ trả 404. Phía server (Server Action đăng nhập/đăng ký) dùng `BACKEND_ORIGIN`, mặc định `http://localhost:8080`.

### Cách 3: Chạy thuần local cả Backend Go và Frontend Next.js

Cần PostgreSQL đang chạy sẵn trên `localhost:5432`:

```bash
# Terminal 1: Áp migration rồi chạy Backend (AUTO_MIGRATE mặc định là false)
cd backend
go run ./cmd/ezcv migrate up
go run ./cmd/ezcv api

# Terminal 2: Chạy Frontend (đã đặt BACKEND_REWRITE_ORIGIN như Cách 2)
cd frontend
npm run dev
```

Binary `ezcv` có các lệnh con: `api`, `migrate up`, `migrate status`, `healthcheck`, `version`. Đặt `AUTO_MIGRATE=true` nếu muốn `ezcv api` tự áp migration lúc khởi động (chỉ nên dùng ở local).

*(Nếu chỉ muốn sửa UI/PDF mà không bật Postgres + Go, có thể đặt `NEXT_PUBLIC_USE_MOCK=true` trong `frontend/.env.local` ở môi trường development).*

---

## 3. Các biến môi trường quan trọng

### Backend Go (`backend/internal/platform/config/config.go`)

| Biến | Mặc định (Dev) | Ý nghĩa & Lưu ý |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | Nhận `development`, `staging`, hoặc `production` (2 môi trường sau bật thêm kiểm tra nghiêm ngặt khi boot). |
| `PORT` | `8080` | Cổng HTTP của Go API và `/mcp` (chỉ dùng khi chạy dạng container/compose). |
| `DATABASE_URL` | `postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable` | Chuỗi kết nối PostgreSQL 17 (trên Supabase dùng **Transaction Pooler port `6543`**; `staging`/`production` cấm trỏ DB local). |
| `DATABASE_DIRECT_URL` | *(trống)* | Chuỗi **Session Pooler port `5432`** dùng cho `ezcv migrate up` và `pg_dump` (cần kết nối giữ được session/advisory lock). Nếu trống, migrate dùng `DATABASE_URL`. |
| `AUTO_MIGRATE` | `false` | Chỉ đặt `true` ở local để `ezcv api` tự áp migration. Staging/production luôn `false`; migration chạy qua `migrate.yml`. |
| `DB_MAX_CONNS` / `DB_MIN_CONNS` | `3` / `0` | Giới hạn pool. Mỗi instance serverless có pool riêng, giữ số nhỏ để không vượt giới hạn của Supavisor. |
| `DB_QUERY_EXEC_MODE` | `auto` | Với `auto`, backend tự chuyển sang `simple_protocol` khi thấy Supabase Pooler. Trên Vercel đặt tường minh `simple_protocol`. |
| `JWT_SECRET` | key dev mặc định | **Bắt buộc** chuỗi ngẫu nhiên >= 32 ký tự ở `staging`/`production`. Frontend dùng chung giá trị này. (Tên cũ `JWT_SECRET_KEY` đã bị bỏ.) |
| `CRON_SECRET` | *(trống)* | Bearer secret cho `POST /api/v1/internal/jobs/maintenance`. **Bắt buộc >= 16 ký tự ở staging/production, thiếu thì app từ chối khởi động.** Ở development, để trống thì endpoint trả 503. |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin công khai của site, dùng cho CORS và là giá trị mặc định của `ALLOWED_ORIGINS`/`FRONTEND_INTERNAL_URL`. |
| `ALLOWED_ORIGINS` | = `FRONTEND_ORIGIN` | Danh sách phân tách bằng dấu phẩy cho kiểm tra CSRF Origin (chỉ áp dụng cho request dùng cookie). Request **cùng origin** (host của `Origin`/`Referer` trùng host của chính request) luôn được chấp nhận, nên URL preview `*.vercel.app` và cặp `www`/apex không cần liệt kê. Biến này **thay thế** danh sách mặc định, không mở rộng nó: liệt kê thêm mọi origin khác cần gọi API bằng cookie. |
| `TRUST_PROXY_HEADERS` | `false` | Đặt `true` trên Vercel (**cho cả backend và frontend**) để rate limit lấy IP thật từ header của proxy, và để kiểm tra CSRF dùng `X-Forwarded-Host` làm host của request. Mặc định `false` để client không giả mạo `X-Forwarded-For`/`X-Forwarded-Host` khi chạy trực tiếp. |
| `FRONTEND_INTERNAL_URL` | = `FRONTEND_ORIGIN` | Origin công khai mà backend gọi để render PDF (`/api/internal/render-pdf`). Service Go native không đọc được binding nên dùng URL công khai. |
| `INTERNAL_RENDER_SECRET` | *(trống)* | Secret chung giữa backend và frontend cho route render PDF (so sánh constant-time). Đặt cùng giá trị ở cả hai. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | *(trống)* | Biến hệ thống Vercel tự cấp khi bật *Protection Bypass for Automation*. Nếu có, backend gửi nó trong header `x-vercel-protection-bypass` khi gọi `FRONTEND_INTERNAL_URL`, để render PDF chạy được trên deployment có Deployment Protection (mục 6.9). Không tự đặt tay. |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_BASE_URL` | *(trống)* | Key/URL mặc định phía server cho AI. |
| `RESEND_API_KEY` | *(trống)* | API key của Resend để gửi email tài khoản. Phải đặt **cùng** `EMAIL_FROM` (đặt một trong hai thì app không khởi động). Trống ở `development`: email, kèm mã, được **in ra log backend**. Trống ở `staging`/`production`: app vẫn chạy, ghi một cảnh báo, tắt yêu cầu xác nhận email, quên mật khẩu và đổi email. |
| `EMAIL_FROM` | *(trống)* | Người gửi, ví dụ `EzCV <no-reply@<domain-cua-ban>>`. Domain phải đã được Resend xác minh. Sai định dạng địa chỉ thì app không khởi động. |
| `SUPPORT_EMAIL` | *(trống)* | Tuỳ chọn. Địa chỉ hỗ trợ ghi trong các email báo. |
| `EMAIL_DAILY_CODE_LIMIT` | `80` | Số email chứa mã gửi mỗi ngày (tính theo giờ UTC) cho **cả hệ thống**: đăng ký, xác nhận và đổi email. Mã đặt lại mật khẩu và email báo không tính. Số nguyên từ 1; giá trị khác thì app không khởi động. Dùng gói Resend trả phí thì tăng số này. |

### Frontend Next.js

| Biến | Ý nghĩa & Lưu ý |
| :--- | :--- |
| `BACKEND_ORIGIN` | Origin của Go API cho code chạy trên server Next.js (Server Action đăng nhập/đăng ký). Trên Vercel được cấp bởi service binding; local mặc định `http://localhost:8080`. Trình duyệt không dùng biến này, nó gọi `/api/v1` cùng origin. |
| `BACKEND_REWRITE_ORIGIN` | Chỉ local/compose, đọc lúc build/khởi động `next.config.ts` để chuyển tiếp `/api/v1/*` và `/mcp`. **Không đặt trên Vercel.** |
| `NEXT_PUBLIC_USE_MOCK` | `true` cho phép fallback mock offline trong dev; luôn `"false"` ở staging/production. |
| `COOKIE_SECURE` | `false` chỉ khi chạy `http://localhost:3000`; `true` ở staging/production để bật cookie `Secure` và `Strict-Transport-Security`. |
| `JWT_SECRET` | Khớp với backend để Edge Proxy (`proxy.ts`) và DAL (`dal.ts`) xác thực chữ ký JWT (`HS256`, `ezcv-api`/`ezcv-web`). |
| `INTERNAL_RENDER_SECRET` | Khớp với backend (xem trên). |
| `TRUST_PROXY_HEADERS` | `true` trên Vercel. Server Next.js (route `/api/auth/guest`, `/api/auth/refresh`, Server Action đăng nhập/đăng ký) chỉ chuyển IP thật của người dùng sang Go API (header `X-Real-IP`, xem `frontend/src/lib/auth/security-helpers.ts`) khi biến này là `true`; nếu thiếu, mọi người dùng chung một khóa rate limit (IP của server). |

---

## 4. Bộ lệnh kiểm tra chất lượng & CI (`.github/workflows/ci.yml`)

**Frontend (`frontend/`)**:

```bash
npm run lint        # ESLint + kiểm tra ranh giới Feature-Sliced
npm run typecheck   # tsc --noEmit
npm test            # Node test runner (glob src/**/__tests__/*.test.ts)
npm run build       # Next.js production build
```

**Backend (`backend/`)**:

```bash
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate   # Kiểm tra đồng bộ code sinh từ queries.sql
go vet ./...
go test ./...
go test -tags=integration ./...   # cần Docker (testcontainers)
go build ./cmd/ezcv
```

---

## 5. Lưu ý vận hành thực tế

- **Migration & `sqlc`**: Migration dùng goose, nằm ở `backend/migrations/*.sql` và áp bằng `ezcv migrate up` (workflow `migrate.yml` chạy tay **trước khi merge** PR có migration, xem mục 6.5; service `migrate` trong compose). `ezcv migrate` chỉ đọc `APP_ENV`, `DATABASE_URL`, `DATABASE_DIRECT_URL`, không cần `JWT_SECRET`/`CRON_SECRET`. Khi sửa schema hoặc `queries.sql`, chạy lại `go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate` trong `backend/`.
- **Tải font CJK lần đầu (`/api/fonts/[pack]`)**: Lần đầu mở/xuất CV tiếng Trung/Nhật/Hàn, Next.js server tải font từ **jsDelivr** (fallback **GitHub raw**), sau đó cache RAM server và `CacheStorage` của trình duyệt.
- **Dọn dữ liệu định kỳ**: Không còn goroutine chạy nền. Việc dọn Guest không hoạt động, refresh token hết hạn, khoá idempotency, mã email hết hạn và bộ đếm rate limit nằm ở `POST /api/v1/internal/jobs/maintenance`, được Vercel Schedules gọi mỗi 6 giờ (mục 6.8).
- **Thông báo từ AI Agent**: Luồng SSE `/events` đã bị thay bằng polling `GET /api/v1/agent/activity?since=` ở client.
- **Health**: `GET /api/v1/health` (alias của `/readyz`), `/api/v1/healthz` (liveness), `/api/v1/readyz` (ping DB trong 2 giây). Body chỉ là `{"status":"ok"}` (HTTP 200) hoặc `{"status":"unavailable"}` (HTTP 503); trường `"db": true` cũ đã bị bỏ.

---

## 6. Triển khai lên Vercel (Services + Supabase + Cloudflare DNS)

### 6.1 Kiến trúc

```text
Trình duyệt / AI Agent
        |
Cloudflare (CHỈ DNS, proxy status = "DNS only", không bật đám mây cam)
        |
Vercel project duy nhất  (vercel.json ở thư mục gốc, Services - beta)
  |-- /api/v1/*, /mcp, /mcp/*  --> service "backend"  (Go server preset, binary `ezcv api`)
  |-- mọi đường dẫn còn lại   --> service "frontend" (Next.js 16)
  |-- Schedules: "maintenance" (0 */6 * * * UTC) --> POST /api/v1/internal/jobs/maintenance
        |
Supabase Postgres (Transaction pooler :6543 cho app; Session pooler :5432 cho migrate/backup)
```

Frontend nhận `BACKEND_ORIGIN` qua service binding. Backend gọi ngược `/api/internal/render-pdf` của frontend qua `FRONTEND_INTERNAL_URL` (= origin công khai), được bảo vệ bằng `INTERNAL_RENDER_SECRET` (so sánh constant-time) và rule Firewall ở mục 6.7. `vercel.json` đặt `"regions": ["sin1"]` (Singapore) để gần project Supabase `ap-southeast-1`; **đổi lại nếu Supabase của bạn ở region khác**. `maxDuration` mặc định 300 giây, cũng là trần của gói Hobby (Pro có thể nâng tới 800). Thực tế lần deploy đầu cho thấy service Go vẫn chạy ở `hkg1` dù `regions` là `sin1`: đặt thêm *Project, Settings, Functions, Function Region* = `sin1`.

### 6.2 Cloudflare DNS

Trong Cloudflare, tạo bản ghi cho domain theo đúng giá trị Vercel hiển thị ở *Project, Settings, Domains* (thường `A 76.76.21.21` cho apex, `CNAME cname.vercel-dns.com` cho subdomain). Đặt **Proxy status = DNS only**. Không dùng Cloudflare proxy để Vercel Firewall và rate limit thấy IP thật của client.

### 6.3 Biến môi trường trên Vercel (theo từng environment)

Đặt trong *Project, Settings, Environment Variables*; tách `Production` và `Preview` (preview dùng project Supabase staging, `JWT_SECRET` và `CRON_SECRET` riêng). Xem mẫu ở `.env.production.example` và `.env.staging.example`.

| Biến | Giá trị |
| :--- | :--- |
| `APP_ENV` | `production` (hoặc `staging` cho Preview) |
| `DATABASE_URL` | Supabase **Transaction pooler** `:6543` (URL-encode mật khẩu) |
| `DB_QUERY_EXEC_MODE` | `simple_protocol` |
| `JWT_SECRET` | `openssl rand -base64 48`, >= 32 ký tự, khác nhau giữa các môi trường |
| `CRON_SECRET` | `openssl rand -base64 32`, >= 16 ký tự |
| `INTERNAL_RENDER_SECRET` | `openssl rand -base64 32` |
| `ALLOWED_ORIGINS` | Ví dụ `https://your-domain.com`. Request cùng origin luôn được chấp nhận (kể cả URL preview và `www`/apex); chỉ cần liệt kê origin khác. Thay thế danh sách mặc định |
| `FRONTEND_ORIGIN` | `https://your-domain.com` |
| `FRONTEND_INTERNAL_URL` | Cùng giá trị với `FRONTEND_ORIGIN` (Preview: domain staging/branch, xem mục 6.9) |
| `TRUST_PROXY_HEADERS` | `true`, **cho cả hai service** (backend đọc IP thật; frontend chuyển `X-Real-IP` sang backend) |
| `COOKIE_SECURE` | `true` |
| `NEXT_PUBLIC_USE_MOCK` | `false` |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_BASE_URL` | Tuỳ chọn |
| `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_EMAIL`, `EMAIL_DAILY_CODE_LIMIT` | Gửi email tài khoản, xem mục 6.11. Chỉ service backend dùng |

Không đặt `AUTO_MIGRATE` (mặc định `false`), `PORT`, `BACKEND_REWRITE_ORIGIN` hay `BACKEND_ORIGIN` (binding tự cấp) trên Vercel. Xác nhận trong dashboard rằng biến cấp project được cả hai service nhìn thấy: frontend cần `JWT_SECRET`, `INTERNAL_RENDER_SECRET`, `COOKIE_SECURE`, `NEXT_PUBLIC_USE_MOCK` và **`TRUST_PROXY_HEADERS`**; backend cần `JWT_SECRET`, `INTERNAL_RENDER_SECRET`, **`TRUST_PROXY_HEADERS`** và phần còn lại. Thiếu `TRUST_PROXY_HEADERS` ở frontend thì đăng nhập, đăng ký, tạo guest và refresh token đều bị rate limit theo IP của server Next.js (chung cho mọi người dùng): chỉ khoảng 5 phiên guest mỗi giờ cho cả site và 30 lần refresh mỗi 15 phút. Kiểm tra bằng bước 3 của mục 6.9.

### 6.4 GitHub secrets cho `migrate.yml` và `backup.yml`

Thêm ở *Repo, Settings, Secrets and variables, Actions*:

- `DATABASE_DIRECT_URL`: Supabase **Session pooler** URI, cổng `5432` (`postgres://postgres.<ref>:<mật khẩu đã URL-encode>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`). Kết nối *direct* (`db.<ref>.supabase.co`) của Supabase **chỉ có IPv6**, trong khi runner của GitHub chỉ có IPv4, nên bắt buộc dùng Session pooler (IPv4). goose và `pg_dump` cần kết nối giữ được session (advisory lock, nhiều câu lệnh), vì vậy **không** dùng Transaction pooler `:6543`.
- `BACKUP_PASSPHRASE`: cụm mật khẩu mã hoá bản backup.

Lưu ý múi giờ: mọi cron/schedule đều theo **UTC**. Cron backup `0 19 * * 0` chạy 19:00 UTC Chủ nhật, tức **02:00 sáng Thứ Hai giờ ICT (UTC+7)**, không phải Chủ nhật. Cron `0 */6 * * *` của Vercel Schedules chạy lúc 00, 06, 12, 18 giờ UTC.

### 6.5 Quy tắc migration: migrate trước, deploy sau

- Luôn **chạy migration trước, rồi mới deploy** bản app mới. Migration theo mô hình expand/contract: không bao giờ xoá hay đổi tên cột/bảng mà bản đang chạy còn đọc trong cùng migration mà bản mới ngừng đọc.
- Ví dụ cụ thể: migration `0008_idempotency_keys` phải được áp trước khi bản app mới nhận traffic. Nếu chưa, middleware idempotency (fail closed) trả 500 cho mọi request tạo mới có header `Idempotency-Key` (tạo tài liệu, import, nhân bản, tạo application).
- **Vì sao phải chạy trước khi merge**: mặc định Vercel tự promote deployment production từ `main` ngay khi build xong, còn `migrate.yml` (trigger `push` lên `main`) chạy **song song** với build đó. Nếu build xong trước, hoặc job migrate lỗi (ví dụ thiếu secret), bản mới phục vụ traffic trên schema cũ: mọi endpoint tài liệu/tracker/agent trả 500 (thiếu role `ezcv_user_scope` của `0007`), refresh token hỏng (thiếu cột của `0004`), tạo mới có `Idempotency-Key` trả 500 (thiếu bảng của `0008`). Trigger `push` chỉ là lưới an toàn.
- **Quy trình cho mọi PR có thêm file trong `backend/migrations/`** (chạy được với chế độ auto-promote mặc định):
  1. Kiểm tra migration tuân thủ expand/contract: bản đang chạy trên `main` vẫn hoạt động đúng với schema mới (chỉ thêm bảng/cột/role/grant, cột mới có `DEFAULT` hoặc nullable).
  2. **Trước khi merge**, vào *GitHub, Actions, Migrate, Run workflow*, chọn **"Use workflow from" = nhánh của PR**, bấm chạy. Workflow áp migration của nhánh đó lên database production bằng secret `DATABASE_DIRECT_URL`.
  3. Đợi job xanh và đọc bước *Migration status* trong log: mọi migration của PR phải ở trạng thái `Applied`. Nếu job đỏ, **không merge**; sửa rồi chạy lại.
  4. Nếu migration có đụng tới role/grant (như `0007`), chạy kiểm tra `pg_has_role` ở dưới.
  5. Merge PR. Vercel build và promote bản mới; `migrate.yml` chạy lại theo `push` và không làm gì (đã áp).
  - **Lần merge đầu tiên của nhánh thêm chính `migrate.yml`** (ví dụ nhánh architecture-hardening): GitHub chỉ cho `workflow_dispatch` khi file workflow đã có trên nhánh mặc định, nên thay bước 2 bằng chạy tay từ checkout của nhánh: `cd backend && DATABASE_DIRECT_URL='<Session pooler :5432 URI>' go run ./cmd/ezcv migrate up`, rồi `... migrate status` (không đặt `APP_ENV`, hoặc đặt kèm `DATABASE_URL` thật, vì `APP_ENV=production` từ chối `DATABASE_URL` mặc định trỏ localhost).
  - Phương án thay thế: tắt tự gán domain production (*Project, Settings, Environments, Production*, bỏ auto-assign custom domains), merge, chờ `migrate.yml` xanh, rồi promote deployment bằng tay. Cách này chậm hơn và dễ quên bước promote, nên quy trình chạy-trước-khi-merge ở trên là mặc định.
- **Rollback quá migration `0004` (refresh token families)**: bản cũ khi xoay vòng sẽ `DELETE` hàng refresh token, còn bản mới giữ hàng đó lại với `consumed_at` đã đặt (đến khi hết hạn) để phát hiện replay. Nếu rollback app mà giữ nguyên schema, bản cũ sẽ coi các hàng đã `consumed_at` như token còn hiệu lực và chấp nhận lại một lần một token đã bị xoay vòng (mất phát hiện tái sử dụng, và một token bị lộ/đã dùng đăng nhập lại được). Cột `family_id` có `DEFAULT` nên insert của bản cũ vẫn chạy. Cách rollback an toàn: **không chạy migration Down** (Down xoá `consumed_at` nên mọi token đã xoay vòng sống lại); rollback app, rồi chạy `DELETE FROM refresh_tokens WHERE consumed_at IS NOT NULL;` (các token đó đã chết, xoá an toàn). Chấp nhận rằng người dùng có thể phải đăng nhập lại.
- Dùng pooler session `:5432` cho migration (mục 6.4). Sau lần `migrate up` đầu tiên, xác nhận row-level security (migration `0007`): API phải kết nối bằng **cùng role** chạy migration, vì migration thực hiện `GRANT ezcv_user_scope TO CURRENT_USER`. Trong Supabase SQL editor chạy:

```sql
SELECT pg_has_role('postgres','ezcv_user_scope','SET');   -- phải trả về true
```

Nếu role của chuỗi kết nối không phải `postgres`, dùng `SELECT pg_has_role(current_user,'ezcv_user_scope','SET');`. Nếu trả `false`, các use case có scope người dùng sẽ lỗi `SET ROLE`.

### 6.6 Go toolchain trên Vercel

`backend/go.mod` có `go 1.25.0` cộng `toolchain go1.26.12`. Docker tải toolchain mới lúc build nên cần mạng. Việc Vercel Go builder xử lý dòng `toolchain` thế nào là một phần của cổng kiểm tra ở mục 6.9: nếu `vercel build` từ chối hoặc dùng sai phiên bản Go, dùng phương án dự phòng container.

### 6.7 Firewall (Vercel WAF)

`deploy/vercel/firewall-rules.sh` chỉ tạo rule ở dạng **draft** và đặt rate limit ở chế độ **log**; script không bao giờ publish. Quy trình do chủ dự án làm: chạy script sau `vercel link`, xem log vài ngày, chỉnh ngưỡng, rồi chuyển sang enforce và **tự publish** (`vercel firewall publish`). Rule bảo vệ `/api/internal/render-pdf` (Task 13) cũng nằm trong script này. Đăng nhập/đăng ký từ trình duyệt là Server Action (POST tới `/login`, `/register` kèm header `next-action`), nên script tạo rule riêng cho hai path đó bên cạnh rule cho `/api/v1/auth/*` của API client. Với tài khoản có thêm 4 rule `ezcv-rl-auth-email-send`, `-code`, `-account` (các endpoint `/api/v1/auth/*` mới) và `-account-action` (Server Action của `/forgot-password`, `/verify-email`, `/settings/account`). Lớp bảo vệ thật là giới hạn của backend (mục 2.B trong `docs/04`: theo tài khoản, địa chỉ email, IP, tính theo giờ và ngày); Firewall chỉ thêm một việc: chặn request dồn dập theo IP ngay ở cửa, trước khi nó chạy hàm và ghi vào database. Không có Firewall, các giới hạn kia vẫn đúng.

**Lưu ý gói Hobby:** Vercel chỉ cho **1 rule rate limit** (trong tổng 3 custom rule) mỗi project trên Hobby, Pro được 40 ([tài liệu Vercel](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)). Script này tạo nhiều hơn thế nên trên Hobby nó sẽ dừng với lỗi khi tạo rule rate limit **thứ hai**. Khi đó:

- Bản nháp `ezcv-rl-auth-login` đã chiếm suất rate limit duy nhất. Nếu bạn lo đường dẫn khác hơn, **xoá nó trước** (trong dashboard, hoặc `vercel firewall rules remove "ezcv-rl-auth-login"`), rồi mới tạo rule của bạn. Không tạo thêm gì cũng được: giới hạn của backend vẫn bảo vệ.
- Rule `ezcv-internal-render-token` (bảo vệ `/api/internal/`, không phải rate limit) nằm **sau** chỗ dừng nên **chưa hề được tạo**. Hãy tự thêm:

  ```bash
  vercel firewall rules add "ezcv-internal-render-token" \
    --condition '{"type":"path","op":"pre","value":"/api/internal/"}' \
    --condition '{"type":"header","key":"x-internal-render-token","op":"nex"}' \
    --action log --yes
  ```

  Sau đó xem lại bằng `vercel firewall diff` rồi mới publish.

Rule đã tạo bởi phiên bản script cũ được giữ nguyên (script bỏ qua tên đã tồn tại); xoá hoặc sửa nó bằng `vercel firewall rules update` nếu muốn điều kiện mới.

### 6.8 Maintenance (Vercel Schedules)

Schedule `maintenance` gửi `POST /api/v1/internal/jobs/maintenance` mỗi 6 giờ UTC, kèm `Authorization: Bearer <CRON_SECRET>` (Vercel tự gắn khi đích là path). Kiểm tra thủ công:

```bash
curl -i -X POST https://<domain>/api/v1/internal/jobs/maintenance \
  -H "Authorization: Bearer $CRON_SECRET"
# 200: thành công. 401: sai secret. 503: CRON_SECRET chưa cấu hình.
vercel schedules invoke maintenance   # chạy ngay một lần (owner)
```

### 6.9 Cổng kiểm tra của chủ dự án (chạy trước khi tin cậy production)

Services và Schedules đều ở trạng thái **beta**. Hãy làm theo thứ tự:

0. **Cách Vercel chạy service Go** (đã kiểm chứng ở lần deploy đầu, 2026-12-19): trong Services, Vercel luôn chạy Go theo **Go server preset**: build một binary rồi khởi động nó **không kèm tham số**, binary phải lắng nghe trên `$PORT`. Kiểu hàm `api/index.go` (`package handler`) **không** được dùng; trỏ entrypoint vào đó sẽ lỗi `fork/exec ./user-server: exec format error`. Vì vậy service `backend` đặt `"framework": "go"`, `"entrypoint": "cmd/ezcv/main.go"` và `buildCommand` build `./cmd/ezcv` vào `$VERCEL_OUTPUT_FILE` với `-X main.defaultCommand=api`, nên binary chạy `ezcv api` khi không có tham số. Service `frontend` đặt `"framework": "nextjs"` vì thư mục của nó còn có `Dockerfile` (nếu không, build lỗi `MULTIPLE_FRAMEWORKS_SERVICE`). Khi `ezcv api` khởi động lỗi (sai config, DB không kết nối được sau 3 lần thử), process thoát và request đó nhận 500 `FUNCTION_INVOCATION_FAILED`; request kế tiếp khởi động instance mới.

1. `vercel link`, rồi `vercel build`: phải thành công với service Go (xem bước 0). Kiểm tra bốn điểm của builder:
   - **Toolchain**: builder có xử lý `toolchain go1.26.12` trong `go.mod` không. Nếu nó cài Go 1.25.x với `GOTOOLCHAIN=auto` thì sẽ tải 1.26.12 trong lúc build. Hai lựa chọn: để `auto` (cần mạng khi build, build bằng 1.26.12) hoặc đặt env `GOTOOLCHAIN=local` (không tải, nhưng build bằng 1.25.x).
   - **Bố cục build**: `buildCommand` của service chạy trong `backend/` với Go toolchain trên PATH và `GOOS=linux` (import `internal/...` resolve theo module).
   - **Giữ nguyên path**: rewrite phải chuyển **path gốc** (ví dụ `/api/v1/documents`, `/mcp`) tới hàm, không phải `/api/index`, vì router chi khớp theo path gốc.
   - **Khởi tạo và cold start**: nếu init lỗi, `ezcv api` thoát (xem bước 0) và request kế tiếp khởi động lại; `app.New` thử kết nối DB tối đa 3 lần, tối đa khoảng 9,75 giây (3 lần ping, mỗi lần tối đa 3 giây, cộng 250 ms và 500 ms chờ giữa các lần). Project Supabase Free đang bị pause cần được đánh thức (restore) trước khi request thành công, nên request đầu sau thời gian dài không dùng có thể nhận 503.
2. Deploy **preview** và smoke test: `GET /api/v1/healthz` qua URL preview trả 200 với JSON của backend (xác nhận path được giữ nguyên); đăng nhập guest; sửa CV trong builder; **chat AI nhận token dần dần (streaming, không phải một cục ở cuối)**; MCP `tools/list` bằng PAT; xuất PDF; `vercel schedules invoke maintenance`. Chuẩn bị cho preview:
   - **CSRF**: không cần thêm URL preview vào `ALLOWED_ORIGINS`. Backend chấp nhận request cookie có `Origin` trùng host của chính request (`X-Forwarded-Host` khi `TRUST_PROXY_HEADERS=true`). Nếu sửa CV vẫn trả 403 `CSRF_FORBIDDEN`, Vercel không chuyển host công khai qua `X-Forwarded-Host` tới service Go: ghi lại và tạm thêm origin preview vào `ALLOWED_ORIGINS` (scope Preview).
   - **Xuất PDF trên preview**: backend gọi `FRONTEND_INTERNAL_URL` (một origin cố định), không đi qua binding. Đặt `FRONTEND_INTERNAL_URL` scope Preview thành một domain ổn định của môi trường preview (ví dụ domain staging gán cho một nhánh), có cùng `INTERNAL_RENDER_SECRET`. Deployment Protection (mặc định bật cho preview, kể cả custom domain của preview) sẽ trả 401 cho lời gọi này: vào *Project, Settings, Deployment Protection, Protection Bypass for Automation*, tạo secret. Vercel tự cấp biến hệ thống `VERCEL_AUTOMATION_BYPASS_SECRET` cho deployment, và backend gửi nó trong header `x-vercel-protection-bypass`. Deploy lại preview sau khi tạo secret. Không tắt Deployment Protection cho production.
3. **Khóa rate limit theo từng người dùng** (IP thật qua bước Next.js sang Go): trên preview, tạo phiên guest từ **hai mạng khác nhau** (ví dụ Wi-Fi và 4G, mở cửa sổ ẩn danh rồi vào builder), và đăng nhập sai một lần từ mỗi mạng. Rồi chạy trong Supabase SQL editor của project staging:

   ```sql
   SELECT key, count FROM rate_limit_counters
   WHERE key LIKE 'guest:%' OR key LIKE 'login_ip:%'
   ORDER BY window_start DESC LIMIT 20;
   ```

   Phải thấy **hai IP client khác nhau** cho mỗi loại khóa, và không phải IP của hạ tầng Vercel. Nếu chỉ có một khóa dùng chung, kiểm tra `TRUST_PROXY_HEADERS=true` ở **cả hai** service (mục 6.3); nếu đã đặt mà vẫn chung, kiểm tra `JWT_SECRET` giống nhau ở cả hai service. Lần deploy đầu (2026-12-19) xác nhận Vercel **ghi đè** `X-Real-IP`/`X-Forwarded-For` trên lời gọi binding frontend → backend thành IP egress của frontend (ví dụ khóa `guest:143.13.x.x` dùng chung). Vì vậy frontend gửi thêm `X-EzCV-Client-IP` kèm chữ ký `X-EzCV-Client-IP-Sig` = hex(HMAC-SHA256(`JWT_SECRET`, `"ezcv-client-ip:v1:" + ip`)), và backend chỉ dùng IP đó khi `TRUST_PROXY_HEADERS=true` và chữ ký khớp (`ratelimit.ForwardedClientIP`); người gọi thẳng `/api/v1` không giả được khóa rate limit.
4. **Trace id**: ở lần preview đầu tiên, xác nhận service Go nhận header `x-vercel-id` (gây lỗi cố ý, ví dụ `GET /api/v1/khong-ton-tai` trả 404 JSON, so `traceId` trong JSON lỗi với `x-vercel-id` ở response và Vercel logs). Nếu header không tới Go, `traceId` sẽ rơi về request id nội bộ và không khớp log Vercel.
5. Xác nhận `pg_has_role` ở mục 6.5 và `GET /api/v1/readyz` trả 200.

**Phương án dự phòng** nếu service Go bị từ chối hoặc không stream: đổi service backend trong `vercel.json` thành `"runtime": "container", "entrypoint": "Dockerfile"` (Dockerfile vẫn được duy trì cho trường hợp này và cho compose), đặt env Vercel `PORT=8080`, và thêm binding `{ "type": "service", "service": "frontend", "format": "url", "env": "FRONTEND_INTERNAL_URL" }` vào service backend. Khi đó cập nhật cả `frontend/src/lib/__tests__/vercel-config.test.ts` cho khớp.

### 6.10 Giới hạn cần biết

- Hobby: hàm tối đa 300 giây, body request/response 4,5 MB (tải tệp lớn sẽ lỗi); Pro nâng được `maxDuration`.
- Supabase Free chỉ vài chục kết nối: giữ `DB_MAX_CONNS` nhỏ, dùng Transaction pooler.
- Vercel Services và Schedules là beta; cấu hình có thể đổi.

### 6.11 Bật email tài khoản (việc của chủ dự án)

Làm theo đúng thứ tự. `<domain-cua-ban>` là domain thật của bạn. Giao diện Resend, Cloudflare, Vercel có thể đổi tên nút; nếu không thấy, tìm mục có nghĩa tương đương.

1. **Có domain** đang quản lý DNS ở Cloudflare (mục 6.2).
2. **Thêm domain vào Resend:** tạo tài khoản tại `resend.com`, vào **Domains**, bấm **Add Domain**, gõ `<domain-cua-ban>`, chọn vùng gần Việt Nam nhất trong danh sách. Bạn sẽ thấy một bảng bản ghi DNS và trạng thái chưa xác minh.
3. **Thêm bản ghi DNS trong Cloudflare:** mở domain, vào **DNS > Records**, bấm **Add record** cho từng dòng Resend đưa ra, chép nguyên giá trị. Ô **Name** chỉ gõ phần đứng trước domain. Thường gồm:
   - `MX`, Name `send`, Priority `10` (SPF, nhận thư trả lại);
   - `TXT`, Name `send`, giá trị bắt đầu `v=spf1` (SPF);
   - `TXT`, Name `resend._domainkey`, giá trị bắt đầu `p=` (DKIM).

   Proxy phải là **DNS only**. Quay lại Resend bấm **Verify DNS Records**: trạng thái phải thành **Verified** (thường vài phút, có khi tới 72 giờ). Để nguyên **tắt** theo dõi mở thư và bấm link (open/click tracking) vì nó sửa nội dung email.
4. **Địa chỉ hỗ trợ `hotro@<domain-cua-ban>`** chuyển tiếp về hộp thư của bạn: trong Cloudflare vào **Email Routing** (menu **Compute > Email Service**), bấm **Onboard Domain**, chọn domain, **Done**. Vào **Destination Addresses**, nhập email cá nhân, mở thư Cloudflare gửi tới và bấm **Verify email address**. Vào tab **Routing Rules**, **Create routing rule**: phần trước @ là `hotro`, hành động **Send to an email**, đích là email vừa xác minh, **Save**. Thử gửi một thư tới `hotro@<domain-cua-ban>` từ địa chỉ khác: thư phải về hộp của bạn (xem cả spam). Bản ghi MX của bước này nằm ở domain gốc, không đụng bản ghi `send` của Resend. Nếu domain đã có dịch vụ email khác thì đừng bật Email Routing, hãy tạo `hotro` ở dịch vụ đó.
5. **Tạo API key:** Resend > **API Keys** > **Create API Key**, đặt tên, **Permission = Sending access**, chọn domain của bạn. Key chỉ hiện **một lần**: chép ngay, không gửi qua chat, không commit vào git.
6. **Đặt biến trong Vercel:** project > **Settings > Environment Variables**, scope **Production**:
   - `RESEND_API_KEY` = key vừa chép (đánh dấu Sensitive nếu có);
   - `EMAIL_FROM` = `EzCV <no-reply@<domain-cua-ban>>` (không thêm dấu nháy);
   - `SUPPORT_EMAIL` = `hotro@<domain-cua-ban>`;
   - `EMAIL_DAILY_CODE_LIMIT`: để trống nếu dùng gói Resend miễn phí (mặc định 80); gói trả phí thì đặt số lớn hơn.

   Đặt đủ cả `RESEND_API_KEY` và `EMAIL_FROM`, thiếu một cái backend sẽ không khởi động. Preview không cần đặt, trừ khi bạn muốn staging gửi email thật.
7. **Áp migration `0009` trước khi deploy** (quy trình ở mục 6.5): GitHub > **Actions > Migrate > Run workflow**, chọn nhánh của PR, đợi job xanh, bước *Migration status* phải có dòng `applied 0009_account_identity.sql <thời điểm>`. Migration chỉ thêm cột và bảng, bản đang chạy không bị ảnh hưởng.
   - **Đừng chạy lúc đang sao lưu** (workflow backup chạy 2 giờ sáng thứ Hai giờ Việt Nam): bản sao lưu giữ bảng `users`, migration chỉ chờ 5 giây rồi dừng.
   - Lỗi `lock timeout` nghĩa là bảng đang bận: database **chưa đổi gì**, đợi vài phút rồi chạy lại.
8. **Deploy:** merge PR. Biến môi trường chỉ có hiệu lực ở bản deploy mới; nếu bạn thêm hoặc sửa biến sau đó, vào **Deployments**, mở bản mới nhất, chọn **Redeploy**.
9. **Gửi một email thật:** đăng ký một tài khoản bằng địa chỉ email của bạn. (Nếu địa chỉ đó đã có tài khoản: đăng nhập rồi bấm **Xác nhận** ở dòng nhắc, sau đó **Gửi mã**.) Trong vài giây phải thấy màn **Xác nhận email của bạn** và nhận được mã (xem cả spam); nhập mã, thấy đã xác nhận. Rồi đăng xuất, thử **Quên mật khẩu?**. Trong Resend > **Emails**, hai thư phải ở trạng thái **Delivered**. Không thấy thư: xem log backend trong Vercel, tìm `email code send failed` hoặc `email is not configured`.
10. Chạy `deploy/vercel/firewall-rules.sh` theo mục 6.7.

Tài khoản đã có từ trước sẽ ở trạng thái chưa xác nhận: họ thấy dòng nhắc, link công khai đang bật vẫn chạy. Gói miễn phí của Resend có hạn mức theo ngày và tháng; xem trang giá của Resend trước khi quảng bá rộng. App tự dừng ở 80 email chứa mã mỗi ngày để còn chỗ cho mã đặt lại mật khẩu và email báo; log backend ghi một cảnh báo `daily limit of code emails reached`. Lên gói trả phí thì tăng `EMAIL_DAILY_CODE_LIMIT` rồi **Redeploy**, nếu không app vẫn dừng ở 80. Đổi `JWT_SECRET` sẽ làm mọi mã đang chờ mất hiệu lực (cùng với việc đăng xuất mọi người).

Khi chạy thử ở máy bạn (`APP_ENV=development`, không đặt key), không có email nào được gửi; lấy mã bằng `docker compose --env-file .env.local logs backend` và tìm dòng `email not sent`.

---

## 7. Cấu hình theo môi trường (`local` / `staging` / `production`)

| Môi trường | File env (gitignored) | Template | Database | Cách chạy |
| :--- | :--- | :--- | :--- | :--- |
| `local` | `.env.local` | `.env.local.example` | Postgres Docker (`ezcv-postgres`, port `127.0.0.1:5433`) | `docker compose --env-file .env.local --profile local-db up --build -d` |
| `staging` | `.env.staging` | `.env.staging.example` | Supabase project **riêng** | Vercel Preview (mục 6) hoặc `docker compose --env-file .env.staging up --build -d` |
| `production` | `.env.production` | `.env.production.example` | Supabase project production | Vercel Production (mục 6) hoặc `docker compose --env-file .env.production up --build -d` |

- Tên container thống nhất là `ezcv-postgres`, `ezcv-backend`, `ezcv-frontend`.
- `compose.yml` bắt buộc khai báo `APP_ENV`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN` thông qua `--env-file`.
- `staging` và `production` bắt buộc `JWT_SECRET` >= 32 ký tự, `CRON_SECRET` >= 16 ký tự và `DATABASE_URL` không trỏ về host local, nếu không `ezcv api` từ chối khởi động. `COOKIE_SECURE=true` và `JWT_SECRET` tách biệt giữa các môi trường. Migration staging/production chạy qua CI (`AUTO_MIGRATE=false`).
- Service `migrate` của compose chạy `ezcv migrate up`, lệnh này chỉ đọc `APP_ENV`, `DATABASE_URL`, `DATABASE_DIRECT_URL` (vẫn từ chối `DATABASE_URL` local ở staging/production) và không cần secret của API; `ezcv healthcheck` chỉ đọc `PORT`. Vì vậy `docker compose --env-file .env.production up` không còn dừng ở bước migrate khi kiểm tra `CRON_SECRET`; container `backend` vẫn cần đủ `JWT_SECRET` và `CRON_SECRET`.

---

## 8. Uptime, keep-alive and backups

- **Supabase Free tự tạm dừng (pause)** sau khoảng 7 ngày không hoạt động và phải khôi phục thủ công từ dashboard. Lịch maintenance mỗi 6 giờ cùng một uptime monitor giúp project luôn có hoạt động, nhưng Supabase **không đảm bảo** điều này; gói Pro không còn pause.
- **Uptime monitor (miễn phí)**: tạo monitor trên UptimeRobot hoặc Better Stack gọi `GET https://<domain>/api/v1/readyz` mỗi 5 phút, cảnh báo sau 2 lần thất bại liên tiếp. Request định kỳ cũng giữ instance Vercel "ấm". Phía client, `apiClient` tự thử lại tối đa 2 lần (chờ 500 ms rồi 1500 ms) với lỗi 502/503/504 hoặc lỗi mạng, chỉ cho `GET`/`HEAD` hoặc request mang `Idempotency-Key`.
- **Backup hằng tuần**: workflow `.github/workflows/backup.yml` chạy cron `0 19 * * 0` (UTC; tức 02:00 Thứ Hai giờ ICT) và có thể chạy tay bằng `workflow_dispatch`, dùng `pg_dump --format=custom --no-owner --schema=public` qua secret `DATABASE_DIRECT_URL` (Session pooler IPv4, mục 6.4), mã hoá AES256 bằng `BACKUP_PASSPHRASE` và upload `ezcv.dump.gpg` làm artifact (giữ 30 ngày). Workflow thất bại nếu thiếu một trong hai secret.
  - Chỉ dump schema `public` của app (kể cả bảng `goose_db_version`). Các schema do Supabase quản lý (`auth`, `storage`, `realtime`, `extensions`, `graphql`, `vault`, `supabase_functions`...) bị loại vì role `postgres` không xoá/tạo lại được chúng khi restore; app không dùng chúng.
  - Dump **giữ quyền** (không còn `--no-privileges`): các `GRANT ... TO ezcv_user_scope` của migration `0007` đi kèm bảng. Policy RLS luôn nằm trong dump và tham chiếu role `ezcv_user_scope`, nên role này phải tồn tại **trước** khi restore. Bản backup cũ (tạo bằng `--no-privileges`, trước bản sửa này) không có các grant; quy trình dưới đây sửa được cả hai loại.
- **Tài khoản đã xóa còn trong backup bao lâu:** xóa tài khoản là xóa ngay khỏi database, nhưng bản sao lưu tạo trước đó vẫn còn dữ liệu:
  - artifact của workflow Backup: **30 ngày** rồi GitHub tự xóa;
  - backup hằng ngày của Supabase, nếu bạn dùng gói Pro: **7 ngày** ([tài liệu Supabase](https://supabase.com/docs/guides/platform/backups); gói Free không có);
  - bản bạn tự tải về máy: còn tới khi bạn xóa.
  
  Restore một bản cũ sẽ làm tài khoản đã xóa xuất hiện lại: sau khi restore, hãy xóa lại những tài khoản đó. Ngoài database, Resend vẫn giữ lịch sử email đã gửi theo chính sách của họ.
- **Khôi phục từ backup** (vào project hiện tại hoặc một project Supabase mới). Dùng `DATABASE_DIRECT_URL` của project đích (Session pooler `:5432`) và cùng role mà API kết nối (`postgres` trên Supabase):

```bash
# 1. Giải mã
gpg --decrypt ezcv.dump.gpg > ezcv.dump

# 2. Tạo role ezcv_user_scope và quyền SET ROLE cho user hiện tại (bắt buộc với project mới,
#    vô hại nếu đã có). Script idempotent, giữ đồng bộ với migration 0007.
psql "$DATABASE_DIRECT_URL" -v ON_ERROR_STOP=1 -f deploy/postgres/user-scope-grants.sql

# 3. Restore schema public (xoá rồi tạo lại các bảng của app)
pg_restore --clean --if-exists --no-owner -d "$DATABASE_DIRECT_URL" ezcv.dump

# 4. Chạy lại script: cấp quyền bảng cho ezcv_user_scope (cần cho bản backup cũ) và in kết quả kiểm tra
psql "$DATABASE_DIRECT_URL" -v ON_ERROR_STOP=1 -f deploy/postgres/user-scope-grants.sql

# 5. Áp các migration mới hơn bản backup (không làm gì nếu đã ở bản mới nhất)
cd backend && DATABASE_DIRECT_URL="$DATABASE_DIRECT_URL" go run ./cmd/ezcv migrate up && DATABASE_DIRECT_URL="$DATABASE_DIRECT_URL" go run ./cmd/ezcv migrate status
```

Bước 4 phải in `can_set_role = t`, `granted_tables = 6`, `policies = 6`. Sau đó `GET /api/v1/readyz` trả 200 và sửa thử một CV (endpoint có scope người dùng) phải thành công; lỗi `permission denied for table ...` hoặc `SET ROLE` nghĩa là bước 2/4 chưa chạy bằng đúng role của API. Khi restore vào project mới, nhớ cập nhật `DATABASE_URL`/`DATABASE_DIRECT_URL` trên Vercel và GitHub secrets. Quy trình này (dump bằng cờ mới, restore vào cluster mới chưa có role, kể cả bản dump cũ `--no-privileges`) đã được kiểm chứng trên Postgres 17 với một role không phải superuser; chưa chạy trên Supabase thật. Nếu restore vào Postgres ngoài Supabase, `pg_restore` có thể báo lỗi `role "anon"/"authenticated"/"service_role" does not exist` cho các grant mặc định của Supabase; các lỗi đó bỏ qua được.
