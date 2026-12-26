# 05. Hướng dẫn Chạy Local, Biến môi trường & Triển khai

Tài liệu này tóm tắt cách dựng môi trường phát triển, các biến cấu hình cần lưu ý, các lệnh kiểm tra trước khi commit và **hướng dẫn triển khai lên Vercel** (do chủ dự án tự thực hiện; agent không bao giờ chạy `vercel`, đổi DNS hay chạm vào Supabase thật).

---

## 1. Yêu cầu công cụ

- **Node.js**: 22 trở lên để chạy web, 24 trở lên để chạy `npm test` (test cần `navigator.locks`). CI chạy Node 26, giống Vercel.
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
docker compose -f compose.dev.yml --profile local-db up --build

# Terminal 2: Khởi động Next.js dev server
cd frontend
# Tạo frontend/.env.local với hai dòng (JWT_SECRET phải giống backend; đây là mặc định của compose.dev.yml):
#   BACKEND_REWRITE_ORIGIN=http://localhost:8080
#   JWT_SECRET=dev-jwt-secret-32-bytes-minimum-key
npm install
npm run dev
```

Muốn bật AI, email hay thanh toán: đặt các biến đó trong một file riêng và thêm `--env-file <file>` vào lệnh `docker compose`. Đừng dùng lại nguyên `.env.local` của Cách 1 mà quên đổi `JWT_SECRET` trong `frontend/.env.local` cho khớp.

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

Binary `ezcv` có các lệnh con: `api`, `migrate up`, `migrate status`, `credits` (mục 6.13), `healthcheck`, `version`. Đặt `AUTO_MIGRATE=true` nếu muốn `ezcv api` tự áp migration lúc khởi động (chỉ nên dùng ở local).

*(Nếu chỉ muốn sửa UI/PDF mà không bật Postgres + Go, có thể đặt `NEXT_PUBLIC_USE_MOCK=true` trong `frontend/.env.local` ở môi trường development).*

---

## 3. Các biến môi trường quan trọng

### Backend Go (`backend/internal/platform/config/config.go`)

| Biến | Mặc định (Dev) | Ý nghĩa & Lưu ý |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | Nhận `development`, `staging`, hoặc `production` (2 môi trường sau bật thêm kiểm tra nghiêm ngặt khi boot). Chỉ được bỏ trống khi `DATABASE_URL` là database ở máy; ngoài ra `ezcv api` từ chối khởi động, để một bản deploy quên đặt biến này không chạy bằng khóa JWT mặc định. |
| `PORT` | `8080` | Cổng HTTP của Go API và `/mcp` (chỉ dùng khi chạy dạng container/compose). |
| `DATABASE_URL` | `postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable` | Chuỗi kết nối PostgreSQL 17 (trên Supabase dùng **Transaction Pooler port `6543`**; `staging`/`production` cấm trỏ DB local). |
| `DATABASE_DIRECT_URL` | *(trống)* | Chuỗi **Session Pooler port `5432`** dùng cho `ezcv migrate up` và `pg_dump` (cần kết nối giữ được session/advisory lock). Nếu trống, migrate dùng `DATABASE_URL`, nhưng từ chối cổng `6543` (Transaction Pooler). |
| `AUTO_MIGRATE` | `false` | Chỉ đặt `true` ở local để `ezcv api` tự áp migration. Staging/production luôn `false`; migration chạy qua `migrate.yml`. |
| `DB_MAX_CONNS` / `DB_MIN_CONNS` | `3` / `0` | Giới hạn pool. Mỗi instance serverless có pool riêng, giữ số nhỏ để không vượt giới hạn của Supavisor. |
| `DB_QUERY_EXEC_MODE` | `auto` | Với `auto`, backend tự chuyển sang `simple_protocol` khi thấy Supabase Pooler. Trên Vercel đặt tường minh `simple_protocol`. |
| `JWT_SECRET` | key dev mặc định | **Bắt buộc** chuỗi ngẫu nhiên >= 32 ký tự ở `staging`/`production`. Frontend dùng chung giá trị này. **Đổi giá trị** thì mọi người bị đăng xuất, mã email đang chờ mất hiệu lực, và hệ thống quên những hộp thư đã nhận lượt AI miễn phí: họ đăng ký tài khoản mới là được tặng lần nữa. (Tên cũ `JWT_SECRET_KEY` đã bị bỏ.) |
| `CRON_SECRET` | *(trống)* | Bearer secret cho `POST /api/v1/internal/jobs/maintenance`. **Bắt buộc >= 16 ký tự ở staging/production, thiếu thì app từ chối khởi động.** Ở development, để trống thì endpoint trả 503. |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Origin công khai của site, dùng cho CORS, cho nút trong email đặt lại mật khẩu, và là giá trị mặc định của `ALLOWED_ORIGINS`/`FRONTEND_INTERNAL_URL`. Ngoài `development`, nếu thiếu hoặc là `localhost` thì email đó chỉ có mã, không có nút. |
| `ALLOWED_ORIGINS` | = `FRONTEND_ORIGIN` | Danh sách phân tách bằng dấu phẩy cho kiểm tra CSRF Origin (chỉ áp dụng cho request dùng cookie). Request **cùng origin** (host của `Origin`/`Referer` trùng host của chính request) luôn được chấp nhận, nên URL preview `*.vercel.app` và cặp `www`/apex không cần liệt kê. Biến này **thay thế** danh sách mặc định, không mở rộng nó: liệt kê thêm mọi origin khác cần gọi API bằng cookie. |
| `TRUST_PROXY_HEADERS` | `false` | Đặt `true` trên Vercel (**cho cả backend và frontend**) để rate limit lấy IP thật từ header của proxy, và để kiểm tra CSRF dùng `X-Forwarded-Host` làm host của request. Mặc định `false` để client không giả mạo `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Host` khi chạy trực tiếp. Chạy bằng compose sau một reverse proxy: xem mục 7. |
| `FRONTEND_INTERNAL_URL` | = `FRONTEND_ORIGIN` | Origin công khai mà backend gọi để render PDF (`/api/internal/render-pdf`). Service Go native không đọc được binding nên dùng URL công khai. |
| `INTERNAL_RENDER_SECRET` | *(trống)* | Secret chung giữa backend và frontend cho route render PDF (so sánh constant-time). Đặt cùng giá trị ở cả hai. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | *(trống)* | Biến hệ thống Vercel tự cấp khi bật *Protection Bypass for Automation*. Nếu có, backend gửi nó trong header `x-vercel-protection-bypass` khi gọi `FRONTEND_INTERNAL_URL`, để render PDF chạy được trên deployment có Deployment Protection (mục 6.9). Không tự đặt tay. |
| `GEMINI_API_KEY`, `OPENAI_API_KEY` | *(trống)* | Khóa của chủ dự án, **chỉ** dùng cho AI của EzCV: Gemini nếu có, không thì OpenAI (xem bước 3 mục 6.12). Trống cả hai thì không có AI của EzCV; người dùng vẫn dùng được khóa của họ và gợi ý theo mẫu. |
| `OLLAMA_BASE_URL` | *(trống)* | Máy chủ Ollama của bạn, dùng khi người dùng chọn Ollama. |
| `EZCV_AI_MODEL` | `gemini-3.5-flash-lite` | Model Gemini của AI của EzCV. Đổi model thì đổi cả hai giá dưới đây; nếu một yêu cầu có thể tốn quá 0,02 USD thì AI của EzCV tự tắt và log có lỗi `EzCV AI is off`. Khi chạy bằng OpenAI, ba biến này không có tác dụng (luôn là `gpt-4o-mini`). |
| `EZCV_AI_INPUT_USD_PER_MTOK`, `EZCV_AI_OUTPUT_USD_PER_MTOK` | `0.30`, `2.50` | Giá USD mỗi một triệu token vào và ra, để tính ngân sách. |
| `EZCV_AI_TRIAL_BUDGET_USD`, `EZCV_AI_TOTAL_BUDGET_USD` | `5`, `50` | Chi phí tối đa mỗi tháng (giờ Việt Nam) cho lượt miễn phí, và cho tất cả. Đặt tổng là `0` để tắt AI của EzCV (người dùng thấy nó tạm nghỉ vì hết ngân sách; muốn ẩn hẳn thì bỏ khóa AI). Mức dưới `0.02` thì không yêu cầu nào chạy được, và log lúc khởi động có cảnh báo. |
| `EZCV_AI_UNLIMITED` | `false` | `true`: mọi phiên, kể cả khách, dùng AI của EzCV không tính lượt, và không bán gì. Chỉ cho bản chạy riêng; ngân sách tổng vẫn có hiệu lực. Bật ở `production` hoặc cùng với các biến thanh toán thì log lúc khởi động có cảnh báo. |
| `SEPAY_WEBHOOK_SECRET` | *(trống)* | Khóa ký webhook của SePay. Đặt **cùng** ba biến `PAYMENT_*`, thiếu một cái thì app không khởi động. |
| `PAYMENT_BANK` | *(trống)* | Tên ngân hàng theo [danh sách của vietqr.app](https://vietqr.app/banks.json), ví dụ `MBBank`. |
| `PAYMENT_ACCOUNT` | *(trống)* | Số tài khoản nhận tiền, hoặc số tài khoản ảo nếu ngân hàng cần. |
| `PAYMENT_HOLDER` | *(trống)* | Tên chủ tài khoản, viết hoa không dấu. |
| `SEPAY_API_TOKEN` | *(trống)* | Tuỳ chọn: cho job maintenance tìm giao dịch bị mất thông báo. Đọc bước 10 mục 6.12 trước khi đặt. |
| `EZCV_SALES_PAUSED` | `false` | `true`: ngừng bán. Không tạo được đơn mới, nhưng tiền của các đơn đã có vẫn được ghi và cộng lượt. Xem cuối mục 6.12. |
| `DONATE_BANK`, `DONATE_ACCOUNT`, `DONATE_HOLDER` | *(trống)* | Tài khoản nhận tiền ủng hộ, hiện trên bảng donate khi web chưa bán gói AI. Viết như ba biến `PAYMENT_*`. Đặt đủ ba hoặc không đặt cái nào; thiếu một cái thì app không khởi động. Dùng tài khoản **khác** `PAYMENT_ACCOUNT`: trùng nhau thì mỗi khoản ủng hộ thành một email "khoản tiền cần xem", và log lúc khởi động có cảnh báo. Xem cuối mục 6.12. |
| `EMAIL_DRIVER` | *(trống)* | Ai gửi email: `resend` hoặc `smtp` (Gmail và mọi nhà cung cấp có SMTP). Phải đặt **cùng** `EMAIL_FROM`; đặt một trong hai, sai tên driver, hoặc thiếu biến của driver đã chọn thì app không khởi động. Biến của driver không được chọn thì bị bỏ qua. Trống ở `development`: email, kèm mã, được **in ra log backend**. Trống ở `staging`/`production`: app vẫn chạy, ghi một cảnh báo, tắt yêu cầu xác nhận email, quên mật khẩu và đổi email. |
| `EMAIL_FROM` | *(trống)* | Người gửi, ví dụ `EzCV <no-reply@<domain-cua-ban>>`. Với Resend, domain phải đã được xác minh. Với Gmail, dùng chính địa chỉ Gmail đó. Sai định dạng địa chỉ thì app không khởi động. |
| `RESEND_API_KEY` | *(trống)* | Cho `EMAIL_DRIVER=resend`: API key của Resend. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | *(trống)*, cổng `587` | Cho `EMAIL_DRIVER=smtp`: máy chủ và tài khoản đăng nhập. Luôn mã hóa: cổng `465` mã hóa từ đầu, cổng khác bắt buộc `STARTTLS`. Vercel chặn cổng `25`. |
| `SUPPORT_EMAIL` | *(trống)* | Địa chỉ hỗ trợ ghi trong các email báo và trang mua lượt, và là nơi chủ dự án nhận email về tiền và ngân sách. Tuỳ chọn, nhưng **bắt buộc để bán lượt**. |
| `EMAIL_DAILY_CODE_LIMIT` | `80` | Số email chứa mã gửi mỗi ngày (tính theo giờ UTC) cho **cả hệ thống**: đăng ký, xác nhận và đổi email. Mã đặt lại mật khẩu và email báo không tính. Số nguyên từ 1; giá trị khác thì app không khởi động. Nhà cung cấp cho gửi nhiều hơn thì tăng số này. |

### Frontend Next.js

| Biến | Ý nghĩa & Lưu ý |
| :--- | :--- |
| `BACKEND_ORIGIN` | Origin của Go API cho code chạy trên server Next.js (Server Action đăng nhập/đăng ký). Trên Vercel được cấp bởi service binding; local mặc định `http://localhost:8080`. Trình duyệt không dùng biến này, nó gọi `/api/v1` cùng origin. |
| `BACKEND_REWRITE_ORIGIN` | Chỉ local/compose, đọc lúc build/khởi động `next.config.ts` để chuyển tiếp `/api/v1/*` và `/mcp`. **Không đặt trên Vercel.** |
| `NEXT_PUBLIC_USE_MOCK` | `true` cho phép fallback mock offline trong dev; luôn `"false"` ở staging/production. |
| `COOKIE_SECURE` | `false` chỉ khi chạy `http://localhost:3000`; `true` ở staging/production để bật cookie `Secure` và `Strict-Transport-Security`. |
| `JWT_SECRET` | Khớp với backend để Edge Proxy (`proxy.ts`) và DAL (`dal.ts`) xác thực chữ ký JWT (`HS256`, `ezcv-api`/`ezcv-web`). |
| `INTERNAL_RENDER_SECRET` | Khớp với backend (xem trên). |
| `TRUST_PROXY_HEADERS` | `true` trên Vercel, hoặc sau một reverse proxy (mục 7); luôn cùng giá trị với backend. Server Next.js (route `/api/auth/guest`, `/api/auth/refresh`, Server Action đăng nhập/đăng ký) chỉ chuyển IP thật của người dùng sang Go API (header `X-Real-IP`, xem `frontend/src/lib/auth/security-helpers.ts`) khi biến này là `true`; nếu thiếu, mọi người dùng chung một khóa rate limit (IP của server). |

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
- **Tải font CJK lần đầu (`/api/fonts/[pack]`)**: Lần đầu mở/xuất CV tiếng Trung/Nhật/Hàn, Next.js server tải font (nét thường và nét đậm, mỗi nét một file) từ **jsDelivr** (fallback **unpkg**), ở đúng một phiên bản của các gói npm `@expo-google-fonts/noto-sans-*` và chỉ nhận file khớp mã SHA-256 ghi trong `cjk-font-source.ts`; sau đó cache RAM server, CDN và `CacheStorage` của trình duyệt.
- **Dọn dữ liệu định kỳ**: Không còn goroutine chạy nền. Việc dọn Guest không hoạt động, refresh token hết hạn, khoá idempotency, mã email hết hạn, bộ đếm rate limit, nhật ký agent quá 90 ngày, pairing đã hết hạn quá 90 ngày, tài liệu nằm trong thùng rác quá 30 ngày, trả lại lượt AI bị treo, tìm giao dịch sót và gửi lại email cho chủ dự án nằm ở `POST /api/v1/internal/jobs/maintenance`, được Vercel Schedules gọi mỗi 6 giờ (mục 6.8).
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
| `GEMINI_API_KEY`, `EZCV_AI_*`, `SEPAY_*`, `PAYMENT_*` | AI của EzCV và bán lượt, xem mục 6.12. Chỉ service backend dùng |
| `OPENAI_API_KEY`, `OLLAMA_BASE_URL` | Tuỳ chọn |
| `EMAIL_DRIVER`, `EMAIL_FROM`, `RESEND_API_KEY` hoặc `SMTP_*`, `SUPPORT_EMAIL`, `EMAIL_DAILY_CODE_LIMIT` | Gửi email tài khoản, xem mục 6.11. Chỉ service backend dùng |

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

