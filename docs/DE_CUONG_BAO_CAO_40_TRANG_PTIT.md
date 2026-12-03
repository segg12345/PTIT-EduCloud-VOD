# ĐỀ CƯƠNG CHI TIẾT BÁO CÁO TIỂU LUẬN (TỐI THIỂU 40 TRANG)
**Môn học:** Điện toán Đám mây — Học viện Công nghệ Bưu chính Viễn thông (PTIT)  
**Ngành:** Kỹ thuật Dữ liệu  
**Đề tài (Chủ đề 17):** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng đám mây tương thích chuẩn AWS S3 (Triển khai thực nghiệm với MinIO, Node.js, FFmpeg HLS AES-128 & Nginx Edge CDN).

---

## Cấu trúc Phân bổ Trang (Tổng dự kiến: 44–48 trang)

### MỞ ĐẦU (2–3 trang)
1. Đặt vấn đề: Nhu cầu hệ thống E-Learning / Video-on-Demand (VOD) quy mô lớn tại các trường đại học (đặc thù tệp dung lượng lớn, băng thông đọc bất đối xứng vào mùa thi, yêu cầu chống tải lậu bài giảng).
2. Mục tiêu và phạm vi đề tài: Thiết kế kiến trúc chuẩn AWS VOD và triển khai đám mây riêng/lai tương thích 100% giao thức S3 bằng **MinIO** nhằm tối ưu chi phí băng thông Egress và chủ quyền dữ liệu học liệu.
3. Bố cục báo cáo.

---

### CHƯƠNG 1: CƠ SỞ LÝ THUYẾT & TỔNG QUAN CÔNG NGHỆ ĐÁM MÂY CHO HỆ THỐNG VOD (8–10 trang) — *[Phục vụ Câu 1 - CLO1]*
- **1.1. Mô hình lưu trữ đám mây Object Storage & Giao thức AWS S3 API (3 trang):**
  - So sánh Block Storage (EBS), File Storage (EFS) và Object Storage (S3 / MinIO) cho dữ liệu phi cấu trúc (video, hình ảnh).
  - Cơ chế xác thực chữ ký **AWS Signature Version 4 (SigV4)** và **Presigned URL**.
- **1.2. Kỹ thuật truyền phát video thích ứng băng thông (Adaptive Bitrate Streaming - ABR) (3 trang):**
  - So sánh Progressive Download (MP4 truyền thống) với **HTTP Live Streaming (HLS)**.
  - Cấu trúc Master Playlist (`.m3u8`), Media Playlist và phân đoạn Transport Stream (`.ts`).
- **1.3. Bảo mật nội dung số với HLS AES-128 & Envelope Encryption (2–3 trang):**
  - Thuật toán mã hóa khối `AES-128-CBC` trên từng phân đoạn `.ts`.
  - Mô hình **Envelope Encryption** (Data Key bảo vệ bởi Master Key `AES-256-GCM`, tương tự AWS KMS).

---

### CHƯƠNG 2: KIẾN TRÚC ĐỀ XUẤT & ĐÁNH GIÁ ƯU/NHƯỢC ĐIỂM DỊCH VỤ LỰA CHỌN (12–14 trang) — *[Trọng tâm Câu 1 - 5 điểm]*
- **2.1. Kiến trúc tham chiếu trên AWS Public Cloud (3 trang):**
  - Sơ đồ kết nối: `Amazon S3` + `S3 Event / SQS` + `AWS Elemental MediaConvert` + `Amazon CloudFront` + `ALB` + `ECS` + `RDS`.
