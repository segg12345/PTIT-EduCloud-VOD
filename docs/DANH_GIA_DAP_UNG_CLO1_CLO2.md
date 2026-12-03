# Đánh giá mức độ đáp ứng yêu cầu đề bài 2 CLO — PTIT EduCloud VOD

> **Đề tài:** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng điện toán đám mây tương thích chuẩn AWS S3 (**PTIT EduCloud VOD**)  
> **Đối tượng đối chiếu:** Đề thi kết thúc học phần Điện toán Đám mây (Phụ lục 6 — Câu 1 `[CLO1]` & Câu 2 `[CLO2]`), bản báo cáo tiểu luận (~58 trang) và mã nguồn/hạ tầng thực tế trong repository.  
> **Ngày đánh giá:** 2026-12-03

---

## 1. Kết luận tổng quan

| Hạng mục đánh giá | Trạng thái | Tóm tắt ngắn gọn |
| :--- | :---: | :--- |
| **Hình thức & cấu trúc nộp bài (Phụ lục 6)** | **Đạt** | Đáp ứng quy mô tối thiểu 40 trang (~58 trang thực tế) và có đầy đủ **Bảng phân công nhiệm vụ nhóm** (4 thành viên). |
| **Câu 1 `[CLO1]` (5 điểm)** | **Cơ bản đạt** | Đủ ý chính về kiến trúc đề xuất, đối chiếu AWS, ưu/nhược điểm dịch vụ lựa chọn, demo thực tế và kiểm thử E2E 6/6 hạng mục; tuy nhiên còn nhiều lỗi bố cục, chính tả tiêu đề và tham chiếu chéo bị gãy. |
| **Câu 2 `[CLO2]` (5 điểm)** | **Chưa đạt trọn vẹn** | Mới đạt ~11 trang, thiếu nội dung cốt lõi ở 3/4 trụ cột (Edge Cache, Rate Limiting, Key Delivery Server, DR SOP Mức 4) và tồn tại **5 điểm mâu thuẫn trực tiếp với mã nguồn thực tế**. |
| **Hạ tầng & Mã nguồn thực nghiệm** | **Đạt tốt** | Đã triển khai đầy đủ MinIO Primary (`:9000`), MinIO DR (`:9010`), 2 Node.js Replicas (`:4001`, `:4002`), FFmpeg ABR + AES-128, Envelope Encryption `AES-256-GCM`, Nginx Gateway (`:8080`) và kiểm thử [verify-e2e.mjs](../infra/scripts/verify-e2e.mjs). |

---

## 2. Đánh giá chi tiết Câu 1 `[CLO1]` (trang 2–46)

### 2.1. Các nội dung đã đạt
- **Cơ sở lý thuyết & Kiến trúc đề xuất:** Trình bày rõ mô hình Object Storage, giao thức AWS S3 API / SigV4 / Presigned PUT URL, Reed-Solomon Erasure Coding, HLS ABR (`360p`/`720p`/`1080p`), mã hóa HLS `AES-128-CBC` + Envelope Encryption `AES-256-GCM`, và vai trò điều phối của Nginx Edge Gateway.
- **Đối chiếu kiến trúc AWS & đánh giá ưu/nhược điểm (Mục 1.8 & 2.2):** Có bảng đối sánh trực tiếp với kiến trúc tham chiếu AWS Public Cloud (`Amazon S3`, `MediaConvert`, `CloudFront`, `ALB`), phân tích rõ ưu điểm (Zero Egress Fee, tương thích chuẩn S3 API qua `@aws-sdk/client-s3` trong [s3.service.ts](../backend/src/services/s3.service.ts), chủ quyền dữ liệu) và nhược điểm thực tiễn (gánh nặng tự quản trị, tinh giản Web Console của MinIO Community, tải CPU khi chuyển mã đồng loạt, độ phủ biên).
- **Triển khai & kiểm thử thực nghiệm (Chương 3):** Ghi nhận kết quả chạy thực tế giao diện web, MinIO Console Primary/DR và bộ kiểm thử tự động 6 hạng mục `TC01–TC06` từ [verify-e2e.mjs](../infra/scripts/verify-e2e.mjs).

