# Kết quả kiểm tra mức độ đạt CLO2 — PTIT EduCloud VOD

> **Đề tài:** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng điện toán đám mây tương thích chuẩn AWS S3 (**PTIT EduCloud VOD**)  
> **Đối tượng đối chiếu:** Bản báo cáo tiểu luận hiện tại (~68 trang, Câu 2 ở trang 47–68) và mã nguồn/cấu hình hạ tầng thực tế trong repository  
> **Ngày kiểm tra:** 2026-12-05

---

## Kết luận nhanh

**ĐÃ ĐẠT CLO2 về mặt nội dung chuyên môn** (ước lượng **~4,25 – 4,5 / 5 điểm**).

So với bản đánh giá trước đó tại [DANH_GIA_DAP_UNG_CLO1_CLO2.md](./DANH_GIA_DAP_UNG_CLO1_CLO2.md), bản báo cáo hiện tại (Câu 2 từ trang 47–68, dài ~22 trang) đã **hoàn thiện trọn vẹn cả 4 trụ cột của CLO2**, có chiều sâu kỹ thuật, phân tích rõ đánh đổi kiến trúc và **khớp gần như toàn bộ với mã nguồn thực tế** (đã khắc phục các mâu thuẫn lớn trước đây về quyền bucket `hls-videos`, phạm vi Versioning, không tự nhận có Object Lock/Lifecycle hay watchdog reset job treo `PROCESSING`).

Tuy nhiên, để đạt điểm tối đa và tránh bị trừ điểm hình thức hoặc hỏi vặn khi vấn đáp, vẫn còn một số lỗi cụ thể cần xử lý trước khi nộp.

---

## 1. Đánh giá chi tiết 4 trụ cột CLO2

| Trụ cột CLO2 | Mức đạt | Điểm mạnh đã có | Điểm còn thiếu / cần chỉnh |
| :--- | :---: | :--- | :--- |
| **1. Giải pháp sao lưu & bảo vệ dữ liệu** (tr. 49–55) | **Đạt tốt** | Phân loại rõ 3 nhóm tài sản (`raw-videos`, `hls-videos`, SQLite WAL + `system-backups`); trình bày sâu Reed-Solomon `EC:2` & HighwayHash, Versioning chọn lọc, sao lưu nóng `VACUUM INTO`, nhân bản DR cô lập 4 miền lỗi và ánh xạ chuẩn **3-2-1-1-0**. | Sơ đồ trang 53 ghi **sai số lượng nút** (`8 nodes` thay vì `4 nodes / 8 drives`); chưa có bảng tóm tắt RPO/RTO & chính sách theo từng nhóm dữ liệu. |
| **2. Bảo mật dữ liệu & bảo mật dịch vụ** (tr. 55–60) | **Đạt tốt** | Có Threat Model 5 nguy cơ, Defense-in-Depth, Presigned PUT SigV4 (`900s`), giải quyết mâu thuẫn DRM vs Edge Cache bằng `AES-128-CBC` + `AES-256-GCM` Envelope Encryption + Key Server `no-store`, `bcrypt` + JWT + OAuth HMAC-SHA256 `state`, RBAC 2 lớp, Rate Limit 3 vùng, Audit Log, và **có mục phân tích giới hạn bảo mật** thực tế. | Chênh nhẹ 2 chi tiết nhỏ với file cấu hình Nginx thực tế (CORS `*` và security headers trên bản Windows); chưa có bảng ma trận mối đe dọa – biện pháp kiểm soát. |
| **3. Kỹ thuật điều phối lưu lượng** (tr. 60–64) | **Đạt rất tốt** | Phân tách 3 mặt phẳng (Ingest / Control / Content Delivery), phân tích thuyết phục lý do chọn `least_conn` thay vì Round Robin / IP Hash, Passive Health Check, Edge Cache 2 tầng (RAM `20m` + Disk `levels=1:2`), `proxy_cache_lock on` chống Thundering Herd, hàng đợi transcode bất đồng bộ nguyên tử và ABR phía client (`hls.js`). | Sơ đồ 3 mặt phẳng chưa đánh số `Hình ...` và chưa dẫn chiếu trong đoạn văn. |
| **4. Quy trình khôi phục dịch vụ (DR)** (tr. 64–68) | **Đạt tốt** | Phân loại 4 cấp độ sự cố rõ ràng, Auto-Failover tầng biên (`backup`, 7 điều kiện `proxy_next_upstream` kể cả `http_404`), quy trình DR chuẩn 4 giai đoạn (đến bước Failback & hậu kiểm), diễn tập định kỳ và mở rộng Hybrid Multi-Cloud sang Amazon S3. | Chưa dẫn chiếu chéo sang kết quả đo kiểm thực tế ở Chương 3 (`RTO = 340 ms`, `Full Backup = 360 ms`, `TC06`) để gắn lý thuyết với thực nghiệm. |

---

## 2. Các lỗi cụ thể trong Câu 2 cần sửa trước khi nộp