- **2.2. Kiến trúc triển khai Cloud-Native S3-Compatible với MinIO (5 trang):**
  - Sơ đồ kiến trúc tổng thể và sơ đồ tuần tự (lấy từ `implementation_plan.md`).
  - Phân tích chi tiết từng tầng:
    1. **Tầng Lưu trữ (`MinIO 4-Drive Cluster`):** Thuật toán mã xóa **Reed-Solomon Erasure Coding** chia khối dữ liệu + khối parity.
    2. **Tầng Ứng dụng (`Node.js Replicas`):** Tích hợp `@aws-sdk/client-s3` đảm bảo tính khả chuyển đa đám mây (Cloud-Agnostic).
    3. **Tầng Xử lý Bất đồng bộ (`FFmpeg Transcoder Worker`):** Chuẩn hóa đa luồng `360p` (800kbps), `720p` (2500kbps), `1080p` (4500kbps).
    4. **Tầng Phân phối Biên (`Nginx Edge Gateway`):** Đóng vai trò hợp nhất ALB + CloudFront CDN.
- **2.3. Phân tích chuyên sâu Ưu điểm & Nhược điểm các dịch vụ lựa chọn (4–5 trang) *(Phần chấm điểm cốt lõi của Câu 1)*:**
  - **Bảng đối sánh chi tiết AWS S3 / MediaConvert / CloudFront vs. MinIO / FFmpeg / Nginx:**
    - *Ưu điểm của giải pháp MinIO + FFmpeg + Nginx:*
      - Miễn phí chi phí băng thông chiều ra (**Zero Egress Fee**) — cực kỳ quan trọng khi hàng nghìn sinh viên xem lại bài giảng nhiều lần.
      - Tương thích 100% AWS S3 API (`forcePathStyle: true`), chuyển đổi sang AWS S3 chỉ bằng cấu hình biến môi trường.
      - Hiệu năng đọc/ghi tuần tự cao nhờ viết bằng Go & tối ưu hóa SIMD cho Erasure Coding; toàn quyền kiểm soát dữ liệu nội bộ nhà trường.
    - *Nhược điểm & Thách thức thực tế (Điểm cộng cập nhật thực tiễn 2025–2026):*
      - Đội ngũ vận hành phải tự quản trị phần cứng, ổ đĩa, mạng và giám sát thay vì Serverless Managed như AWS.
      - Từ năm 2025–2026, nhánh mã nguồn mở cộng đồng của MinIO ngừng cung cấp sẵn các bản build thực thi trên `dl.min.io` (chuyển sang phân phối mã nguồn / container image cố định phiên bản) và tinh giản giao diện quản trị Web Console so với bản thương mại AIStor, đòi hỏi quản trị viên sử dụng thành thạo công cụ dòng lệnh `mc` (MinIO Client) và tự động hóa bằng IaC (`docker-compose`).
      - Nén video bằng `FFmpeg` tiêu tốn nhiều CPU tại thời điểm upload đồng loạt nếu không tách hàng đợi Worker độc lập.

---

### CHƯƠNG 3: GIẢI PHÁP SAO LƯU, BẢO MẬT, ĐIỀU PHỐI LƯU LƯỢNG & KHÔI PHỤC DỊCH VỤ (12–14 trang) — *[Trọng tâm Câu 2 - 5 điểm]*
- **3.1. Giải pháp Sao lưu dữ liệu đa tầng (Backup & Redundancy) (3 trang):**
  - *Tầng 1 (Chịu lỗi tức thì tại chỗ):* MinIO Erasure Coding 4 ổ đĩa (`EC:2`) + bật `Bucket Versioning` chống ghi đè/xóa nhầm.
  - *Tầng 2 (Sao lưu chéo khác cụm - Cross-Node Replication):* Tự động đồng bộ các đối tượng HLS sang cụm dự phòng độc lập `minio-backup (:9010)` và sao lưu nóng cơ sở dữ liệu (`SQLite VACUUM INTO` / `pg_dump`) lên bucket `system-backups`.