### 2.2. Các lỗi cần sửa trước khi nộp
1. **Đặt `KẾT LUẬN` và `TÀI LIỆU THAM KHẢO` sai vị trí:**
   - Hiện tại `KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN` (trang 44) và `TÀI LIỆU THAM KHẢO` (trang 45) nằm **ở giữa báo cáo**, ngay trước `Câu 2 [CLO2]` (trang 47). Cần dời cả hai phần này xuống **cuối cùng sau Câu 2**.
   - Dòng tiêu đề `Câu 1. Kiến trúc đề xuất... [CLO1]. (5 điểm)` đang đặt ở trang 2 **trước cả Mục lục, Bảng phân công và Lời mở đầu** — nên dời xuống ngay sau `TỔNG QUAN ĐỀ TÀI` (trước Chương 1).
2. **Tham chiếu chéo bị gãy, nhảy số và lỗi chính tả (do rút từ 4 chương xuống 3 chương chưa cập nhật hết):**
   - Mục `3.4.2` nhắc **"Đoạn mã 4.2"** và Mục `3.4.4` nhắc **"Đoạn mã 4.3"**, nhưng cả hai đoạn mã này không có trong file báo cáo.
   - Sai số hiệu hình/bảng trong văn bản:
     - Mục `2.2` ghi `(Hình 1.1)` → đúng là **Hình 2.1**.
     - Mục `2.3.1` ghi `Hình 2.2, Hình 2.3 và Hình 2.4` → đúng là **Hình 2.3, Hình 2.4 và Hình 2.5**.
     - Mục `3.3.2` ghi `(Hình 4.2)` → đúng là **Hình 3.2**.
     - Mục `3.4` ghi `Bảng 4.3` và Mục `3.4.3` ghi `Bảng 4.4 và hình 4.8` → thực tế đang đánh tên **Bảng 3.3**, **Bảng 3.4** (nhảy cóc mất `Bảng 3.2`) và **Hình 3.8**.
   - Mục `2.4` (Kết luận chương 2) vẫn viết *"là cơ sở để phân tích vai trò từng công nghệ ở Chương 3"*, trong khi phần phân tích công nghệ đã chuyển lên Mục `1.8`, còn Chương 3 là *Thử nghiệm và đánh giá*.
   - **Tài liệu tham khảo nhảy số:** đánh từ `[1]–[5]` rồi nhảy sang `[8], [11], [13]–[17], [22]–[30]`.
   - **Lỗi chính tả tiêu đề lớn:** `CHƯƠNG 2: PHÂN TÍCH V THIẾT KẾ KIẾN TRÚC` (thiếu chữ **À**).
3. **`Hình 2.2` (Ánh xạ kiến trúc AWS sang PTIT EduCloud VOD) chưa chuẩn chuyên môn:**
   - Các khối mới chỉ ghi tên mã (`AWS_STORAGE`, `PTIT_STORAGE`, `AWS_DB`, `PTIT_DB`...) và nối với nhau bằng ký hiệu ER (`—||—`) gắn nhãn `S3 / HTTP` trên mọi cột. Cần ghi rõ tên dịch vụ tương ứng (`Amazon S3 ↔ MinIO`, `MediaConvert ↔ FFmpeg Worker`, `CloudFront/ALB ↔ Nginx Edge`, `RDS ↔ SQLite WAL / PostgreSQL`, `KMS/IAM ↔ AES-256-GCM / JWT RBAC`).
4. **Thiếu ảnh chụp màn hình Phòng học Video (`HlsEncryptedPlayer`):**
   - Mục `3.3` có 7 ảnh chụp giao diện & MinIO Console nhưng thiếu đúng màn hình phát bài giảng HLS ([HlsEncryptedPlayer.tsx](../frontend/src/components/HlsEncryptedPlayer.tsx)) hiển thị trạng thái giải mã `HLS AES-128`, chọn độ phân giải `360p/720p/1080p` và thông số `Nginx Cache: HIT`.

---

## 3. Đánh giá chi tiết Câu 2 `[CLO2]` (trang 47–58)

### 3.1. Các nội dung trọng tâm bị thiếu hụt / cắt cụt
1. **Trụ cột Điều phối lưu lượng (Mục 3) thiếu cơ chế quan trọng nhất:**
   - Mục 3 hiện chưa đầy 1 trang (`3.1 Phân tách luồng tải lên trực tiếp`, `3.2 Cân bằng tải và kiểm tra trạng thái máy chủ`).
   - **Thiếu hoàn toàn phần Bộ nhớ đệm biên (Nginx Edge Proxy Cache):** cấu hình `proxy_cache_path`, `proxy_cache_lock` chống hiệu ứng bầy đàn, header `X-Cache-Status: MISS/HIT` và điều phối băng thông thích ứng ABR — cơ chế giúp giảm tải đọc trực tiếp xuống MinIO khi nhiều sinh viên xem đồng thời.