Rule `ezcv-bypass-sepay-webhook` cho thông báo của SePay (`POST /api/v1/billing/webhooks/sepay`) **đi qua** mọi custom rule và managed ruleset: SePay là một server, không vượt được bước kiểm tra dành cho trình duyệt, mà bị chặn thì khách trả tiền không có lượt. Backend tự kiểm chữ ký nên việc này an toàn. Rule chạy từ trên xuống, nên nó phải đứng **đầu tiên**: project mới thì script đã tạo nó trước; project đã có rule từ trước thì chuyển nó lên đầu bằng lệnh script in ra. Nó **không** vượt được Attack Mode.

**Lưu ý gói Hobby** (bán lượt thì cần Pro, xem mục 6.12)**:** Vercel chỉ cho **1 rule rate limit** (trong tổng 3 custom rule) mỗi project trên Hobby, Pro được 40 ([tài liệu Vercel](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)). Script này tạo nhiều hơn thế nên trên Hobby nó sẽ dừng với lỗi khi tạo rule rate limit **thứ hai**. Khi đó:

- Bản nháp `ezcv-rl-auth-login` đã chiếm suất rate limit duy nhất. Nếu bạn lo đường dẫn khác hơn, **xoá nó trước** (trong dashboard, hoặc `vercel firewall rules remove "ezcv-rl-auth-login"`), rồi mới tạo rule của bạn. Không tạo thêm gì cũng được: giới hạn của backend vẫn bảo vệ.
- Rule cho SePay đã được tạo, vì nó đứng trước chỗ dừng.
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

