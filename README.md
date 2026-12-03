# PTIT EduCloud VOD — Hệ thống Phát Video Bài Giảng Theo Yêu Cầu (MinIO & HLS AES-128)

**Học phần:** Điện toán Đám mây — Học viện Công nghệ Bưu chính Viễn thông (PTIT)  
**Chủ đề 17:** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng Đám mây tương thích chuẩn AWS S3 (**MinIO Distributed Storage + Node.js + FFmpeg ABR HLS AES-128 + Nginx CDN/Load Balancer**).

---

## 1. Kiến trúc & Điểm nhấn Công nghệ

Hệ thống được thiết kế theo chuẩn **Cloud-Native S3-Compatible (Hybrid/Private Cloud)**, sử dụng trực tiếp bộ thư viện chính thức `@aws-sdk/client-s3` của AWS kết nối tới cụm **MinIO**:

- **Lưu trữ phân tán chịu lỗi (MinIO 4-Drive Erasure Coding):** Chia nhỏ dữ liệu & khối chẵn lẻ theo thuật toán Reed-Solomon, đi kèm **Bucket Versioning** và cụm **MinIO DR Backup** độc lập (`:9010`).
- **Upload trực tiếp không qua Backend (Direct-to-S3 Presigned PUT URL):** Trình duyệt Giảng viên đẩy file `.mp4` thẳng lên bucket `raw-videos` của MinIO, giải phóng hoàn toàn băng thông và RAM cho tầng API.
- **Xử lý Video bất đồng bộ (FFmpeg ABR Worker):** Tự động trích xuất ảnh bìa (`thumbnail.jpg`), chuyển mã sang đa độ phân giải **360p / 720p / 1080p** chuẩn HLS (`master.m3u8` + phân đoạn `.ts` 4 giây).
- **Bảo mật Bản quyền Bài giảng (HLS AES-128 + Envelope Encryption):**
  - Mỗi bài giảng được sinh một khóa `AES-128` (`16 bytes`) và `IV` riêng biệt.
  - Khóa dữ liệu được bọc mã hóa bằng `Master Key 256-bit` (`AES-256-GCM`) trước khi lưu vào CSDL (cơ chế tương tự AWS KMS).
  - Các phân đoạn `.ts` được mã hóa tĩnh nên dùng chung được bộ nhớ đệm CDN cho hàng trăm sinh viên, trong khi khóa giải mã chỉ cấp qua API `/api/videos/:id/key` khi có **JWT hợp lệ & đã ghi danh học phần**.
- **Điều phối lưu lượng & Tự động Khôi phục (Nginx Edge Gateway `:8080`):**
  - Cân bằng tải `least_conn` giữa 2 Backend Replicas (`api-node-1:4001` & `api-node-2:4002`).
  - Bộ nhớ đệm biên `proxy_cache` cho luồng HLS (`X-Cache-Status: MISS / HIT`).
  - Tự động chuyển hướng dự phòng (`upstream backup`) từ MinIO Chính (`:9000`) sang MinIO Backup (`:9010`) nếu cụm chính gặp sự cố.
  - Giới hạn tần suất truy cập (`limit_req_zone`) chống tấn công Brute-Force & DDoS lớp ứng dụng.

---

## 2. Yêu cầu Môi trường (Prerequisites)

### Đối với Cách 1 (Windows Native — Không cần Docker)

| Thành phần | Yêu cầu bắt buộc | Ghi chú |
| :--- | :--- | :--- |
| **Hệ điều hành** | Windows 10 / 11 (64-bit) | Hỗ trợ PowerShell 5.1+ hoặc PowerShell 7 |
| **Git** | Git CLI | Dùng để clone mã nguồn từ GitHub |
| **Node.js & npm** | **Node.js `>= 22.5.0`** (khuyến nghị **Node.js 22 LTS**) | **Bắt buộc** vì Backend sử dụng module tích hợp `node:sqlite` (`DatabaseSync`) |
| **FFmpeg & FFprobe** | Đã cài và thêm vào `PATH` | Dùng cho worker chuyển mã HLS AES-128, sinh video demo 1080p và chạy `verify:e2e` |
| **Kết nối Internet** | Cần ở lần chạy đầu tiên | Để `npm install` và script tự động tải `minio.exe`, `mc.exe`, `nginx-1.26.3` vào thư mục `.bin/` |
| **Cổng mạng cần trống** | `8080`, `5173`, `4001`, `4002`, `9000`, `9001`, `9010`, `9011` | Đảm bảo không có ứng dụng khác đang chiếm các cổng này |