1. **Sai thông số trên sơ đồ trang 53 (*"Sơ đồ đồng bộ và nhân bản dữ liệu sang cụm dự phòng"*):**
   - Hộp Tầng 1 đang ghi `MinIO Primary Cluster (8 nodes) EC:2`.
   - Trong khi văn bản trang 50–51 và [docker-compose.yml](../infra/docker-compose.yml#L8-L60) triển khai **4 nodes × 2 ổ = 8 ổ đĩa (drives)** (còn Windows Native là **4 ổ đĩa**). Cần sửa thành `MinIO Primary Cluster (4 nodes / 8 drives, EC:2)` để không tự mâu thuẫn.
   - Mũi tên `SQLite WAL -> VACUUM INTO Backup` đi qua `Periodic Sync (Batch)` cũng chưa khớp hẳn với văn bản (bản chụp đẩy song song theo yêu cầu, còn `mc mirror` mới là đồng bộ batch định kỳ).

2. **Bố cục ghép bài bị ngược vị trí `KẾT LUẬN` và `TÀI LIỆU THAM KHẢO`:**
   - Hiện tại `KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN` (trang 44) và `TÀI LIỆU THAM KHẢO` (trang 45) đang nằm **giữa báo cáo** (ngay trước Câu 2), còn cuối Câu 2 (trang 68) lại có thêm một mục `KẾT LUẬN` riêng.
   - **Cách sửa:** Dời `KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN` (gộp chung cả 2 câu) và `TÀI LIỆU THAM KHẢO` xuống **cuối cùng sau trang 68**.

3. **Thiếu đánh số đề mục, đánh số hình và thiếu bảng trực quan hóa ở Câu 2:**
   - Toàn bộ 4 mục lớn và 19 tiểu mục của Câu 2 (trang 49–68) đều để tiêu đề trơn, không đánh số (trong khi Câu 1 đánh số `1.1`, `2.1`, `3.1` rất đều).
   - 2 sơ đồ trong Câu 2 chưa được đánh số `Hình ...`, chưa có trong `DANH MỤC HÌNH VẼ` và chưa có câu gọi tên hình trong văn bản.
   - Câu 2 dài ~22 trang nhưng gần như toàn văn xuôi dài. Nên bổ sung **3 bảng tóm tắt** (Phân loại tài sản dữ liệu & RPO/RTO; Ma trận 5 mối đe dọa – phòng thủ; Bảng 4 cấp độ sự cố & hành động DR) và **dẫn chiếu trực tiếp tới kết quả thực nghiệm Chương 3** (`TC01–TC06`, `Bảng 3.4`: `Full Backup 360 ms`, `DR Restore 340 ms`, `Cache MISS → HIT`, `HTTP 401/403` Key Server) để tăng tính thuyết phục.

4. **Hai chi tiết nhỏ lệch nhẹ so với cấu hình Nginx thực tế (dễ bị hỏi khi vấn đáp):**
   - **CORS:** Trang 59 viết *"cấu hình chia sẻ tài nguyên chéo nguồn chặt chẽ cho nhánh luồng phát video"*, nhưng thực tế cả [nginx.win.template.conf](../infra/nginx/nginx.win.template.conf#L88-L111) và [nginx.docker.conf](../infra/nginx/nginx.docker.conf#L114-L140) đang đặt `Access-Control-Allow-Origin '*'`. Nên sửa câu chữ thành *"cấu hình CORS giới hạn phương thức (`GET, HEAD, OPTIONS`) và tiêu đề được phép cho nhánh luồng phát video"* (hoặc siết origin trong file cấu hình).
   - **Security Headers:** Trang 59 nhắc `X-Frame-Options` và `X-Content-Type-Options` — hai header này có ở [nginx.docker.conf](../infra/nginx/nginx.docker.conf#L56-L57) nhưng **chưa có** trong [nginx.win.template.conf](../infra/nginx/nginx.win.template.conf). Nếu demo trên Windows nên bổ sung 2 dòng này vào file template hoặc chú thích rõ.

---

## 3. Checklist nhanh các lỗi ở phần còn lại của bài (tránh mất điểm oan)

- [ ] **Đồng nhất tên nhóm:** Trang bìa ghi **Nhóm 8**, nhưng Bảng phân công nhiệm vụ (trang 6) đang ghi **"nhóm 10"**.
- [ ] **Thay ảnh `Hình 3.1` (trang 35):** Ảnh chụp màn hình đăng nhập đang dùng ảnh chân dung chính trị gia (Benjamin Netanyahu), còn dính thanh tab trình duyệt cá nhân và tooltip `theanh228922@gmail.com` — nên đổi sang ảnh minh họa giáo dục/PTIT và cắt bỏ thanh tab trình duyệt.
- [ ] **Sửa tham chiếu chéo & số hiệu bị gãy ở Câu 1 / Chương 3:**
  - `Hình 1.1` ở Mục `2.2` → sửa thành **Hình 2.1**.
  - `Hình 2.2, Hình 2.3 và Hình 2.4` ở Mục `2.3.1` → sửa thành **Hình 2.3, Hình 2.4 và Hình 2.5**.
  - `Hình 4.2` ở Mục `3.3.2` → sửa thành **Hình 3.2**.
  - `Bảng 4.3` ở Mục `3.4` → sửa thành **Bảng 3.3** (và rà soát `Bảng 3.2` đang bị nhảy cóc).
  - `Bảng 4.4 và hình 4.8` ở Mục `3.4.3` → sửa thành **Bảng 3.4 và Hình 3.8**.
  - Mục `3.4.2` nhắc **`Đoạn mã 4.2`** và Mục `3.4.4` nhắc **`Đoạn mã 4.3`** nhưng chưa có nội dung đoạn mã trong bài → cần bổ sung đoạn mã hoặc bỏ/đổi cách gọi tên.
  - Tài liệu tham khảo bị nhảy số (`[1]–[5]` rồi nhảy sang `[8], [11], [13]–[17], [22]–[30]`) → đánh lại số liên tục `[1]` đến `[20]`.
- [ ] **Bổ sung ảnh chụp màn hình trình phát HLS (`HlsEncryptedPlayer`):** Chụp giao diện xem video thể hiện giải mã `HLS AES-128`, chọn mức `360p/720p/1080p` và thông số `Nginx Cache: HIT`.