Có hai cách gửi, chọn bằng `EMAIL_DRIVER`. Đổi cách sau này chỉ là đổi biến môi trường rồi **Redeploy**, không sửa code.

| | `smtp` với Gmail | `resend` |
| :--- | :--- | :--- |
| Cần domain riêng | Không | Có |
| Khách thấy người gửi | Địa chỉ Gmail | `no-reply@<domain-cua-ban>` |
| Hợp với | Lúc mới chạy, chưa có domain | Lâu dài |

#### Cách A: Gmail, khi chưa có domain

1. **Tạo một Gmail riêng cho EzCV**, đừng dùng Gmail cá nhân: khách nhìn thấy địa chỉ này, và mật khẩu ở bước 3 mở được cả hộp thư.
2. Vào `myaccount.google.com` > **Bảo mật**, bật **Xác minh 2 bước**.
3. Mở `myaccount.google.com/apppasswords`, tạo **Mật khẩu ứng dụng** tên `EzCV`. Google hiện 16 chữ cái, chia nhóm bằng dấu cách: **gõ liền, bỏ dấu cách**. Mã chỉ hiện một lần; không gửi qua chat, không commit.
4. Đặt biến, trong `.env.local` để thử ở máy bạn, hoặc trong Vercel (scope **Production**):

   ```bash
   EMAIL_DRIVER=smtp
   EMAIL_FROM=EzCV <dia-chi-gmail>
   SUPPORT_EMAIL=dia-chi-gmail
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USERNAME=dia-chi-gmail
   SMTP_PASSWORD=16 chữ cái ở bước 3
   ```