Kiểm tra nhanh môi trường trên PowerShell (nếu chưa có FFmpeg có thể cài bằng `winget install Gyan.FFmpeg` rồi mở lại cửa sổ PowerShell mới):

```powershell
node -v
npm -v
ffmpeg -version
ffprobe -version
```

### Đối với Cách 2 (Docker Compose)

- **Docker Desktop** (Windows/macOS) hoặc **Docker Engine + Docker Compose v2** (Linux VPS).
- Kết nối Internet ở lần chạy đầu để pull image (`minio`, `mc`, `postgres`, `redis`, `nginx`, `node:22-alpine`) và build container.
- Các cổng mạng cần trống: `8080`, `9000`, `9001`, `9010`, `9011`, `5432`, `6379`.

---

## 3. Hướng dẫn Cài đặt & Khởi chạy Chi tiết

### Cách 1: Chạy trực tiếp trên Windows (Native — Khuyên dùng để demo)

#### Bước 1: Clone mã nguồn và di chuyển vào thư mục dự án

```powershell
git clone https://github.com/segg12345/PTIT-EduCloud-VOD.git
cd PTIT-EduCloud-VOD
```

#### Bước 2: Cài đặt thư viện & Build Backend + Frontend (Bắt buộc ở lần đầu)

Vì `node_modules/` và thư mục build `dist/` không được lưu trên Git, cần cài đặt và biên dịch cả 2 phần trước khi khởi chạy:

```powershell
# 1. Cài đặt và biên dịch Backend (TypeScript -> backend/dist)
cd backend
npm install
npm run build

# 2. Cài đặt và biên dịch Frontend (tạo frontend/dist để Nginx :8080 phục vụ)
cd ..\frontend
npm install
npm run build

# 3. Quay lại thư mục gốc
cd ..
```

#### Bước 3 (Tùy chọn): Cấu hình biến môi trường `backend/.env`

- Nếu chỉ chạy demo cục bộ với cấu hình mặc định, **có thể bỏ qua bước này** vì `backend/src/config/env.ts` đã đặt sẵn giá trị mặc định khớp với hạ tầng `start-infra-windows.ps1`.
- Nếu muốn bật **Google OAuth 2.0 SSO**, đổi khóa bảo mật (`JWT_SECRET`, `MASTER_KEY_SECRET`), hoặc trỏ sang AWS S3:

```powershell
Copy-Item backend\.env.example backend\.env
```

Sau đó mở `backend/.env` và điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Authorized Redirect URI mặc định: `http://localhost:8080/api/auth/google/callback`).

#### Bước 4: Khởi động toàn bộ hệ thống

Chọn **1 trong 3 cách** sau tại thư mục gốc `PTIT-EduCloud-VOD`:

```powershell
# Cách A: Chạy qua npm script
npm run start:all

# Cách B: Chạy trực tiếp PowerShell script
powershell -ExecutionPolicy Bypass -File .\start-all.ps1
```

- **Cách C (1-Click):** Nhấp đúp vào file `start.bat` trong File Explorer — script sẽ khởi động toàn bộ dịch vụ và tự mở trình duyệt tại `http://localhost:8080`.

> **Lưu ý lần chạy đầu:** `infra/scripts/start-infra-windows.ps1` sẽ tự động tải `minio.exe`, `mc.exe` và `nginx-1.26.3` vào `.bin/`, khởi tạo 4 ổ đĩa ảo MinIO Primary + MinIO Backup DR + các bucket/policy, tạo CSDL SQLite WAL tại `.data/db/educloud_vod.sqlite`, đồng thời seed sẵn 3 tài khoản mẫu và 2 khóa học (`INT14108`, `DAT14205`).

#### Bước 5: Kiểm tra hoạt động sau khi khởi chạy

