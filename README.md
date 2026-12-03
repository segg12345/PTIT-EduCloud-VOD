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

## 2. Hướng dẫn Khởi chạy Nhanh

### Cách 1: Chạy trực tiếp trên Windows (1-Click — Không cần cài Docker)

Mở PowerShell tại thư mục `d:\Cloud_Computing`:

```powershell
# Khởi động trọn bộ: MinIO Primary (:9000) + MinIO Backup (:9010) + 2 API Replicas (:4001/:4002) + Nginx (:8080) + Web (:5173)
powershell -ExecutionPolicy Bypass -File .\start-all.ps1

# Chạy bộ kiểm thử tự động End-to-End (6 hạng mục kèm kiểm chứng giải mã AES-128 & Cache HIT)
npm run verify:e2e

# Nhập hàng loạt sinh viên từ file CSV qua dòng lệnh (hỗ trợ danh sách >10.000 dòng)
npm run import:users -- docs/sample_students_ptit.csv

# Dừng toàn bộ hệ thống khi không sử dụng
powershell -ExecutionPolicy Bypass -File .\stop-all.ps1
```

### Cách 2: Chạy trên Hạ tầng Container (Docker Compose Cloud)

Khi triển khai trên máy chủ Linux VPS hoặc máy có cài Docker Desktop:

```bash
cd infra
docker compose --env-file ../.env.docker up -d --build
```

---

## 3. Bảng Cổng Dịch vụ & Tài khoản Demo

| Dịch vụ | Địa chỉ Truy cập | Thông tin Đăng nhập |
| :--- | :--- | :--- |
| **Website Chính (Qua Nginx Gateway)** | http://localhost:8080 | Xem 3 tài khoản mẫu bên dưới |
| **Website (Vite Dev Server)** | http://localhost:5173 | Tự proxy `/api` & `/hls` qua `:8080` |
| **MinIO Primary Console (Cluster chính)** | http://localhost:9001 | `minioadmin` / `MinioCloud@2026!` |
| **MinIO Backup DR Console (Dự phòng)** | http://localhost:9011 | `backupadmin` / `BackupCloud@2026!` |

### Tài khoản khởi tạo sẵn trong CSDL (Chỉ đăng nhập bằng Email + Mật khẩu):
- **Sinh viên PTIT:** `sinhvien@ptit.edu.vn` / `Student@123` *(Xem khóa học, nhận khóa giải mã HLS AES-128, lưu tiến độ xem)*
- **Giảng viên:** `giangvien@ptit.edu.vn` / `Teacher@123` *(Tạo khóa học, upload MP4 trực tiếp lên MinIO, sinh bài giảng 1080p mẫu)*
- **Quản trị Cloud Ops:** `admin@ptit.edu.vn` / `Admin@123` *(Giám sát cụm MinIO, kiểm thử Load Balancing, Sao lưu & Khôi phục thảm họa DR)*

---

## 4. Chuyển đổi sang AWS S3 thực tế (Hybrid / Multi-Cloud)

Nhờ thiết kế tương thích chuẩn S3 API, để chuyển hệ thống từ MinIO sang **Amazon S3**, chỉ cần cập nhật `backend/.env` mà không phải sửa bất kỳ dòng code nghiệp vụ nào:

```env
S3_REGION=ap-southeast-1
S3_ENDPOINT=https://s3.ap-southeast-1.amazonaws.com
S3_PUBLIC_ENDPOINT=https://s3.ap-southeast-1.amazonaws.com
S3_ACCESS_KEY=<AWS_ACCESS_KEY_ID>
S3_SECRET_KEY=<AWS_SECRET_ACCESS_KEY>
```