5. Làm tiếp từ **bước 7 của Cách B** (migration, deploy, gửi thử một email thật).

Gmail cá nhân có hạn mức gửi mỗi ngày (thường được nêu là 500 thư) và Google có thể tạm khóa gửi nếu thấy bất thường, nên đây là cách cho lúc mới chạy. Log `email code send failed` kèm `smtp: log in: status 535` nghĩa là sai địa chỉ hoặc sai mật khẩu ứng dụng. Đổi mật khẩu tài khoản Google thì các mật khẩu ứng dụng bị thu hồi: phải tạo cái mới.

Nhà cung cấp khác có SMTP (Brevo, Zoho, Amazon SES...) cũng dùng cách này: chỉ thay bốn biến `SMTP_*` và `EMAIL_FROM`.

#### Cách B: Resend, khi đã có domain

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
   - `EMAIL_DRIVER` = `resend`;
   - `RESEND_API_KEY` = key vừa chép (đánh dấu Sensitive nếu có);
   - `EMAIL_FROM` = `EzCV <no-reply@<domain-cua-ban>>` (không thêm dấu nháy);
   - `SUPPORT_EMAIL` = `hotro@<domain-cua-ban>`;
   - `EMAIL_DAILY_CODE_LIMIT`: để trống nếu dùng gói Resend miễn phí (mặc định 80); gói trả phí thì đặt số lớn hơn.

   Đặt đủ cả ba biến đầu, thiếu một cái backend sẽ không khởi động. Đang dùng Gmail thì cứ để nguyên các biến `SMTP_*`: chúng bị bỏ qua. Preview không cần đặt, trừ khi bạn muốn staging gửi email thật.
7. **Áp migration `0009` trước khi deploy** (quy trình ở mục 6.5): GitHub > **Actions > Migrate > Run workflow**, chọn nhánh của PR, đợi job xanh, bước *Migration status* phải có dòng `applied 0009_account_identity.sql <thời điểm>`. Migration chỉ thêm cột và bảng, bản đang chạy không bị ảnh hưởng.
   - **Đừng chạy lúc đang sao lưu** (workflow backup chạy 2 giờ sáng thứ Hai giờ Việt Nam): bản sao lưu giữ bảng `users`, migration chỉ chờ 5 giây rồi dừng.
   - Lỗi `lock timeout` nghĩa là bảng đang bận: database **chưa đổi gì**, đợi vài phút rồi chạy lại.