2. **Trụ cột Bảo mật dữ liệu và dịch vụ (Mục 2) thiếu điểm nhấn & lỗi đánh số:**
   - Mục `2.1` **không đề cập đến Rate Limiting** (`limit_req_zone`: `auth_limit`, `key_limit`, `api_limit`) dù đã triển khai đầy đủ trong [nginx.win.template.conf](../infra/nginx/nginx.win.template.conf#L19-L21) và [nginx.docker.conf](../infra/nginx/nginx.docker.conf#L17-L19).
   - Mục `2.5` chưa phân tích rõ **Key Delivery Server** (`/api/videos/:id/key` tại [videos.routes.ts](../backend/src/routes/videos.routes.ts#L215-L286), kiểm tra JWT + RBAC/Enrollment + `Cache-Control: no-store`) giải quyết mâu thuẫn kinh điển giữa **bảo mật bản quyền video và CDN Edge Cache**.
   - Mục lục bị sót `2.1` và `2.2` (nhảy thẳng từ `2.` sang `2.3`); tiêu đề `2.5.2` sai chính tả (`envelope encryptio` thiếu chữ `n`); `Hình 1` và `Hình 2` bị đánh số lại từ đầu và không có trong `DANH MỤC HÌNH VẼ`.
3. **Trụ cột Quy trình khôi phục dịch vụ (Mục 4) bị cắt cụt giữa chừng:**
   - Mục 4 dừng lại ngay sau `4.2.2`, **thiếu toàn bộ Quy trình khôi phục dịch vụ (DR SOP) cho sự cố Mức 4**: từng bước dựng lại cụm MinIO chính, chạy khôi phục HLS (`POST /api/admin/dr/restore-hls` hoặc `mc mirror`), phục hồi CSDL từ bản chụp `db-snapshots/*.sqlite`, kiểm tra toàn vẹn mật mã học và chuyển lưu lượng trở lại (Failback).

### 3.2. Năm điểm mâu thuẫn trực tiếp giữa Câu 2 và mã nguồn thực tế

| Vị trí trong Câu 2 | Nội dung báo cáo đang viết | Thực tế trong mã nguồn / cấu hình |
| :--- | :--- | :--- |
| **Mục 2.4** (trang 54) | Cả 3 bucket `raw-videos`, **`hls-videos`** và `system-backups` đều đặt **riêng tư (private)**. | Chỉ `raw-videos` và `system-backups` đặt `none` (private); **`hls-videos` đặt `download` (public)** tại [start-infra-windows.ps1](../infra/scripts/start-infra-windows.ps1#L102-L104) và [docker-compose.yml](../infra/docker-compose.yml#L100-L102) để Nginx Edge Cache proxy được, còn nội dung được bảo vệ bằng **mã hóa AES-128-CBC**. |
| **Mục 1.2 & 1.4** (trang 49, 51) | Bật **Bucket Versioning trên toàn bộ vùng chứa**, có **khóa bất biến (Object Lock)** và **chính sách vòng đời (Lifecycle)**. | Versioning chỉ bật trên `hls-videos` và `system-backups` (tắt trên `raw-videos`) tại [start-infra-windows.ps1](../infra/scripts/start-infra-windows.ps1#L99-L100); **chưa cấu hình Object Lock hay Lifecycle Policy** trong script khởi tạo. |
| **Mục 2.1** (trang 53) | Cấu hình **danh sách trắng nghiêm ngặt cho `Access-Control-Allow-Origin`**. | Hiện cả [server.ts](../backend/src/server.ts#L16), [nginx.win.template.conf](../infra/nginx/nginx.win.template.conf#L111) và MinIO đều đang cấu hình `*` (chỉ có whitelist `ALLOWED_RETURN_ORIGINS` cho OAuth redirect tại [auth.routes.ts](../backend/src/routes/auth.routes.ts#L23-L28)). |
| **Mục 4.2.2** (trang 58) | Hệ thống **định kỳ kiểm tra job `PROCESSING` bị treo quá thời gian và tự động đưa về `QUEUED`**. | [transcoder.worker.ts](../backend/src/worker/transcoder.worker.ts#L342-L384) hiện chỉ poll `status = 'QUEUED'`, **chưa cài đặt cơ chế watchdog reset job bị treo `PROCESSING`**. |
| **Bảng Mục 4.1** (trang 57) | Ghi nhận RPO Mức 4 **"tối đa 15 phút"** (ngụ ý có lịch sao lưu DB tự động 15 phút/lần). | Sao lưu DB (`VACUUM INTO`) kích hoạt theo yêu cầu qua `POST /api/admin/backup/run` trong [admin.routes.ts](../backend/src/routes/admin.routes.ts#L98-L155); script [backup-cloud.ps1](../infra/scripts/backup-cloud.ps1) mới chạy `mc mirror` bucket (chưa gọi snapshot DB) và cần gắn Task Scheduler/Cron mới chạy định kỳ. |

---

## 4. Lưu ý kỹ thuật khi bảo vệ & Checklist ưu tiên hoàn thiện

### 4.1. Checklist sửa báo cáo (ưu tiên cao nhất)
- [ ] **Thay thế / bổ sung Câu 2 `[CLO2]`:** Sử dụng nội dung chuẩn từ [PHAN_2_CLO2_LY_THUYET.md](./PHAN_2_CLO2_LY_THUYET.md) (hoặc [PHAN_2_CLO2_LY_THUYET.docx](./PHAN_2_CLO2_LY_THUYET.docx)) — tài liệu này đã đầy đủ cả 4 trụ cột (có Rate Limiting, Edge Proxy Cache + `proxy_cache_lock`, Key Delivery Server, DR SOP 4 giai đoạn) và khớp 100% với mã nguồn thực tế.
- [ ] **Sắp xếp lại thứ tự cuối bài:** Chuyển `KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN` và `TÀI LIỆU THAM KHẢO` xuống cuối cùng sau phần Câu 2; đặt tiêu đề `Câu 1...` sau `TỔNG QUAN ĐỀ TÀI`.
- [ ] **Rà soát toàn bộ lỗi trình bày & tham chiếu chéo ở Câu 1:** Sửa `PHÂN TÍCH V THIẾT KẾ`, đồng bộ số hiệu Hình/Bảng/Tài liệu tham khảo, bổ sung hoặc gỡ tham chiếu tới `Đoạn mã 4.2` & `Đoạn mã 4.3`, sửa lại `Hình 2.2` với tên dịch vụ cụ thể.
- [ ] **Bổ sung ảnh chụp màn hình trình phát video HLS:** Chụp giao diện xem bài giảng thể hiện `HLS AES-128`, chọn `360p/720p/1080p` và `Nginx Cache: HIT`.

### 4.2. Điểm kỹ thuật cần lưu ý khi vấn đáp (hoặc nâng cấp thêm trong code)
1. **Kiểm thử Auto-Failover & Rate Limit (`HTTP 429`):** Script [verify-e2e.mjs](../infra/scripts/verify-e2e.mjs) đã kiểm chứng LB, JWT/RBAC, Presigned PUT, FFmpeg ABR, Cache `MISS → HIT`, giải mã `AES-128-CBC` ra sync byte `0x47`, Backup & DR Restore; có thể bổ sung thêm test tắt `:9000` để đo thực tế header `X-Storage-Node` chuyển sang `:9010` và bắn vượt ngưỡng Rate Limit để xác nhận `HTTP 429`.
2. **Đồng bộ Nginx Windows & Docker:** Bổ sung `X-Frame-Options` và `X-Content-Type-Options` vào [nginx.win.template.conf](../infra/nginx/nginx.win.template.conf) tương tự [nginx.docker.conf](../infra/nginx/nginx.docker.conf#L56-L57), và dùng `proxy_set_header Host $proxy_host;` ở block `/hls/` để nhất quán khi failover sang `:9010`.
3. **Đồng bộ code với các cam kết trong báo cáo (nếu giữ nguyên mô tả ở Câu 2):** Cài đặt thêm watchdog reset job `PROCESSING` bị treo trong [transcoder.worker.ts](../backend/src/worker/transcoder.worker.ts) và cấu hình `CORS` whitelist thay cho `*`.
4. **Phạm vi Docker Compose & DR Restore:** Ghi rõ `postgres` và `redis` trong [docker-compose.yml](../infra/docker-compose.yml#L115-L138) là hạ tầng dựng sẵn cho phương án mở rộng (backend hiện tại chạy SQLite WAL chia sẻ qua volume `shared-db`), và `POST /api/admin/dr/restore-hls` phục hồi tự động đối tượng HLS còn DB khôi phục từ bản chụp `db-snapshots/*.sqlite`.