1. Truy cập giao diện web chính qua Nginx Edge Gateway: **http://localhost:8080**  
   *(Hoặc http://localhost:5173 nếu muốn dùng Vite Dev Server hỗ trợ live-reload; Vite tự proxy `/api`, `/hls` và `/gateway-health` sang `:8080`).*
2. Kiểm tra Gateway & cân bằng tải giữa 2 Backend Replicas:
   - Mở `http://localhost:8080/gateway-health` → trả về trạng thái `UP`.
   - Mở `http://localhost:8080/api/health` và tải lại nhiều lần → thấy `instanceId` luân phiên giữa `api-node-1` (`:4001`) và `api-node-2` (`:4002`).
3. Chạy bộ kiểm thử tự động End-to-End (6 hạng mục: Gateway LB, JWT/RBAC, Direct-to-S3 Presigned PUT, FFmpeg ABR Worker, Nginx Cache MISS→HIT + giải mã AES-128 thực tế, Backup & DR Restore):

```powershell
npm run verify:e2e
```

#### Bước 6: Các lệnh vận hành & dừng hệ thống

```powershell
# Sao lưu đồng bộ thủ công bucket hls-videos & system-backups từ MinIO Chính (:9000) sang Backup DR (:9010)
npm run backup

# Nhập hàng loạt sinh viên từ file CSV (hỗ trợ >10.000 dòng; yêu cầu đã build backend/dist)
npm run import:users -- docs/sample_students_ptit.csv

# Nhập CSV kèm tự động ghi danh vào học phần theo mã/ID và cho phép đọc cột role
npm run import:users -- docs/sample_students_ptit.csv --course=INT14108 --allow-roles

# Dừng toàn bộ hệ thống (Node.js :4001/:4002/:5173, Nginx :8080, MinIO Primary/Backup)
npm run stop:all
# Hoặc chạy trực tiếp: powershell -ExecutionPolicy Bypass -File .\stop-all.ps1 (hoặc nhấp đúp stop.bat)
```

---

### Cách 2: Chạy trên Hạ tầng Container (Docker Compose Cloud)

Phù hợp khi triển khai trên Linux VPS, macOS hoặc Windows có cài sẵn **Docker Desktop**.

#### Bước 1: Clone mã nguồn & kiểm tra Docker

```bash
git clone https://github.com/segg12345/PTIT-EduCloud-VOD.git
cd PTIT-EduCloud-VOD
docker --version
docker compose version
```

#### Bước 2 (Tùy chọn): Kiểm tra cấu hình `.env.docker`

Kiểm tra hoặc chỉnh sửa các biến trong file `.env.docker` ở thư mục gốc (`MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BACKUP_USER`, `MINIO_BACKUP_PASSWORD`, `POSTGRES_*`, `JWT_SECRET`, `MASTER_KEY_SECRET`).

#### Bước 3: Build image & khởi động cụm container

```bash
cd infra
docker compose --env-file ../.env.docker up -d --build
```

#### Bước 4: Kiểm tra trạng thái & log khởi tạo

```bash
# Xem trạng thái các container
docker compose --env-file ../.env.docker ps

# Theo dõi log khởi tạo bucket và dịch vụ backend/worker
docker compose --env-file ../.env.docker logs -f minio-init api-1 api-2 transcoder-worker
```

Đợi container `minio-init` in ra `MinIO Cluster & DR Buckets initialized successfully!` và kết thúc với mã `0`.

#### Bước 5: Truy cập dịch vụ

- Mở trình duyệt tại **http://localhost:8080** *(ở chế độ Docker, frontend được Nginx phục vụ trực tiếp qua `:8080`, không chạy Vite Dev Server `:5173`)*.

#### Bước 6: Dừng hoặc xóa sạch dữ liệu container

```bash
# Dừng các container (giữ lại dữ liệu volume)
docker compose --env-file ../.env.docker down

# Dừng và xóa toàn bộ volume dữ liệu (MinIO, PostgreSQL, Redis, Cache) để khởi tạo lại từ đầu
docker compose --env-file ../.env.docker down -v
```

---

## 4. Bảng Cổng Dịch vụ & Tài khoản Demo

| Dịch vụ | Địa chỉ Truy cập | Thông tin / Ghi chú |
| :--- | :--- | :--- |
| **Website Chính (Nginx Edge Gateway)** | http://localhost:8080 | Khuyên dùng — chạy qua Load Balancer & Edge Cache |
| **Website (Vite Dev Server)** | http://localhost:5173 | Chỉ có ở chế độ Windows Native; tự proxy `/api` & `/hls` qua `:8080` |
| **Backend API Replicas** | http://localhost:4001 / `:4002` | `api-node-1` (kèm FFmpeg Worker trên Windows) & `api-node-2` |
| **MinIO Primary Web Console** | http://localhost:9001 | `minioadmin` / `MinioCloud@2026!` *(S3 API tại `:9000`)* |
| **MinIO Backup DR Web Console** | http://localhost:9011 | `backupadmin` / `BackupCloud@2026!` *(S3 API tại `:9010`)* |

### Tài khoản khởi tạo sẵn trong CSDL

- **Sinh viên PTIT:** `sinhvien@ptit.edu.vn` / `Student@123` *(Xem khóa học, nhận khóa giải mã HLS AES-128, lưu tiến độ xem)*
- **Giảng viên:** `giangvien@ptit.edu.vn` / `Teacher@123` *(Tạo khóa học, upload MP4 trực tiếp lên MinIO, sinh bài giảng 1080p mẫu)*
- **Quản trị Cloud Ops:** `admin@ptit.edu.vn` / `Admin@123` *(Giám sát cụm MinIO, kiểm thử Load Balancing, Sao lưu & Khôi phục thảm họa DR)*

> Ngoài 3 tài khoản mẫu trên, người dùng có thể **tự đăng ký tài khoản Sinh viên mới** trên màn hình đăng nhập, hoặc đăng nhập bằng **Google OAuth 2.0 SSO** (sau khi cấu hình `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong `backend/.env`).

---

## 5. Chuyển đổi sang AWS S3 thực tế (Hybrid / Multi-Cloud)

Nhờ thiết kế tương thích chuẩn S3 API, để chuyển hệ thống từ MinIO sang **Amazon S3**, chỉ cần cập nhật `backend/.env` mà không phải sửa bất kỳ dòng code nghiệp vụ nào:

```env
S3_REGION=ap-southeast-1
S3_ENDPOINT=https://s3.ap-southeast-1.amazonaws.com
S3_PUBLIC_ENDPOINT=https://s3.ap-southeast-1.amazonaws.com
S3_ACCESS_KEY=<AWS_ACCESS_KEY_ID>
S3_SECRET_KEY=<AWS_SECRET_ACCESS_KEY>
```

---

## 6. Khắc phục Sự cố Thường gặp (Troubleshooting)

- **Lỗi `Cannot find module 'node:sqlite'`:** Phiên bản Node.js quá cũ. Kiểm tra `node -v` và nâng cấp lên **Node.js `>= 22.5.0`** (khuyến nghị Node.js 22 LTS).
- **Mở `http://localhost:8080` báo lỗi `404 Not Found` hoặc `500` ở chế độ Windows Native:** Chưa build giao diện Frontend. Chạy `cd frontend && npm run build`, sau đó tải lại trang (hoặc chạy `npm run stop:all` rồi `npm run start:all`).
- **Chuyển mã video báo `FAILED` hoặc `npm run verify:e2e` báo `spawn ffmpeg ENOENT`:** Máy chưa cài `ffmpeg` / `ffprobe` hoặc chưa nằm trong `PATH`. Cài đặt FFmpeg, mở lại terminal mới để nhận `PATH` và kiểm tra bằng `ffmpeg -version`.
- **PowerShell chặn chạy file `.ps1` (`ExecutionPolicy`):** Dùng `powershell -ExecutionPolicy Bypass -File .\start-all.ps1`, `npm run start:all`, hoặc nhấp đúp `start.bat`.
- **Lỗi xung đột cổng (`8080`, `9000`, `4001`, `4002`, `5173`):** Có tiến trình cũ chưa tắt hoặc ứng dụng khác đang dùng cổng. Chạy `npm run stop:all` trước khi khởi động lại.
- **Lỗi tải nhị phân MinIO/Nginx trong lần chạy đầu:** Chạy riêng script cài nhị phân để xem chi tiết lỗi mạng:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\infra\scripts\setup-windows-binaries.ps1
  ```
- **Vị trí xem nhật ký lỗi (Logs) ở chế độ Windows Native:**
  - Backend / Frontend / MinIO logs: `.logs/` (`api-node-1.err.log`, `api-node-2.err.log`, `frontend.err.log`, `minio-primary.err.log`, `minio-backup.err.log`)
  - Nginx logs: `.bin/nginx/logs/error.log`

---

## 7. Tài liệu Kỹ thuật Liên quan

- Kiến trúc chi tiết & Workflow toàn hệ thống: [`docs/WORKFLOW_HOAT_DONG_HE_THONG.md`](docs/WORKFLOW_HOAT_DONG_HE_THONG.md)
- Đánh giá đáp ứng chuẩn đầu ra học phần: [`docs/DANH_GIA_DAP_UNG_CLO1_CLO2.md`](docs/DANH_GIA_DAP_UNG_CLO1_CLO2.md)
- File CSV mẫu nhập danh sách sinh viên: [`docs/sample_students_ptit.csv`](docs/sample_students_ptit.csv)