8. **Deploy:** merge PR. Biến môi trường chỉ có hiệu lực ở bản deploy mới; nếu bạn thêm hoặc sửa biến sau đó, vào **Deployments**, mở bản mới nhất, chọn **Redeploy**.
9. **Gửi một email thật:** đăng ký một tài khoản bằng địa chỉ email của bạn. (Nếu địa chỉ đó đã có tài khoản: đăng nhập rồi bấm **Xác nhận** ở dòng nhắc, sau đó **Gửi mã**.) Trong vài giây phải thấy màn **Xác nhận email của bạn** và nhận được mã (xem cả spam); nhập mã, thấy đã xác nhận. Rồi đăng xuất, thử **Quên mật khẩu?**. Trong Resend > **Emails**, hai thư phải ở trạng thái **Delivered**. Không thấy thư: xem log backend trong Vercel, tìm `email code send failed` hoặc `email is not configured`.
10. Chạy `deploy/vercel/firewall-rules.sh` theo mục 6.7.

Tài khoản đã có từ trước sẽ ở trạng thái chưa xác nhận: họ thấy dòng nhắc, link công khai đang bật vẫn chạy. Gói miễn phí của Resend có hạn mức theo ngày và tháng; xem trang giá của Resend trước khi quảng bá rộng. App tự dừng ở 80 email chứa mã mỗi ngày để còn chỗ cho mã đặt lại mật khẩu và email báo; log backend ghi một cảnh báo `daily limit of code emails reached`. Lên gói trả phí thì tăng `EMAIL_DAILY_CODE_LIMIT` rồi **Redeploy**, nếu không app vẫn dừng ở 80. Đổi `JWT_SECRET` sẽ làm mọi mã đang chờ mất hiệu lực (cùng với việc đăng xuất mọi người).

Khi chạy thử ở máy bạn (`APP_ENV=development`, không đặt `EMAIL_DRIVER`), không có email nào được gửi; lấy mã bằng `docker compose --env-file .env.local logs backend` và tìm dòng `email not sent`.

### 6.12 Trước khi bán lượt AI (việc của chủ dự án)

Làm lần lượt từ trên xuống. Trước bước 7 thì chưa ai mua được gì: trang `/pricing` hiện giá kèm "Hiện chưa mua được lượt."

1. **Vercel Pro.** Gói Hobby miễn phí chỉ dành cho mục đích phi thương mại, nên bán hàng thì phải lên Pro.
2. **Email.** Làm xong mục 6.11 (`EMAIL_DRIVER`, `EMAIL_FROM` và các biến của driver). Khi đã có khách trả tiền thì nên dùng domain riêng. Lần này **`SUPPORT_EMAIL` là bắt buộc**, và là một địa chỉ trần như `hotro@<domain-cua-ban>`: người mua thấy nó khi cần hỗ trợ, còn bạn nhận ở đó email về khoản tiền cần xem và ngân sách AI.
3. **Khóa Gemini có trả phí.** Trong Google AI Studio, bật thanh toán cho project của khóa rồi đặt `GEMINI_API_KEY`. Không dùng khóa miễn phí khi có khách thật: Google có thể dùng nội dung gửi qua gói miễn phí, ở đây là CV của khách, để cải thiện sản phẩm của họ.
   - Chỉ đặt `OPENAI_API_KEY` mà không có khóa Gemini thì AI của EzCV vẫn chạy, bằng OpenAI. Nhưng chữ trên trang nói với khách là CV được gửi tới **Gemini của Google**, tức là nói sai. Log lúc khởi động có cảnh báo `EzCV AI runs on OpenAI`. Hãy đặt khóa Gemini, hoặc sửa các câu đó trước.
4. **Ngân sách AI.** Mặc định mỗi tháng tối đa 5 USD cho lượt miễn phí và 50 USD tổng cộng. Muốn khác thì đặt `EZCV_AI_TRIAL_BUDGET_USD`, `EZCV_AI_TOTAL_BUDGET_USD`. Hết ngân sách tổng thì cả AI của EzCV lẫn việc bán lượt dừng tới đầu tháng sau, khách đã mua cũng phải chờ, nên đừng đặt quá sát. Đổi `EZCV_AI_MODEL` thì đổi luôn hai biến giá token.
5. **Tài khoản ngân hàng và SePay.**
   - Dùng một tài khoản **chỉ để nhận tiền của EzCV**. Mọi khoản tiền vào không có mã đơn đều thành một email bắt bạn xem.
   - Ngân hàng: SePay làm việc với tài khoản cá nhân ở khoảng mười ngân hàng (ACB, BIDV, MB, TPBank, VPBank...). **Không dùng Vietcombank**: SePay không báo được tiền vào ở đó. **Tránh VietinBank**: tài khoản cá nhân ở đó cần chữ `SEVQR` trong nội dung chuyển khoản, mà mã QR của EzCV không thêm chữ này (log lúc khởi động có cảnh báo). BIDV cá nhân, OCB, MSB và KienLongBank cần **số tài khoản ảo**: lấy số đó trong SePay và đặt vào `PAYMENT_ACCOUNT`.
   - Tạo tài khoản SePay, liên kết ngân hàng. SePay miễn phí tới 50 giao dịch mỗi tháng.
   - **Mã thanh toán** trong SePay: tiền tố `EZCV`, theo sau là **8 ký tự gồm chữ và số**.
   - **Tạo webhook** với địa chỉ `https://<domain-cua-ban>/api/v1/billing/webhooks/sepay`:
     - xác thực bằng **chữ ký HMAC-SHA256**; tự tạo khóa bằng `openssl rand -base64 32` hoặc dùng khóa SePay đưa, và giữ lại cho bước 6;
     - báo **mọi giao dịch tiền vào**, không chỉ giao dịch có mã thanh toán, để bạn còn biết khi khách gõ sai mã;
     - **bật "Tự động gửi lại khi server trả lỗi"**. Thiếu nó, một lần server lỗi là mất một thông báo.
