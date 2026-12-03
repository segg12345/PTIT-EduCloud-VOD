# PTIT EduCloud VOD — Tài Liệu Kiến Trúc & Workflow Hoạt Động Toàn Hệ Thống

> **Học phần:** Điện toán Đám mây — Học viện Công nghệ Bưu chính Viễn thông (PTIT)  
> **Mô hình:** Hệ thống phát video bài giảng theo yêu cầu (Video-on-Demand) trên nền tảng Đám mây tương thích chuẩn AWS S3 (**MinIO Distributed Storage + Node.js + FFmpeg ABR HLS AES-128 + Nginx Edge CDN/Load Balancer**).

---

## Mục Lục

1. [Tổng quan Bản chất & Kiến trúc Hệ thống](#1-tổng-quan-bản-chất--kiến-trúc-hệ-thống)
2. [Bản đồ Dịch vụ, Cổng mạng & Phân quyền Bucket](#2-bản-đồ-dịch-vụ-cổng-mạng--phân-quyền-bucket)
3. [Workflow 1: Khởi chạy, Khởi tạo Hạ tầng & Dừng Hệ thống](#3-workflow-1-khởi-chạy-khởi-tạo-hạ-tầng--dừng-hệ-thống)
4. [Workflow 2: Xác thực (Local Bcrypt + Google OAuth 2.0 Stateless) & Phân quyền RBAC](#4-workflow-2-xác-thực-local-bcrypt--google-oauth-20-stateless--phân-quyền-rbac)
5. [Workflow 3: Tải Video Trực tiếp (Direct-to-S3) & Chuyển mã FFmpeg ABR + Mã hóa AES-128](#5-workflow-3-tải-video-trực-tiếp-direct-to-s3--chuyển-mã-ffmpeg-abr--mã-hóa-aes-128)
6. [Workflow 4: Phát Video Bảo mật HLS AES-128, CDN Edge Cache & Tự động Failover](#6-workflow-4-phát-video-bảo-mật-hls-aes-128-cdn-edge-cache--tự-động-failover)
7. [Workflow 5: Điều phối Lưu lượng & Bảo mật Tầng Edge (Nginx Gateway)](#7-workflow-5-điều-phối-lưu-lượng--bảo-mật-tầng-edge-nginx-gateway)
8. [Workflow 6: Quản trị Cloud Ops, Sao lưu (Backup), Khôi phục Thảm họa (DR) & Nhập CSV](#8-workflow-6-quản-trị-cloud-ops-sao-lưu-backup-khôi-phục-thảm-họa-dr--nhập-csv)
9. [Mô hình Cơ sở dữ liệu (SQLite WAL ER Diagram)](#9-mô-hình-cơ-sở-dữ-liệu-sqlite-wal-er-diagram)
10. [Workflow 7: Kiểm thử Tự động End-to-End & Di chuyển Multi-Cloud](#10-workflow-7-kiểm-thử-tự-động-end-to-end--di-chuyển-multi-cloud)

---

## 1. Tổng quan Bản chất & Kiến trúc Hệ thống

**PTIT EduCloud VOD** được thiết kế theo nguyên tắc **tách biệt hoàn toàn luồng điều khiển (Control Plane) và luồng dữ liệu nặng (Data Plane)**:

- **Control Plane (Node.js + SQLite WAL):** Chỉ xử lý các tác vụ nhẹ như đăng nhập, phân quyền RBAC, quản lý khóa học/bài giảng, ký Presigned URL, cấp khóa giải mã AES-128 (16 bytes), lưu tiến độ học tập và ghi nhật ký kiểm toán.
- **Data Plane (MinIO Object Storage + Nginx Edge Cache):** Gánh toàn bộ lưu lượng video nặng. File `.mp4` gốc đẩy **trực tiếp từ trình duyệt lên MinIO** (không đi qua Backend/Nginx), còn các phân đoạn video `.ts` khi phát ra được **Nginx lưu đệm (Edge Cache)** ở tầng biên.

```mermaid
flowchart TB
    Client["Trinh duyet Web (React + hls.js)"]

    subgraph Edge["Tang Bien & Dieu Phoi Luu Luong"]
        Vite["Vite Dev Server :5173 (Proxy /api, /hls)"]
        Nginx["Nginx Edge Gateway :8080\nRate Limit + least_conn LB + HLS Proxy Cache"]
        CacheDisk["Disk Cache (.data/nginx-cache)"]
    end

    subgraph App["Tang Ung Dung (Control Plane)"]
        API1["Backend Replica 1\napi-node-1 :4001\n(Embedded FFmpeg Worker)"]
        API2["Backend Replica 2\napi-node-2 :4002"]
        Worker["FFmpeg ABR Transcoder\n(Container doc lap trong Docker)"]
    end

    subgraph Data["Tang Du Lieu & Luu Tru Phan Tan (Data Plane)"]
        SQLite["SQLite WAL Database\n(.data/db/educloud_vod.sqlite)"]
        MinIO1["MinIO Primary Cluster :9000 / :9001\n(4-Drive Erasure Coding Reed-Solomon)"]
        MinIO2["MinIO Backup DR Node :9010 / :9011\n(Disaster Recovery Replica)"]
    end

    Google["Google OAuth 2.0 / OIDC"]

    Client -->|"HTTP / Web UI"| Vite
    Client -->|"HTTP / API / HLS"| Nginx
    Vite -->|"Proxy"| Nginx
    Client -.->|"Direct S3 Presigned PUT (Bo qua Backend & Nginx)"| MinIO1
    Client <-->|"OAuth Redirect"| Google

    Nginx -->|"least_conn (/api/*)"| API1
    Nginx -->|"least_conn (/api/*)"| API2
    Nginx <-->|"MISS / HIT"| CacheDisk
    Nginx -->|"Primary /hls -> /hls-videos"| MinIO1
    Nginx -.->|"Auto-Failover (backup)"| MinIO2

    API1 <--> SQLite
    API2 <--> SQLite
    Worker <--> SQLite
    API1 <-->|"AWS SDK v3"| MinIO1
    API2 <-->|"AWS SDK v3"| MinIO1
    Worker <-->|"Download raw / Upload HLS"| MinIO1
    Worker -.->|"Auto-Mirror HLS"| MinIO2
    API1 -.->|"Backup / DR Restore"| MinIO2
    API1 <-->|"Token & UserInfo"| Google
```

---

## 2. Bản đồ Dịch vụ, Cổng mạng & Phân quyền Bucket

### 2.1. Các tiến trình & dịch vụ

| Thành phần | Cổng | Mã nguồn / Cấu hình chính | Vai trò cốt lõi |
| :--- | :--- | :--- | :--- |
| **Nginx Edge Gateway** | `:8080` | [`infra/nginx/nginx.win.template.conf`](../infra/nginx/nginx.win.template.conf), [`infra/nginx/nginx.docker.conf`](../infra/nginx/nginx.docker.conf) | Reverse Proxy, Rate Limiting, Load Balancer (`least_conn`), Edge Cache cho `/hls/`, Auto-Failover sang MinIO Backup |
| **Frontend React SPA** | `:5173` (dev) / `:8080` | [`frontend/src/App.tsx`](../frontend/src/App.tsx), [`frontend/vite.config.ts`](../frontend/vite.config.ts) | 4 không gian làm việc: Catalog, Learning Room, Instructor Studio, Cloud Ops |
| **Backend API Replica 1** | `:4001` | [`backend/src/server.ts`](../backend/src/server.ts) | REST API, Key Delivery Server, chạy kèm Embedded FFmpeg Worker (ở chế độ Windows) |
| **Backend API Replica 2** | `:4002` | [`backend/src/server.ts`](../backend/src/server.ts) | Replica song song phục vụ cân bằng tải (`ENABLE_EMBEDDED_WORKER=false`) |
| **Standalone Worker** | *(nội bộ)* | [`backend/src/worker-entry.ts`](../backend/src/worker-entry.ts), [`backend/src/worker/transcoder.worker.ts`](../backend/src/worker/transcoder.worker.ts) | Dịch vụ chuyển mã độc lập chạy container riêng trong [`infra/docker-compose.yml`](../infra/docker-compose.yml) |
| **MinIO Primary Cluster** | `:9000` (S3) / `:9001` (UI) | [`infra/scripts/start-infra-windows.ps1`](../infra/scripts/start-infra-windows.ps1) | Lưu trữ đối tượng 4 ổ đĩa ảo Erasure Coding (hoặc 4 node x 2 ổ = 8 ổ trong Docker) |
| **MinIO Backup DR Node** | `:9010` (S3) / `:9011` (UI) | [`infra/scripts/start-infra-windows.ps1`](../infra/scripts/start-infra-windows.ps1) | Cụm sao lưu dự phòng độc lập, tự động nhận traffic khi cụm chính gặp sự cố |
| **SQLite WAL Metadata DB** | *(file nội bộ)* | [`backend/src/db/database.ts`](../backend/src/db/database.ts) | Lưu users, courses, lessons, videos, khóa AES đã bọc, enrollments, watch progress, system events |

### 2.2. Cấu trúc & chính sách bảo mật các Bucket S3/MinIO

| Bucket MinIO | Vị trí | Versioning | Access Policy | Nội dung lưu trữ |
| :--- | :--- | :---: | :--- | :--- |
| `raw-videos` | Primary (`:9000`) | Tắt | **Private (`none`)** | Video gốc (`.mp4`, `.mov`, `.mkv`...) do Giảng viên upload qua Presigned PUT URL |
| `hls-videos` | Primary + Backup | **Bật** (Primary) | **Public Download (`download`)** | `master.m3u8`, `360p/720p/1080p/index.m3u8`, các phân đoạn `seg_XXX.ts` **đã mã hóa AES-128** và `thumbnail.jpg` |
| `system-backups` | Primary + Backup | **Bật** (Primary) | **Private (`none`)** | Bản chụp nóng SQLite (`db-snapshots/educloud-db-<timestamp>.sqlite`) |

### 2.3. Hai chế độ triển khai (Windows Native vs Docker Compose)

- **Windows Native ([`start-all.ps1`](../start-all.ps1)):** Chạy nhị phân `minio.exe`, `mc.exe`, `nginx.exe` trong `.bin/`, 2 tiến trình Node (`api-node-1` bật `ENABLE_EMBEDDED_WORKER=true`, `api-node-2` tắt worker), Vite `:5173`, dùng chung tệp SQLite `.data/db/educloud_vod.sqlite` ở chế độ WAL.
- **Docker Compose ([`infra/docker-compose.yml`](../infra/docker-compose.yml)):** Chạy cụm 4 node MinIO (`minio1..4`, mỗi node 2 ổ đĩa), container `minio-init` khởi tạo bucket/policy, tách riêng container `transcoder-worker` chạy `dist/worker-entry.js` (`api-1` và `api-2` đều tắt embedded worker), chia sẻ volume `shared-db`, và cấu hình sẵn `postgres` + `redis` cho hạ tầng mở rộng.

---

## 3. Workflow 1: Khởi chạy, Khởi tạo Hạ tầng & Dừng Hệ thống

Khi người dùng chạy `powershell -ExecutionPolicy Bypass -File .\start-all.ps1` (hoặc `npm run start:all`):

1. **Khởi động tầng hạ tầng ([`infra/scripts/start-infra-windows.ps1`](../infra/scripts/start-infra-windows.ps1)):**
   - Kiểm tra `.bin/minio.exe`, `.bin/mc.exe`, `.bin/nginx/nginx.exe`. Nếu thiếu sẽ tự chạy `setup-windows-binaries.ps1`.
   - Khởi chạy **MinIO Primary** với 4 ổ đĩa ảo `.data/minio-primary/disk1..disk4` trên `127.0.0.1:9000` (Console `:9001`), bật **Reed-Solomon Erasure Coding** và `MINIO_API_CORS_ALLOW_ORIGIN="*"` (để trình duyệt PUT trực tiếp).
   - Khởi chạy **MinIO Backup DR** tại `.data/minio-backup` trên `127.0.0.1:9010` (Console `:9011`).
   - Đợi mở cổng `9000` & `9010`, dùng `mc.exe` gán alias `primary` và `drbackup`, tạo các bucket, bật **Bucket Versioning** cho `hls-videos` & `system-backups`, khóa `none` cho `raw-videos` & `system-backups`, mở `download` cho `hls-videos`.
   - Render template `infra/nginx/nginx.win.template.conf` (điền `__CACHE_DIR__`, `__FRONTEND_DIST__`) ra `.bin/nginx/conf/nginx.conf`, rồi khởi chạy/reload **Nginx Edge Gateway (`:8080`)**.
2. **Biên dịch & khởi chạy 2 Backend Replicas ([`start-all.ps1`](../start-all.ps1)):**
   - Tự động chạy `npm run build` nếu chưa có `backend/dist/server.js`.
   - Bật `api-node-1` (`PORT=4001`, `INSTANCE_ID=api-node-1`, `ENABLE_EMBEDDED_WORKER=true`).
   - Bật `api-node-2` (`PORT=4002`, `INSTANCE_ID=api-node-2`, `ENABLE_EMBEDDED_WORKER=false`).
3. **Bootstrap trong mỗi Backend ([`backend/src/server.ts`](../backend/src/server.ts)):**
   - `initDatabase()` ([`backend/src/db/database.ts`](../backend/src/db/database.ts)): Bật `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`, `busy_timeout = 5000`; tạo 7 bảng; tự nâng cấp cột `auth_provider` và `avatar_url`; nếu bảng `users` trống sẽ seed 3 tài khoản mẫu (`admin@ptit.edu.vn`, `giangvien@ptit.edu.vn`, `sinhvien@ptit.edu.vn` với bcrypt 10 rounds), 2 học phần (`INT14108`, `DAT14205`), ghi danh sẵn sinh viên mẫu vào `INT14108`, và ghi sự kiện `SYSTEM_INIT`.
   - `ensureBucketsExist()` ([`backend/src/services/s3.service.ts`](../backend/src/services/s3.service.ts)): Đảm bảo bucket tồn tại qua `@aws-sdk/client-s3`.
   - Gắn header `X-Instance-Id` trên mọi response; `api-node-1` khởi chạy `startTranscodeWorkerLoop(2500)`.
4. **Khởi chạy Frontend:**
   - Chạy Vite Dev Server trên `:5173`. Mọi request `/api`, `/hls`, `/gateway-health` đều được [`frontend/vite.config.ts`](../frontend/vite.config.ts) proxy sang `http://127.0.0.1:8080` để chạy thật qua Nginx Load Balancer & Edge Cache.
5. **Dừng toàn bộ hệ thống ([`stop-all.ps1`](../stop-all.ps1)):**
   - Dừng các tiến trình đang mở cổng `4001`, `4002`, `5173`, sau đó gọi `stop-infra-windows.ps1` để tắt Nginx và MinIO.

---

## 4. Workflow 2: Xác thực (Local Bcrypt + Google OAuth 2.0 Stateless) & Phân quyền RBAC

Hệ thống sử dụng cơ chế phiên **Stateless JWT (hạn 24 giờ)** lưu ở `localStorage` (`educloud_vod_token`) tại [`frontend/src/api/client.ts`](../frontend/src/api/client.ts).

```mermaid
sequenceDiagram
    autonumber
    actor User as Nguoi dung
    participant FE as React Frontend (App / AuthModal)
    participant Nginx as Nginx Gateway (:8080)
    participant API as Backend Replica (api-1 / api-2)
    participant Google as Google OAuth 2.0 / OIDC
    participant DB as SQLite WAL

    rect rgb(30, 41, 59)
        Note over User,DB: Luong A: Dang nhap / Dang ky Local (Email + Password)
        User->>FE: Nhap email + mat khau
        FE->>Nginx: POST /api/auth/login (hoac /register)
        Nginx->>Nginx: Kiem tra limit_req zone=auth_limit (chong Brute-Force)
        Nginx->>API: Forward theo least_conn
        API->>DB: Truy van user (hoac INSERT role='STUDENT')
        API->>API: bcrypt.compareSync() / bcrypt.hashSync(10)
        API->>API: Ky JWT (HS256, expiresIn: 24h)
        API-->>FE: 200 OK { token, user } + X-Instance-Id
        FE->>FE: Luu localStorage + cap nhat state user
    end

    rect rgb(30, 58, 95)
        Note over User,DB: Luong B: Google OAuth 2.0 Stateless SSO (An toan sau Load Balancer)
        User->>FE: Nhan "Tiep tuc voi Google"
        FE->>Nginx: Redirect GET /api/auth/google/start?returnOrigin=...
        Nginx->>API: Forward den Replica bat ky
        API->>API: Sanitize returnOrigin (whitelist 8080/5173)
        API->>API: Tao state = base64url({ts, nonce, origin}).HMAC_SHA256(jwtSecret)
        API-->>User: 302 Redirect -> accounts.google.com/o/oauth2/v2/auth
        User->>Google: Chon tai khoan & Dong y (scope: openid email profile)
        Google-->>Nginx: 302 Callback GET /api/auth/google/callback?code=...&state=...
        Nginx->>API: Forward den Replica bat ky (khong can sticky session)
        API->>API: Xac minh chu ky HMAC-SHA256 & TTL <= 10 phut cua state
        API->>Google: POST oauth2.googleapis.com/token (doi code -> access_token)
        API->>Google: GET openidconnect.googleapis.com/v1/userinfo
        API->>API: Kiem tra email_verified !== false
        API->>DB: Tim user theo email; neu chua co -> INSERT role='STUDENT', auth_provider='GOOGLE'
        API->>API: Ky JWT 24h
        API-->>FE: 302 Redirect -> targetOrigin/?oauth_token=<JWT>
        FE->>FE: history.replaceState() xoa token khoi thanh URL
        FE->>API: GET /api/auth/me (Authorization: Bearer <JWT>)
        API-->>FE: 200 OK { user }
        FE->>FE: saveAuthSession() & mo giao dien
    end
```

### Ma trận phân quyền RBAC ([`backend/src/middlewares/auth.middleware.ts`](../backend/src/middlewares/auth.middleware.ts))

- `authenticate`: Đọc JWT từ `Authorization: Bearer <token>` (hoặc `?token=`), trả `401` nếu thiếu hoặc hết hạn.
- `optionalAuth`: Đọc JWT nếu có (dùng cho trang xem danh mục khóa học công khai).
- `requireRole(...roles)`: Kiểm tra `req.user.role`, trả `403` nếu không đủ quyền.

| Nhóm API / Chức năng | Khách | `STUDENT` | `INSTRUCTOR` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| Xem danh mục học phần (`GET /api/courses`) | Có | Có | Có | Có |
| Ghi danh học phần (`POST /api/courses/:id/enroll`) | `401` | Có | Có | Có |
| Lấy khóa giải mã AES-128 (`GET /api/videos/:id/key`) | `401` | Khi **đã ghi danh** hoặc **Free Preview** | Toàn quyền | Toàn quyền |
| Lưu tiến độ xem (`POST /api/videos/:id/progress`) | `401` | Có | Có | Có |
| Tạo khóa học/bài giảng, upload MP4, sinh video demo 1080p | `401` | `403` | Có | Có |
| Import CSV sinh viên (`/api/courses/import-students`) | `401` | `403` | Có *(khóa cứng `STUDENT`)* | Có |
| Cloud Ops, Backup/DR, đổi Role RBAC, Import CSV đa vai trò (`/api/admin/*`) | `401` | `403` | `403` | **Toàn quyền** |

---

## 5. Workflow 3: Tải Video Trực tiếp (Direct-to-S3) & Chuyển mã FFmpeg ABR + Mã hóa AES-128

### 5.1. Vòng đời trạng thái Video (State Machine)

```mermaid
stateDiagram-v2
    [*] --> UPLOADING: POST /api/videos/init-upload (0%)
    [*] --> QUEUED: POST /api/videos/generate-demo (2%)
    UPLOADING --> QUEUED: POST /api/videos/:id/complete-upload (1%)
    QUEUED --> PROCESSING: Worker atomic claim via BEGIN IMMEDIATE (2%)
    PROCESSING --> PROCESSING: Download 18% -> Thumb 28% -> FFmpeg ABR 30-78% -> Upload S3 85%
    PROCESSING --> READY: Luu AES Wrapped Key + Metadata (100%)
    PROCESSING --> FAILED: Loi FFmpeg / S3 (luu error_message)
    READY --> [*]
    FAILED --> [*]
```

### 5.2. Trình tự Upload & Transcoding

```mermaid
sequenceDiagram
    autonumber
    actor GV as Giang vien (InstructorStudio)
    participant API as Backend API (/api/videos)
    participant DB as SQLite WAL
    participant MinIO1 as MinIO Primary (:9000)
    participant Worker as FFmpeg Transcoder Worker
    participant MinIO2 as MinIO Backup DR (:9010)

    Note over GV,MinIO1: Giai doan A: Direct-to-S3 Upload (0% bang thong qua Backend)
    GV->>API: POST /api/videos/init-upload {title, filename, size, courseId}
    API->>DB: INSERT videos (status='UPLOADING') + INSERT lessons (sort_order = MAX+1)
    API->>API: publicSignerS3 ky AWS SigV4 Presigned PUT URL (TTL 900s, Host localhost:9000)
    API-->>GV: 201 { videoId, lessonId, uploadUrl, rawBucket, rawKey }

    GV->>MinIO1: XHR PUT <uploadUrl> (File MP4 nhi phan truc tiep)
    Note right of GV: Cap nhat % tien do qua xhr.upload.onprogress
    MinIO1-->>GV: 200 OK (Luu vao raw-videos/uploads/<videoId>/<safeName>)

    GV->>API: POST /api/videos/:id/complete-upload
    API->>DB: UPDATE videos SET status='QUEUED', progress_percent=1
    API-->>GV: 200 { status: 'QUEUED' }

    Note over DB,MinIO2: Giai doan B: Worker Polling & Chuyen ma ABR + Ma hoa AES-128
    loop Moi 2500ms (hoac 2000ms o Standalone Worker)
        Worker->>DB: BEGIN IMMEDIATE -> SELECT id WHERE status='QUEUED' LIMIT 1
        Worker->>DB: UPDATE status='PROCESSING', progress_percent=2 -> COMMIT
    end

    Worker->>MinIO1: GetObject (raw-videos/...) -> .tmp/transcode/<videoId>/source.mp4 (18%)
    Worker->>Worker: ffprobe doc width, height, duration, hasAudio
    Worker->>Worker: ffmpeg trich xuat thumbnail.jpg (960px width) (28%)
    Worker->>Worker: Sinh Data Key AES-128 (16B) + IV (16B), boc bang Master Key AES-256-GCM
    Worker->>Worker: Ghi tam enc.key + enc.keyinfo (URI=/api/videos/<id>/key, LF)

    loop Tung muc ABR: 360p, 720p, (va 1080p neu height >= 1000)
        Worker->>Worker: ffmpeg libx264/aac -> cat segment 4s (.ts) + ma hoa AES-128-CBC (30%..78%)
    end
    Worker->>Worker: Tao master.m3u8 ket noi cac variant playlist

    Worker->>MinIO1: Upload toan bo hls_out/ -> hls-videos/<videoId>/... (85%)
    opt AUTO_MIRROR_TO_BACKUP = true
        Worker->>MinIO2: Replicate toan bo hls-videos/<videoId>/ sang Node DR (:9010)
    end
    Worker->>DB: UPDATE status='READY', progress=100, aes_key_wrapped, aes_iv_hex, resolutions_json
    Worker->>Worker: finally: rmSync(workDir) xoa sach source.mp4 va enc.key dang ro!
```

### 5.3. Chi tiết kỹ thuật trong Pipeline ([`backend/src/worker/transcoder.worker.ts`](../backend/src/worker/transcoder.worker.ts))

1. **Chống tranh chấp Worker:** Cờ `isPolling` + giao dịch SQLite `BEGIN IMMEDIATE ... COMMIT` đảm bảo mỗi job `QUEUED` chỉ bị 1 worker duy nhất nhận xử lý.
2. **Envelope Encryption ([`backend/src/utils/crypto.ts`](../backend/src/utils/crypto.ts)):**
   - Mỗi bài giảng sinh ngẫu nhiên 1 khóa dữ liệu `rawKey` (`16 bytes` = 128-bit) + `hlsIvHex` (`16 bytes`).
   - `rawKey` được bọc mã hóa bằng `MASTER_KEY_SECRET` (256-bit) theo chuẩn **AES-256-GCM** kèm `12-byte IV` và `AuthTag`, lưu chuỗi `ivHex:tagHex:cipherHex` vào cột `aes_key_wrapped`.
   - Tệp `enc.key` trên đĩa chỉ tồn tại tạm trong lúc FFmpeg chạy và bị xóa sạch trong khối `finally`.
3. **Cấu hình Adaptive Bitrate (ABR):**

| Profile | Độ phân giải | Video Bitrate | Maxrate | Bufsize | Bandwidth (Master m3u8) | Điều kiện sinh |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **360p** | `640x360` | `750k` | `850k` | `1500k` | `890000` | Luôn tạo |
| **720p** | `1280x720` | `2200k` | `2500k` | `4400k` | `2650000` | Luôn tạo |
| **1080p** | `1920x1080` | `4200k` | `4600k` | `8400k` | `4850000` | Khi nguồn `height >= 1000` |

   - Thông số FFmpeg: `libx264`, `-preset veryfast`, `-profile:v main`, `-crf 22`, GOP cố định `-g 48 -keyint_min 48 -sc_threshold 0`, audio `aac 44100Hz 128k` (tự chèn `anullsrc` nếu video quay màn hình không có tiếng), phân đoạn `-hls_time 4`, `-hls_playlist_type vod`, `-hls_flags independent_segments`, `-hls_key_info_file`.
   - Trên giao diện [`InstructorStudio.tsx`](../frontend/src/components/InstructorStudio.tsx), bảng hàng đợi tự động poll `GET /api/videos` mỗi **2.5 giây** để cập nhật thanh phần trăm.
4. **Luồng tạo Video Kiểm chuẩn 1-Click (`POST /api/videos/generate-demo`):**
   - Trong [`videos.routes.ts`](../backend/src/routes/videos.routes.ts), server tự chạy `ffmpeg` tổng hợp video 16 giây `testsrc2=1920x1080@24fps` + sóng âm `sine=528Hz`, upload lên `raw-videos` và đưa vào hàng đợi `QUEUED`.

---

## 6. Workflow 4: Phát Video Bảo mật HLS AES-128, CDN Edge Cache & Tự động Failover

Điểm mấu chốt của thiết kế này là **tách dữ liệu video đã mã hóa khỏi khóa giải mã**: các mảnh `.ts` là bản mã tĩnh (AES-128-CBC) nên **dùng chung được CDN Edge Cache** cho hàng trăm sinh viên, trong khi khóa 16-byte chỉ cấp riêng cho sinh viên có JWT hợp lệ và đã ghi danh học phần.

```mermaid
sequenceDiagram
    autonumber
    actor SV as Sinh vien (CourseLearningRoom / HlsEncryptedPlayer)
    participant Nginx as Nginx Edge Gateway (:8080)
    participant Cache as Nginx Disk Cache (hls_cache)
    participant MinIO1 as MinIO Primary (:9000)
    participant MinIO2 as MinIO Backup DR (:9010)
    participant API as Backend Key Server (api-1 / api-2)
    participant DB as SQLite WAL

    SV->>Nginx: GET /api/courses/:id (Bearer JWT)
    Nginx->>API: Forward (least_conn)
    API->>DB: Kiem tra enrollments + watch_progress + lessons/videos
    API-->>SV: Danh sach bai hoc (hlsUrl = /hls/<videoId>/master.m3u8 neu hop le)

    Note over SV,MinIO2: Buoc 1: Tai Master & Variant Playlist qua Edge Cache
    SV->>Nginx: GET /hls/<videoId>/master.m3u8
    Nginx->>Nginx: rewrite /hls/(.*) -> /hls-videos/$1
    Nginx->>MinIO1: Proxy GET /hls-videos/<videoId>/master.m3u8
    MinIO1-->>Nginx: 200 OK (#EXT-X-STREAM-INF: 360p, 720p, 1080p)
    Nginx-->>SV: 200 OK (X-Cache-Status: MISS/HIT, X-Storage-Node)

    SV->>Nginx: GET /hls/<videoId>/720p/index.m3u8
    Nginx-->>SV: 200 OK (#EXT-X-KEY:METHOD=AES-128,URI="/api/videos/<id>/key",IV=0x...)

    Note over SV,DB: Buoc 2: Xin Khoa Giai Ma AES-128 (Key Delivery Server)
    SV->>Nginx: GET /api/videos/<id>/key + Authorization: Bearer <JWT> (tu hls.js xhrSetup)
    Nginx->>Nginx: Kiem tra limit_req zone=key_limit + gan Cache-Control: no-store
    Nginx->>API: Forward den api-node-1 hoac api-node-2
    API->>API: Xac thuc JWT (neu thieu/sai -> 401)
    API->>DB: Kiem tra RBAC (ADMIN/INSTRUCTOR) hoac enrollments / is_free_preview (khong co -> 403)
    API->>API: unwrapDataKey(aes_key_wrapped) bang AES-256-GCM Master Key -> 16 bytes
    API->>DB: Ghi audit log KEY_DELIVERED (throttle 1 lan/phut/user+video)
    API-->>SV: 200 OK (16 bytes application/octet-stream, Cache-Control: no-store)

    Note over SV,MinIO2: Buoc 3: Tai Phan Doan .ts (Edge Cache HIT & Auto-Failover)
    SV->>Nginx: GET /hls/<videoId>/720p/seg_000.ts (Lan 1)
    Nginx->>Cache: Tra cuu proxy_cache_key "$uri" -> MISS
    alt MinIO Primary Hoat Dong
        Nginx->>MinIO1: GET /hls-videos/<videoId>/720p/seg_000.ts
        MinIO1-->>Nginx: 200 OK (Encrypted .ts)
    else MinIO Primary Sap / Loi 5xx / 404 / Timeout
        Nginx->>MinIO1: Loi ket noi (max_fails=2, fail_timeout=3s)
        Nginx->>MinIO2: proxy_next_upstream -> Tu dong chuyen sang backup (:9010)!
        MinIO2-->>Nginx: 200 OK (Encrypted .ts tu ban sao DR)
    end
    Nginx->>Cache: Luu vao hls_cache (TTL 60 phut, proxy_cache_lock on)
    Nginx-->>SV: 200 OK (X-Cache-Status: MISS, X-Storage-Node: 127.0.0.1:9000 hoac 9010)

    SV->>Nginx: GET /hls/<videoId>/720p/seg_000.ts (Sinh vien #2 / Lan 2)
    Nginx->>Cache: Tra cuu -> HIT! (Khong cham vao MinIO)
    Nginx-->>SV: 200 OK (X-Cache-Status: HIT)

    Note over SV: Buoc 4: Giai ma & Dong bo tien do hoc tap
    SV->>SV: hls.js Web Worker giai ma AES-128-CBC trong RAM -> phat qua MSE <video>
    loop Moi 6 giay hoac khi >= 90% / ket thuc video
        SV->>API: POST /api/videos/:id/progress { lessonId, watchedSeconds, completed }
        API->>DB: UPSERT watch_progress (completed = MAX(old, new))
    end
```

### Cơ chế tại Trình phát ([`frontend/src/components/HlsEncryptedPlayer.tsx`](../frontend/src/components/HlsEncryptedPlayer.tsx))

- **Chèn JWT chọn lọc (`xhrSetup`):** Chỉ đính kèm `Authorization: Bearer <token>` khi URL chứa `/api/videos/` và `/key`, tránh lộ token sang luồng tĩnh `/hls/`.
- **Telemetry trực tiếp trên UI:**
  - `KEY_LOADED` → hiển thị badge `AES-128 Decrypted` (hoặc `Key Denied` nếu bị từ chối).
  - `LEVEL_SWITCHED` → hiển thị độ phân giải ABR thực tế (`360p`/`720p`/`1080p`), hỗ trợ chọn tay hoặc `Tự động ABR (-1)`.
  - `FRAG_LOADED` → đọc header `X-Cache-Status` (đếm tỷ lệ `HIT/tổng`) và `X-Storage-Node` (`Primary` vs `DR Replica`).
- **Resume Playback:** Nếu `initialTimeSec > 2`, tự tua video tới vị trí xem dở ở lần học trước.

---

## 7. Workflow 5: Điều phối Lưu lượng & Bảo mật Tầng Edge (Nginx Gateway)

Cấu hình trong [`infra/nginx/nginx.win.template.conf`](../infra/nginx/nginx.win.template.conf) và [`infra/nginx/nginx.docker.conf`](../infra/nginx/nginx.docker.conf):

| Cơ chế | Thông số cấu hình (Windows / Docker) | Tác dụng thực tế |
| :--- | :--- | :--- |
| **Rate Limiting** | `auth_limit`: `20r/m` (`10r/m` Docker, burst `20`/`15`)<br>`key_limit`: `30r/s` (`20r/s` Docker, burst `40`/`30`)<br>`api_limit`: `40r/s` (`30r/s` Docker, burst `80`/`60`) | Chống Brute-Force mật khẩu tại `/api/auth/`, chống spam lấy khóa AES-128 và DDoS lớp ứng dụng |
| **Load Balancing (`least_conn`)** | `upstream backend_cluster`: `api-node-1:4001` & `api-node-2:4002` (`max_fails=2`, `fail_timeout=5s`) | Đẩy request tới replica ít kết nối đang mở nhất, tự loại bỏ node lỗi và gắn `X-Upstream-Server` |
| **Edge Proxy Cache (CDN)** | `proxy_cache hls_cache` (`1GB`/`2GB`, `inactive=60m`, `proxy_cache_valid 200 206 60m`, `proxy_cache_lock on`) | Giảm tải đọc cho MinIO; `proxy_cache_lock on` chống hiện tượng "thundering herd" khi hàng trăm sinh viên cùng mở 1 bài giảng |
| **Storage Auto-Failover** | `upstream minio_hls_cluster`: `9000` (`max_fails=2`, `fail_timeout=3s`) + `9010 backup`; `proxy_next_upstream error timeout http_500 http_502 http_503 http_504 http_404` | Tự động chuyển sang đọc HLS từ MinIO Backup nếu cụm chính sập hoặc mất đối tượng |

---

## 8. Workflow 6: Quản trị Cloud Ops, Sao lưu (Backup), Khôi phục Thảm họa (DR) & Nhập CSV

### 8.1. Sao lưu & Khôi phục thảm họa ([`backend/src/routes/admin.routes.ts`](../backend/src/routes/admin.routes.ts), [`frontend/src/components/CloudOpsPanel.tsx`](../frontend/src/components/CloudOpsPanel.tsx))

```mermaid
flowchart LR
    Admin["Admin (CloudOpsPanel)"]

    subgraph Backup["1. Sao Luu Toan Phan (POST /api/admin/backup/run)"]
        B1["SQLite Hot Snapshot\nVACUUM INTO .tmp/db-snapshots/*.sqlite"]
        B2["Upload DB Snapshot len\nsystem-backups (Primary + Backup)"]
        B3["Quet tat ca video READY\nreplicateVideoHlsToBackup()"]
        B4["Cap nhat mirrored_to_backup=1\nXoa file tam + Ghi Audit Log"]
        B1 --> B2 --> B3 --> B4
    end

    subgraph Restore["2. Khoi Phuc Tham Hoa DR (POST /api/admin/dr/restore-hls)"]
        R1["ListObjectsV2 phan trang\ntren MinIO Backup (hls-videos)"]
        R2["Tai tung object tu Backup (:9010)\nPutObject ve lai Primary (:9000)"]
        R3["Tinh toan RTO (ms)\nGhi Audit Log DR_RESTORE_COMPLETED"]
        R1 --> R2 --> R3
    end

    Admin -->|"Chay Sao Luu"| B1
    Admin -->|"Dien tap DR"| R1
```

- **Giám sát cụm (`GET /api/admin/overview`):** Poll mỗi 4 giây, đo trạng thái `ONLINE/OFFLINE`, độ trễ `latencyMs`, số object & dung lượng các bucket của cả 2 cụm MinIO, thông số RAM/PID của Backend replica đang phản hồi, và 25 sự kiện gần nhất trong `system_events`.
- **Sao lưu định kỳ CLI ([`infra/scripts/backup-cloud.ps1`](../infra/scripts/backup-cloud.ps1)):** Chạy `mc mirror --overwrite` đồng bộ `hls-videos` và `system-backups` từ Primary sang Backup DR.
- **Công cụ kiểm định trên UI:**
  - *Kiểm tra Load Balancing:* Bắn 8 request `GET /api/health` liên tiếp để chứng minh phân tải giữa `api-node-1` và `api-node-2`.
  - *Kiểm định Key Server:* Test gọi `/api/videos/:id/key` không JWT (`401`) và có JWT (`200`, `16B`).
- **Quản trị RBAC (`PATCH /api/admin/users/:id/role`):** Admin đổi quyền user (đặc biệt để nâng quyền tài khoản Google SSO), có khóa bảo vệ cấm Admin tự hạ quyền chính mình.

### 8.2. Nhập hàng loạt tài khoản từ CSV ([`backend/src/services/user-import.service.ts`](../backend/src/services/user-import.service.ts))

- **3 điểm vào:**
  1. Giảng viên (Web UI): `POST /api/courses/import-students` — tối đa `2.000` dòng/lần, **ép cứng `STUDENT`**.
  2. Admin (Web UI): `POST /api/admin/users/import-csv` — tối đa `2.000` dòng/lần, hỗ trợ cột `role`.
  3. CLI ([`infra/scripts/import-users.mjs`](../infra/scripts/import-users.mjs)): `npm run import:users -- <file.csv> [--course=INT14108] [--allow-roles]` — tối đa **`100.000` dòng/lần**.
- **Cơ chế xử lý:** Hỗ trợ RFC-4180 & Excel tiếng Việt (tự bỏ UTF-8 BOM `\uFEFF`, tự nhận diện dấu `,` hoặc `;`, linh hoạt tên cột tiếng Anh/Việt); tự hạ `bcrypt` rounds từ `10` xuống `8` khi `> 50` dòng; chạy trong **1 giao dịch nguyên tử (`BEGIN IMMEDIATE ... COMMIT`)**; email đã tồn tại sẽ được bỏ qua tạo mới nhưng vẫn tự động ghi danh (`INSERT OR IGNORE INTO enrollments`) vào môn học mới.

---

## 9. Mô hình Cơ sở dữ liệu (SQLite WAL ER Diagram)

Định nghĩa tại [`backend/src/db/database.ts`](../backend/src/db/database.ts):

```mermaid
erDiagram
    users ||--o{ courses : "instructor_id"
    users ||--o{ videos : "uploaded_by"
    users ||--o{ enrollments : "user_id"
    users ||--o{ watch_progress : "user_id"
    courses ||--o{ lessons : "course_id"
    courses ||--o{ enrollments : "course_id"
    videos ||--o{ lessons : "video_id"
    lessons ||--o{ watch_progress : "lesson_id"
    videos ||--o{ watch_progress : "video_id"

    users {
        TEXT id PK
        TEXT email UK
        TEXT password_hash
        TEXT full_name
        TEXT role "ADMIN | INSTRUCTOR | STUDENT"
        TEXT department
        TEXT auth_provider "LOCAL | GOOGLE"
        TEXT avatar_url
        TEXT created_at
    }

    courses {
        TEXT id PK
        TEXT title
        TEXT code
        TEXT description
        TEXT category
        TEXT level
        TEXT thumbnail_gradient
        TEXT instructor_id FK
        INTEGER is_published
        TEXT created_at
    }

    videos {
        TEXT id PK
        TEXT title
        TEXT original_filename
        TEXT raw_bucket
        TEXT raw_key
        TEXT hls_bucket
        TEXT hls_master_key
        TEXT thumbnail_key
        TEXT status "UPLOADING | QUEUED | PROCESSING | READY | FAILED"
        INTEGER progress_percent
        REAL duration_sec
        INTEGER file_size_bytes
        INTEGER width
        INTEGER height
        TEXT resolutions_json
        TEXT aes_key_wrapped "AES-256-GCM wrapped 16B key"
        TEXT aes_iv_hex "32 hex chars"
        INTEGER mirrored_to_backup
        TEXT error_message
        TEXT uploaded_by FK
    }

    lessons {
        TEXT id PK
        TEXT course_id FK
        TEXT title
        TEXT description
        INTEGER sort_order
        TEXT video_id FK
        INTEGER is_free_preview
        TEXT created_at
    }

    enrollments {
        TEXT id PK
        TEXT user_id FK
        TEXT course_id FK
        TEXT enrolled_at
    }

    watch_progress {
        TEXT user_id PK
        TEXT lesson_id PK
        TEXT video_id FK
        REAL watched_seconds
        INTEGER completed
        TEXT updated_at
    }

    system_events {
        TEXT id PK
        TEXT event_type
        TEXT severity "INFO | SUCCESS | WARN | ERROR"
        TEXT actor
        TEXT message
        TEXT metadata_json
        TEXT created_at
    }
```

---

## 10. Workflow 7: Kiểm thử Tự động End-to-End & Di chuyển Multi-Cloud

### 10.1. Bộ kiểm thử tự động 6 hạng mục ([`infra/scripts/verify-e2e.mjs`](../infra/scripts/verify-e2e.mjs))

Chạy lệnh `npm run verify:e2e` để kiểm chứng toàn trình qua Nginx Gateway (`http://127.0.0.1:8080`):

| Bước | Hạng mục kiểm thử | Điều kiện đạt (Assertion) |
| :---: | :--- | :--- |
| **1/6** | **Nginx Gateway & Load Balancing** | `/gateway-health` trả `200`; 8 lần gọi `/api/health` phải thấy ít nhất **2 Backend Replicas** (`api-node-1:4001` & `api-node-2:4002`) |
| **2/6** | **Xác thực JWT & RBAC** | Đăng nhập thành công tài khoản Giảng viên và Sinh viên |
| **3/6** | **Direct-to-S3 Presigned PUT Upload** | FFmpeg tự tạo MP4 1080p 8s → `/api/videos/init-upload` → `PUT` thẳng lên MinIO `:9000` → `/complete-upload` |
| **4/6** | **FFmpeg ABR Transcoding Worker** | Poll `/api/videos/:id/status` mỗi 1.5s đến khi `READY` với đủ mức `360p/720p/1080p` |
| **5/6** | **Nginx Edge Cache & Giải mã AES-128 thực tế** | Kiểm tra `#EXT-X-KEY:METHOD=AES-128`; tải `.ts` lần 1 `MISS` → lần 2 **`X-Cache-Status: HIT`**; không token gọi `/key` → `401`; có token Sinh viên → nhận `16 bytes`, giải mã thật bằng `aes-128-cbc` và xác minh byte đầu là **MPEG-TS Sync Byte (`0x47`)** |
| **6/6** | **RBAC Admin, Backup & DR Restore (RTO)** | Giảng viên gọi `/api/admin/overview` bị chặn **`403`**; Admin chạy `/api/admin/backup/run` và `/api/admin/dr/restore-hls` thành công kèm đo **RTO (ms)** |

### 10.2. Chuyển đổi Multi-Cloud / Hybrid Cloud (MinIO ↔ AWS S3)

Nhờ [`backend/src/services/s3.service.ts`](../backend/src/services/s3.service.ts) sử dụng trực tiếp `@aws-sdk/client-s3` và `@aws-sdk/s3-request-presigner`, để chuyển toàn bộ lưu trữ từ MinIO sang **Amazon S3** (hoặc Cloudflare R2 / DigitalOcean Spaces), chỉ cần thay 5 biến trong `backend/.env` (`S3_REGION`, `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`) mà không sửa bất kỳ dòng mã nguồn nghiệp vụ nào.