- **3.2. Giải pháp Bảo mật dữ liệu và dịch vụ (Security Architecture) (4 trang):**
  - Cô lập quyền truy cập Bucket (`raw-videos` và `system-backups` đặt `private` tuyệt đối).
  - Cơ chế tải lên an toàn qua **Presigned PUT URL** giới hạn thời gian sống `900 giây`.
  - **Bài toán xung đột giữa Bảo mật Video và Bộ nhớ đệm CDN & Cách giải quyết:** Giải thích vì sao mã hóa tĩnh các mảnh `.ts` bằng `AES-128-CBC` kết hợp API cấp khóa động `/api/videos/:id/key` (kiểm tra JWT + RBAC + Enrollment) vừa bảo vệ tuyệt đối nội dung bài giảng, vừa giữ nguyên tỷ lệ `Cache HIT` trên CDN.
  - Bảo vệ lớp dịch vụ bằng giới hạn tần suất `limit_req_zone` trên Nginx (chống dò mật khẩu & flood Key Server).
- **3.3. Kỹ thuật Điều phối lưu lượng (Traffic Orchestration & Edge Caching) (3 trang):**
  - Cấu hình `upstream backend_cluster` với thuật toán `least_conn` và cơ chế tự cô lập node lỗi (`max_fails`, `fail_timeout`).
  - Cấu hình `proxy_cache_path` lưu đệm các phân đoạn `.ts` tại biên, giảm tải đọc I/O cho cụm MinIO.
- **3.4. Quy trình Khôi phục dịch vụ sau thảm họa (Disaster Recovery SOP) (3–4 trang):**
  - Định nghĩa mục tiêu **RPO (Recovery Point Objective)** và **RTO (Recovery Time Objective)**.
  - Lưu đồ quy trình khôi phục 4 bước: Phát hiện sự cố → Tự động chuyển luồng đọc của Nginx sang `minio-backup` (`proxy_next_upstream` — `RTO ≈ 0` với người đang xem) → Khởi tạo lại cụm chính & chạy khôi phục dữ liệu (`restore-hls` / `mc mirror`) → Kiểm tra tính toàn vẹn và đưa hệ thống về trạng thái bình thường.

---

### CHƯƠNG 4: TRIỂN KHAI HỆ THỐNG & KẾT QUẢ KIỂM THỬ THỰC NGHIỆM (8–10 trang)
- **4.1. Giao diện và luồng chức năng sản phẩm thực tế (4 trang):**
  - Ảnh chụp màn hình thực tế từ hệ thống tại `http://localhost:8080`:
    1. Trang danh mục học phần & đăng nhập phân quyền PTIT.
    2. Trang **Instructor Studio** upload trực tiếp lên MinIO và bảng tiến trình nén FFmpeg ABR.
    3. Trang **Phòng học Video** hiển thị huy hiệu `HLS AES-128 Decrypted`, menu chọn `360p/720p/1080p` và thanh thông số trực tiếp `Nginx Cache: HIT`.
    4. Giao diện quản trị **MinIO Console (`:9001` & `:9011`)** và trang **Cloud Ops & DR Center**.
- **4.2. Kết quả kiểm thử bảo mật, hiệu năng Cache và diễn tập DR (4–5 trang):**
  - Đưa trực tiếp log kết quả chạy lệnh `npm run verify:e2e`:
    - Bảng phân phối request qua `api-node-1` và `api-node-2`.
    - Bảng so sánh độ trễ tải phân đoạn `.ts` khi `X-Cache-Status: MISS` so với `X-Cache-Status: HIT`.
    - Minh chứng kiểm thử xâm nhập: Truy cập không token nhận `HTTP 401`, có token hợp lệ nhận khóa `16 bytes` giải mã ra đúng chuẩn `MPEG-TS (0x47)`.
    - Số liệu thực đo thời gian sao lưu và thời gian khôi phục `RTO (ms)`.

---

### KẾT LUẬN & HƯỚNG PHÁT TRIỂN (1–2 trang)
- Tổng kết các kết quả đạt được theo chuẩn đầu ra `[CLO1]` và `[CLO2]`.
- Hướng mở rộng: Triển khai cụm Kubernetes (`k3s`), bổ sung GPU NVENC tăng tốc FFmpeg và xoay vòng khóa định kỳ (Key Rotation).