6. **Đặt biến trong Vercel**, scope Production: `SEPAY_WEBHOOK_SECRET`, `PAYMENT_BANK`, `PAYMENT_ACCOUNT`, `PAYMENT_HOLDER` (ý nghĩa ở mục 3). Đặt đủ bốn hoặc không đặt cái nào; thiếu một cái thì backend không khởi động. **Để trống `SEPAY_API_TOKEN`** cho tới bước 10. Không đặt `EZCV_AI_UNLIMITED`.
7. **Migration `0009`, `0010` và `0011`, rồi mới deploy** (cách làm ở mục 6.5; lưu ý về giờ sao lưu và `lock timeout` ở bước 7 mục 6.11 cũng đúng với `0010`). Bước *Migration status* phải có đủ các dòng `applied 0009_account_identity.sql`, `applied 0010_ai_credits.sql` và `applied 0011_refresh_token_user_index.sql`. Deploy backend và frontend cùng lúc (một project Vercel là như vậy); nếu tách riêng thì **backend trước**.
8. **Firewall:** chạy lại `deploy/vercel/firewall-rules.sh` theo mục 6.7 để có rule cho thông báo của SePay đi qua. Không bật Attack Mode khi đang bán, vì nó chặn cả SePay.
9. **Thử thật một lần AI.** Đăng ký một tài khoản, xác nhận email, thấy 3 lượt, gửi một tin trong Trợ lý AI. Phần này mới chỉ được thử với một Gemini giả, nên hãy xem:
   - có câu trả lời, lượt giảm từ 3 xuống 2. Nếu báo lỗi, tìm `ezcv ai request failed` trong log Vercel: status 400 nhiều khả năng là Gemini không nhận `max_tokens` hoặc `reasoning_effort`;
   - trong Supabase SQL editor, `input_tokens` và `output_tokens` phải lớn hơn 0 và `cost_micros` phải nhỏ hơn 20000 nhiều (20000 là mức tính khi không biết chi phí):

     ```sql
     SELECT state, model, input_tokens, output_tokens, cost_micros FROM ai_requests ORDER BY created_at DESC LIMIT 5;
     ```
   - nhờ AI viết một thứ thật dài. Nếu bị cắt ở giới hạn, câu trả lời phải kèm dòng "Câu trả lời dài quá giới hạn" (Gemini báo `finish_reason` là `length`).
10. **Mua thật gói nhỏ nhất**, 25.000đ, bằng điện thoại của bạn. Trong khoảng một phút trang phải đổi thành "Đã nhận 30 lượt".
    - Không thấy gì: xem lịch sử webhook trong SePay. 401 là sai khóa, 404 là backend chưa có bốn biến ở bước 6, 403 hoặc một trang HTML là Firewall chặn.
    - **Trước khi đặt `SEPAY_API_TOKEN`**, so cùng giao dịch đó ở hai nơi: `id`, `referenceCode` và `transactionDate` mà webhook gửi (xem trong lịch sử webhook của SePay), với `id`, `reference_number` và `transaction_date` mà API của SePay trả về (`GET https://my.sepay.vn/userapi/transactions/list` với header `Authorization: Bearer <token>`). **Giống nhau** thì đặt token rồi Redeploy: job maintenance sẽ tìm được những khoản mà thông báo bị mất. **Khác nhau** thì để trống: hệ thống có thể coi mỗi khoản là hai, và gửi bạn email về "giao dịch có thể đã được ghi nhận".
    - Trả lại tiền cho mình, rồi thử `ezcv credits refund` (mục 6.13).
11. **Thuế và đăng ký kinh doanh** khi bán hàng trên mạng: bạn tự kiểm tra với cơ quan thuế hoặc người làm kế toán. Tài liệu này không trả lời thay.

**Muốn ngừng bán:** đặt `EZCV_SALES_PAUSED=true` rồi Redeploy, và **giữ nguyên** bốn biến ở bước 6. Không ai tạo được đơn mới, còn webhook, job đối soát và các đơn đã có vẫn chạy: khách chuyển tiền muộn vẫn được cộng lượt. Lượt đã bán vẫn dùng được. Muốn bán lại thì xóa biến này.

Chỉ xóa bốn biến ở bước 6 **sớm nhất 30 ngày sau khi ngừng bán**, vì đơn cũ nhận tiền tới 30 ngày. Xóa rồi thì webhook thành 404, và tiền đến sau đó không được ghi ở đâu cả.

**Bảng donate:** đặt ba biến `DONATE_*` (mục 3) thì trang Bảng giá và trang Lượt AI hiện bảng xin ủng hộ, kèm mã QR, trong lúc không bán gì. Bảng tự ẩn khi đang bán, hoặc khi tạm nghỉ tới đầu tháng vì hết ngân sách AI.

- Trước khi mở cho mọi người, **quét thử mã QR bằng một app ngân hàng thật**: phải ra đúng tên người nhận, nội dung `Ung ho EzCV`, và ô số tiền để trống.
- Bảng nói rằng chưa bán được vì chưa có domain. Khi **đã có domain** mà chỉ tạm ngừng bán (`EZCV_SALES_PAUSED=true`), hãy **bỏ ba biến `DONATE_*`**, vì lý do đó không còn đúng.

**Khôi phục backup cũ** cũng đưa số dư lượt về thời điểm đó: lượt mua sau bản sao lưu sẽ mất. So danh sách giao dịch trong SePay với `ezcv credits report` rồi cộng lại bằng `grant`.

### 6.13 Khi có email "một khoản tiền cần bạn xem", và các lệnh `ezcv credits`

Email cho biết số tiền, lý do và mã giao dịch EzCV (dùng cho `--transaction`). Gửi email lỗi thì job maintenance gửi lại ở lần chạy sau. Email về ngân sách AI (50%, 80%, 100%) cũng do job này gửi, nên có thể muộn tới 6 giờ.

Các lệnh chạy từ máy bạn, trong thư mục `backend/` của repo, với chuỗi **Session pooler `:5432`** (mục 6.4). Lệnh nào cũng in ra nó đang làm việc với database nào (host và user): đọc dòng đó trước khi tin kết quả. Trên Supabase nhiều project dùng chung một host, nên hãy xem phần sau `postgres.` của user: đó là mã project. Đừng đặt `APP_ENV`.

```powershell
# PowerShell
cd backend
$env:DATABASE_DIRECT_URL = '<Session pooler URI>'
go run ./cmd/ezcv credits unmatched
```

```bash
# Git Bash, Linux, macOS
cd backend && DATABASE_DIRECT_URL='<Session pooler URI>' go run ./cmd/ezcv credits unmatched
```

| Lệnh (sau `go run ./cmd/ezcv`) | Làm gì |
| :--- | :--- |
| `credits unmatched` | Các khoản đang chờ bạn xem |
| `credits find --order EZCVR75CDKNU` hoặc `credits find --email lan@example.com` | Mọi khoản tiền của một đơn hay một người, ở mọi trạng thái |
| `credits grant --email lan@example.com --credits 80 --transaction <mã> --note "ly do"` | Cộng lượt và đóng khoản tiền đó. Bỏ `--transaction` thì là tặng lượt |
| `credits refund --transaction <mã> --note "ly do"` | Đánh dấu đã hoàn **cả khoản** và thu lại số lượt chưa dùng của nó. **Không chuyển tiền**: bạn tự chuyển trong ngân hàng |
| `credits dismiss --transaction <mã> --note "ly do"` | Đóng một khoản không liên quan hoặc báo nhầm. Với khoản **chuyển thừa**: đóng phần thừa sau khi bạn đã xử lý xong. Khách giữ số lượt đã nhận, báo cáo vẫn tính cả khoản là tiền vào, và sau đó vẫn `refund` được |
| `credits report --month 2026-12` | Tiền vào, lượt bán, lượt dùng, chi phí AI của tháng (bỏ `--month` là tháng này) |

`--note` là bắt buộc, chỉ mình bạn đọc. Lệnh từ chối thì không đổi gì và nói cần thêm gì: `--yes` (hơn 1000 lượt, hoặc khoản tiền đã cộng lượt rồi), `--again` (vừa tặng y hệt trong 10 phút), `--other-account` (cộng cho người khác người đặt đơn).

| Lý do trong email | Thường làm |
| :--- | :--- |
| Chuyển ít hơn giá gói | Hỏi khách. Cộng số lượt tương ứng, hoặc hoàn tiền. Khách chuyển **hai lần cho đủ một gói** thì chia số lượt cho cả hai khoản, ví dụ gói 80 lượt trả bằng 50.000đ và 9.000đ: `grant --credits 68` cho khoản đầu, `--credits 12` cho khoản sau. Đừng `dismiss` khoản sau, vì báo cáo sẽ không tính nó là tiền vào |
| Chuyển nhiều hơn giá gói | Lượt của gói đã cộng. Dễ nhất là cộng thêm lượt cho phần thừa: `grant --credits 6 --yes`. Nếu bạn chuyển trả riêng phần thừa, hoặc khách không cần gì thêm, thì `dismiss` và ghi số tiền đã trả vào `--note` (báo cáo không trừ phần này). Nếu khách muốn hủy cả đơn thì `refund`; đã trả riêng phần thừa trước đó thì chỉ chuyển **phần còn lại**: lệnh in ra ghi chú cũ để bạn trừ, và giữ nó cùng ghi chú mới |
| Không có mã đơn | Mở SePay xem ai chuyển, tìm người mua, rồi `grant`; không tìm được thì chuyển trả lại và `refund`; tiền không phải của EzCV thì `dismiss` |
| Đơn quá 30 ngày | `grant`, hoặc hoàn tiền rồi `refund` |
| Tài khoản đã bị xóa | Chuyển trả lại rồi `refund`. Khách đã có tài khoản mới thì `grant` cho tài khoản đó |
| Vào tài khoản ngân hàng khác của bạn | Tiền đã về thì `grant` |
| Có thể là khoản đã ghi | Xem sao kê: khách chuyển hai lần thì `grant`; chỉ một lần thì `dismiss` |
| Không đọc được | Mở giao dịch trong SePay rồi xử lý như trên |

**Một trường hợp không có email:** giao dịch mà thông báo đã bị mất, chỉ job đối soát thấy (khi có `SEPAY_API_TOKEN`), nhưng dữ liệu SePay trả về không đọc được. Nó không được lưu, không có trong `credits unmatched`, và chỉ hiện ra là **lần chạy maintenance bị lỗi**: Vercel báo job trả 500, log backend có dòng `listed transfers could not be read` kèm vị trí của nó trong danh sách của SePay và phần không đọc được. Lỗi lặp lại ở mỗi lần chạy trong 3 ngày rồi tự hết, nên đừng bỏ qua: tìm giao dịch đó trong SePay và cộng lượt bằng `grant`, không kèm `--transaction`.

### 6.14 Thử mua lượt ở máy bạn, không có tiền thật

`backend/scripts/sepay-notify` đóng vai SePay: nó gửi cho backend **trên chính máy bạn** một thông báo có chữ ký đúng. Nó từ chối mọi địa chỉ khác `localhost`, `127.0.0.1` và `::1`.

1. Trong `.env.local`, đặt giá trị tự nghĩ ra cho `SEPAY_WEBHOOK_SECRET`, `PAYMENT_BANK=MBBank`, `PAYMENT_ACCOUNT=0123456789`, `PAYMENT_HOLDER=NGUYEN VAN A`, `SUPPORT_EMAIL`, và `CRON_SECRET` nếu muốn chạy maintenance.
2. Việc bán chỉ mở khi có cả khóa AI, `EMAIL_DRIVER` và `EMAIL_FROM`. Khóa AI giả là đủ để mua (gọi AI thì sẽ lỗi, và lượt được trả lại). Nhưng khi đã đặt `EMAIL_DRIVER` thì email, kể cả mã xác nhận, được gửi thật chứ không in ra log nữa: hãy **xác nhận email của tài khoản thử trước**, rồi mới đặt các biến email.
3. Khởi động lại, bấm mua một gói, chép mã đơn trên trang, rồi:

```powershell
# PowerShell; trên Bash dùng: SEPAY_WEBHOOK_SECRET='...' PAYMENT_ACCOUNT='...' go run ...
cd backend
$env:SEPAY_WEBHOOK_SECRET = '<như trong .env.local>'; $env:PAYMENT_ACCOUNT = '0123456789'
go run ./scripts/sepay-notify --amount 25000 --content "EZCV7K2M9PQR chuyen tien"
```

Trang đơn đổi thành "Đã nhận 30 lượt" trong vài giây. Thử thêm: `--amount 20000` (thiếu), `30000` (thừa), `--content "tien an trua"` (không có mã), `--account 999` (tài khoản khác), hoặc gửi lại đúng thông báo cũ với `--id` và `--reference` của lần trước (không cộng nữa).

---

## 7. Cấu hình theo môi trường (`local` / `staging` / `production`)

| Môi trường | File env (gitignored) | Template | Database | Cách chạy |
| :--- | :--- | :--- | :--- | :--- |
| `local` | `.env.local` | `.env.local.example` | Postgres Docker (`ezcv-postgres`, port `127.0.0.1:5433`) | `docker compose --env-file .env.local --profile local-db up --build -d` |
| `staging` | `.env.staging` | `.env.staging.example` | Supabase project **riêng** | Vercel Preview (mục 6) hoặc `docker compose --env-file .env.staging up --build -d` |
| `production` | `.env.production` | `.env.production.example` | Supabase project production | Vercel Production (mục 6) hoặc `docker compose --env-file .env.production up --build -d` |

- Tên container thống nhất là `ezcv-postgres`, `ezcv-backend`, `ezcv-frontend`.
- `compose.yml` bắt buộc khai báo `APP_ENV`, `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_ORIGIN` thông qua `--env-file`.
- **Reverse proxy phía trước compose** (Caddy, nginx...; cần cho HTTPS). Người ngoài chỉ được vào qua proxy, và proxy trỏ tới `127.0.0.1:3000`. Cổng `8080` của backend chỉ mở cho chính máy đó; Next chuyển `/api/v1` và `/mcp` sang nó. Muốn hạn mức theo địa chỉ mạng (3 tài khoản mỗi ngày nhận lượt miễn phí, số lần đăng nhập...) tính riêng từng người, làm **đủ ba việc**:
  1. proxy **tự ghi đè** `X-Real-IP` bằng địa chỉ người gọi. nginx: `proxy_set_header X-Real-IP $remote_addr;`. Caddy: `header_up X-Real-IP {remote_host}`;
  2. proxy giữ nguyên `Host` (nginx: `proxy_set_header Host $host;`; Caddy tự làm);
  3. cổng `3000` không vào được từ ngoài: mặc định đã vậy, chỉ cần đừng đặt `FRONTEND_BIND_ADDRESS`. Rồi đặt `TRUST_PROXY_HEADERS=true`.

  Next chuyển nguyên `X-Real-IP` và `X-Forwarded-For` mà nó nhận được. Vì vậy đặt `true` mà thiếu một trong ba việc thì ai cũng tự khai được địa chỉ. Không có proxy thì để `false`: khi đó mọi người dùng chung một địa chỉ (của container Next), và cả trang chung một hạn mức.
- **Cổng `3000` của frontend** chỉ mở cho chính máy chạy compose (`http://localhost:3000`). Muốn máy khác vào thẳng, ví dụ thử bằng điện thoại trong mạng nhà, thì đặt `FRONTEND_BIND_ADDRESS=0.0.0.0` và **phải để `TRUST_PROXY_HEADERS=false`**, nếu không ai cũng tự khai được địa chỉ của mình. Docker mở cổng này vượt qua `ufw`.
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
