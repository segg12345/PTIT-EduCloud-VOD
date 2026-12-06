# Kết quả kiểm tra cỡ chữ và cách trình bày báo cáo — PTIT EduCloud VOD

> **Đề tài:** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng điện toán đám mây tương thích chuẩn AWS S3 (**PTIT EduCloud VOD**)  
> **Đối tượng kiểm tra:** Bản báo cáo tiểu luận ghép mới nhất (Nhóm 8, 68 trang, gồm Câu 1 và Câu 2)  
> **Ngày kiểm tra:** `2026-12-06`

---

## Lưu ý về phạm vi kiểm tra cỡ chữ & định dạng Word gốc (XML)

- Bản báo cáo đính kèm trong cuộc hội thoại được chuyển sang văn bản và hình ảnh nên **chưa đọc được trực tiếp thông số XML gốc của Word** (cỡ chữ cụ thể `13pt/14pt`, phông `Times New Roman`, giãn dòng `1.3/1.5`, căn lề trang).
- Trong repository hiện chỉ có hai tệp `.docx` bản cũ là `Bao_cao_Tieu_luan_Dien_toan_Dam_may_PTIT_EduCloud_VOD.docx` và `docs/PHAN_2_CLO2_LY_THUYET.docx`, chưa có bản ghép mới nhất (Nhóm 8, 68 trang).
- Nếu cần quét tự động đến từng đoạn văn (phát hiện đoạn lệch cỡ chữ, sai phông, lệch lề, giãn dòng không đều), hãy chép tệp `.docx` bản mới nhất vào thư mục gốc `D:\Cloud_Computing` để kiểm tra XML trực tiếp.
- Riêng qua rà soát cấu trúc, văn bản và hình ảnh hiện có, báo cáo **chưa sẵn sàng để nộp ngay** do còn nhiều lỗi bố cục, đánh số, mâu thuẫn số liệu và hình ảnh cần khắc phục theo danh sách dưới đây.

---

## 1. Lỗi nghiêm trọng về Bố cục & Cấu trúc (ưu tiên xử lý trước)

- [ ] **Đặt sai vị trí `Câu 1`:** Dòng `Câu 1. Kiến trúc đề xuất...` hiện nằm ở **trang 2**, đứng **trước cả** `MỤC LỤC`, `BẢNG PHÂN CÔNG NHIỆM VỤ` (trang 6), `LỜI MỞ ĐẦU` (trang 7), `DANH MỤC BẢNG BIỂU` (trang 8), `DANH MỤC HÌNH VẼ` (trang 9) và `THUẬT NGỮ VIẾT TẮT` (trang 10).
- [ ] **Đặt `TÀI LIỆU THAM KHẢO` và `KẾT LUẬN` ở giữa bài:** `TÀI LIỆU THAM KHẢO` đang nằm tại **trang 45** — sau Câu 1 và **trước Câu 2 (trang 47)**, đồng thời báo cáo có **2 mục Kết luận** tách rời (trang 44 và trang 68).
  - **Thứ tự chuẩn đề xuất:** `Trang bìa` → `Phụ lục 6 (Đề thi)` → `Bảng phân công nhiệm vụ` → `Lời mở đầu` → `Mục lục` → `Danh mục bảng biểu` → `Danh mục hình vẽ` → `Thuật ngữ viết tắt` → `Tổng quan đề tài` → **Phần 1 / Câu 1 (Chương 1–3)** → **Phần 2 / Câu 2 (Chương 4 hoặc đánh số mục thống nhất)** → `Kết luận và hướng phát triển chung` → `Tài liệu tham khảo` (đặt cuối cùng).
- [ ] **Câu 1 và Câu 2 không đồng nhất quy cách đánh số:** Câu 1 đánh số theo `CHƯƠNG 1`, `1.1.`, `1.2.`..., nhưng sang **Câu 2 (trang 47–68)** toàn bộ các mục lớn và tiểu mục không có số chương/số mục (chỉ dùng chữ IN HOA và tiêu đề trơn), lộ rõ việc ghép từ hai tệp riêng biệt.
- [ ] **Không đều dấu chấm sau số mục trong Chương 1:** Các mục `1.1.`–`1.7.` và `1.9.` có dấu chấm sau số, nhưng `1.8`, `1.8.1`–`1.8.5` bị thiếu dấu chấm.
- [ ] **Kiểm tra khoảng trắng / ngắt trang ở Mục lục:** Mục lục bắt đầu ở trang 2 nhưng tới trang 6 mới vào `BẢNG PHÂN CÔNG NHIỆM VỤ`; cần kiểm tra lại xem Mục lục có bị giãn dòng quá lớn hoặc dư trang trắng ở trang 3–5 không.

---

## 2. Lỗi nghiêm trọng về Hình ảnh & Mâu thuẫn số liệu

- [ ] **Hình 3.1 (Giao diện đăng nhập) — cần thay gấp:** Ảnh minh họa bên phải đang là ảnh chân dung Thủ tướng Israel Benjamin Netanyahu cùng cờ Israel và bị dính **tooltip Gmail cá nhân** (`thế anh lê (theanh228922@gmail.com) is signed in`) đè giữa hình. Cần thay bằng hình ảnh chủ đề giáo dục/công nghệ phù hợp với PTIT.
- [ ] **Chưa cắt gọn (crop) ảnh chụp màn hình (Hình 3.1 – 3.7):** Các ảnh chụp còn dính toàn bộ thanh tab trình duyệt cá nhân (~20 tab như Gmail, YouTube, Agoda...), thanh Bookmark và thanh Taskbar Windows 11 (Hình 3.5–3.7). Cần cắt chỉ giữ phần giao diện ứng dụng để báo cáo gọn gàng và chữ rõ hơn khi in A4.
- [ ] **Lỗi xuất ảnh từ Draw.io:**
  - **Hình 2.4** (hộp `2. Tạo khóa bảo vệ DRM`) và **Hình 2.6** (hình thoi `Gắn video`) **dính nguyên khung chọn màu xanh (dấu `x` xanh và mũi tên hover)** của Draw.io.
  - **Hình 2.6** bị cắt sát chữ `WATCH_PROGRESS` ở mép phải và dính thanh/mũi tên màu cam ở mép trái; bảng `SYSTEM_EVENTS` nằm tách rời không liên kết, chưa thể hiện cột khóa chính/khóa ngoại (PK/FK) dù chú thích là *Lược đồ cơ sở dữ liệu quan hệ 7 bảng*.
  - Các hình **Hình 2.1, 2.2, 2.3, 2.4, 2.6** và **2 sơ đồ ở Câu 2** còn để nguyên **nền lưới ô vuông (Grid)** và đường nét đứt chia trang của Draw.io; cần tắt Grid và xuất nền trắng sạch.
  - **Hình 2.2 (`Ánh xạ kiến trúc AWS...`):** Dùng tên biến thô (`AWS_STORAGE`, `PTIT_DB`...), dùng ký hiệu quan hệ `—||—` của ERD và **mọi đường nối đều ghi `S3 / HTTP`** (ghi `S3 / HTTP` cho cặp DB và Security là sai bản chất kỹ thuật). Cần đổi sang tên dịch vụ cụ thể (`Amazon S3 → MinIO`, `MediaConvert → FFmpeg Worker`, `RDS → SQLite WAL`, `KMS/IAM/WAF → Envelope Encryption / JWT / Nginx Rate Limit`...).
- [ ] **Hình 3.3 bị dính liền cuối dòng văn bản:** Chữ `...1080p.` kết thúc đoạn và ảnh nằm ngay sau dấu chấm, thiếu ngắt dòng trước khi chèn hình.
- [ ] **Mâu thuẫn giữa văn bản và ảnh chụp trong Chương 3:**
  - **Mục 3.3.2 & Hình 3.2:** Văn bản mô tả *"đăng nhập bằng tài khoản quản trị... hiển thị 4 tầng kiến trúc"*, nhưng Hình 3.2 thực tế lại là màn hình Dashboard tiến độ của tài khoản **STUDENT (`Trần Hoàng Anh - B22DCKH`)**, không có phần 4 tầng kiến trúc.
  - **Lệch số lượng video và đối tượng qua các phần:**
    - Văn bản mục 3.3 và 3.3.3 ghi **4 video / 4 luồng HLS**, nhưng **Hình 3.3** hiển thị **5 video / 5 luồng HLS**.
    - **Hình 3.4** hiển thị `hls-videos: 202 objects (116.74 MB)`, `raw-videos: 5 objects (136.42 MB)`, `system-backups: 4 objects`.
    - **Hình 3.5 & 3.6** lại là ảnh chụp ở thời điểm khác với `hls-videos: 65 objects` (dung lượng lệch giữa Primary `70.0 MiB` và DR `48.2 MiB`), `raw-videos: 2 objects (28.3 MiB)`, còn **Hình 3.8** ghi `raw-videos: 102.52 MB (4 video)`.
    - Cần chụp lại đồng bộ tại cùng một mốc thử nghiệm hoặc chú thích rõ từng đợt đo.

---

## 3. Lỗi đánh số Bảng, Hình, Đoạn mã & Tham chiếu chéo

- [ ] **Mâu thuẫn tên nhóm:** Bìa và Bảng phân công ghi **Nhóm 8**, nhưng `DANH MỤC BẢNG BIỂU` (trang 8) vẫn ghi **`nhóm 10`**.
- [ ] **Còn sót số "Chương 4" cũ trong Chương 3:**
  - Mục 3.3.2 ghi `(Hình 4.2)` → sửa thành **`(Hình 3.2)`**.
  - Mục 3.4 ghi `Bảng 4.3 tổng hợp...` → bảng hiện ghi **`Bảng 3.3`** (nên đánh lại thành **`Bảng 3.2`**).
  - Mục 3.4.2 ghi `Đoạn mã 4.2` (cả trong đoạn dẫn và tiêu đề) → sửa thành **`Đoạn mã 3.1`**.
  - Mục 3.4.3 ghi `Bảng 4.4 và hình 4.8` → sửa thành **`Bảng 3.4 và Hình 3.8`** (hoặc **`Bảng 3.3`** nếu đánh nối tiếp từ `Bảng 3.2`).
  - Mục 3.4.4 ghi `Đoạn mã 4.3` → sửa thành **`Đoạn mã 3.2`**.
- [ ] **Thiếu mục và nhảy số trong Danh mục:**
  - `Bảng 3.1` (trang 34) **bị thiếu hoàn toàn** trong `DANH MỤC BẢNG BIỂU`.
  - Bảng trong Chương 3 nhảy từ `Bảng 3.1` sang `Bảng 3.3` (thiếu `Bảng 3.2`).
  - `Bảng 1.5 Bảng đối sánh với kiến trúc tham chiếu AWS`: thiếu dấu chấm sau `1.5` và lặp từ `Bảng` hai lần.
  - Mục 2.2 tham chiếu `(Hình 1.1)` → sửa thành **`(Hình 2.1)`**.
  - Mục 2.3.1 tham chiếu `Hình 2.2, Hình 2.3 và Hình 2.4` cho 3 pha → thực tế 3 pha tương ứng **`Hình 2.3, Hình 2.4 và Hình 2.5`**.
  - **2 sơ đồ trong Câu 2** (`Sơ đồ đồng bộ và nhân bản dữ liệu sang cụm dự phòng`, `Mô hình phân tách ba mặt phẳng truyền dẫn và tối ưu phân phối biên của hệ thống`) **chưa đánh số `Hình ...`**, chưa có trong `DANH MỤC HÌNH VẼ` và chưa được dẫn chiếu bằng số hình trong văn bản.
  - **Thiếu dòng `Nguồn:`** dưới Hình 2.6 và Hình 3.8; cách viết dòng `Nguồn:` chưa đồng nhất (`Nhóm thực hiện tổng hợp và minh họa` vs `Nhóm tự tổng hợp và thực hiện`).
- [ ] **Sai dẫn chiếu chương ở Mục 2.4 (Kết luận chương 2):** Đoạn văn ghi *"là cơ sở để phân tích vai trò từng công nghệ ở Chương 3"*, nhưng Chương 3 là `THỬ NGHIỆM VÀ ĐÁNH GIÁ` (phần phân tích công nghệ nằm ở mục `1.8` Chương 1).

---

## 4. Lỗi Trang bìa, Chính tả, Dấu câu & Định dạng văn bản

- [ ] **Trang bìa:**
  - **Thiếu tên đề tài** trên trang bìa (hiện mới có tên môn học và mã môn học).
  - Căn giữa các dòng (`  MÔN HỌC`, `             Nhóm 8:`, `       Hà Nội – 2026`) bằng dấu cách thủ công; cần thay bằng căn giữa chuẩn (`Center Align`) của Word để không bị lệch khi mở trên máy khác hoặc xuất PDF.
- [ ] **Phụ lục 6 (trang 2):** Còn dòng biểu mẫu chưa chỉnh sửa `/QĐ-ĐHM ngày     tháng    năm 2023 của Học viện công nghệ bưu chính viễn thông )` (cần kiểm tra mã `ĐHM`, viết hoa tên Học viện, bỏ khoảng trắng trước dấu `)`).
- [ ] **Lỗi chữ bị cụt / thiếu ý:**
  - Bảng `THUẬT NGỮ VIẾT TẮT`: dòng `IV` ghi `Véc-tơ khởi tạo ngẫu` → thiếu chữ **`nhiên`**.
  - `Bảng 1.4` dòng `Latency`: `giữa trạng thái MISS,` → thiếu **`và HIT`**.
  - Mục `3.3.5`: câu *"Trên cụm dự phòng độc lập, đúng hai vùng phục vụ khôi phục dịch vụ."* bị cụt vị ngữ.
- [ ] **Đoạn mã 4.2 & 4.3 bị dính thành một khối không ngắt dòng:** Log kiểm toán (`...lecture-cloud-1080p.mp42026-11-29T...`) và biến môi trường (`...phải thay đổiS3_REGION=...`) đang bị dồn liền dòng; cần tách mỗi bản ghi/biến một dòng riêng và dùng phông chữ đơn cách (`Consolas` / `Courier New`, `9–10pt`).
- [ ] **Lỗi dấu cách, chính tả và tính nhất quán:**
  - Dính chữ / thừa khoảng trắng trước dấu câu: `bảng1.`, `720pvà`, `quản trị viên.Hệ thống`, `dung lượng lớn .Control Plane`, `Chức năng(Sinh viên)`, `Phi chức năng(Tương thích S3)`, `tự phục vụ theo yêu cầu , truy cập... ,gom nhóm...`.
  - Không đồng nhất chính tả `kĩ thuật` (tiêu đề Câu 2) và `kỹ thuật` (trong nội dung).
  - Câu 1 dùng ký hiệu chuẩn (`100%`, `50%`, `MB`, `ms`), trong khi Câu 2 viết hoàn toàn bằng chữ (`100 phần trăm`, `33,3 phần trăm`, `20 megabyte`...); nên chuẩn hóa dùng `%`, `MB`, `ms` thống nhất toàn bài.
- [ ] **Mật độ văn bản Câu 2:** Phần Câu 2 (~22 trang) chủ yếu là các đoạn văn dài liên tiếp, chưa có bảng tóm tắt; nên bổ sung 2–3 bảng tổng hợp (ví dụ: phân loại 3 nhóm tài sản dữ liệu & RPO/RTO, ma trận phòng thủ theo mối đe dọa, 3 vùng Rate Limit Nginx, 4 cấp độ sự cố DR) để dễ đọc và đối chiếu khi chấm bài.

---

## 5. Checklist chuẩn cỡ chữ, phông chữ & định dạng tiểu luận PTIT

| Thành phần | Quy chuẩn khuyến nghị (PTIT) |
| :--- | :--- |
| **Khổ giấy & Căn lề** | Khổ A4; lề trái **3,0–3,5 cm** (để đóng gáy), phải **2,0 cm**, trên **2,0–2,5 cm**, dưới **2,0–2,5 cm**. |
| **Phông chữ toàn bài** | **Times New Roman** (riêng khối mã nguồn/log dùng `Consolas` hoặc `Courier New`, `9–10pt`). |
| **Văn bản nội dung (Body)** | Cỡ **13pt**, giãn dòng **1.3 – 1.5 lines**, căn đều hai bên (*Justify*), `Spacing After: 6pt`, thụt đầu dòng `1,0 – 1,27 cm` đồng nhất. |
| **Tiêu đề Chương (Heading 1)** | Cỡ **14pt – 16pt**, **IN HOA, ĐẬM**, căn giữa hoặc trái đồng nhất, luôn bắt đầu ở **trang mới** (`Page Break`). |
| **Mục cấp 2 (`1.1.`, `2.1.`)** | Cỡ **13pt – 14pt**, **Đậm**, chữ thường. |
| **Mục cấp 3 (`1.8.1.`)** | Cỡ **13pt**, **Đậm + Nghiêng** (hoặc Đậm), chữ thường. |
| **Tên Bảng & Nội dung Bảng** | Tên bảng đặt **phía trên bảng** (`12–13pt`, Đậm/Nghiêng nhất quán); chữ trong bảng `11–12pt`, dòng tiêu đề tô nền nhạt và bật *Repeat Header Rows* nếu bảng qua trang. |
| **Tên Hình & Nguồn** | Đặt **phía dưới hình**, căn giữa (`12–13pt`, Nghiêng hoặc Đậm); dòng `Nguồn:` cỡ `11–12pt`, Nghiêng. |
| **Đánh số trang** | Không đánh số trang bìa; phần đầu (Lời mở đầu → Danh mục) dùng số La Mã (`i, ii, iii...`); từ Chương 1 đến hết dùng số Ả Rập (`1, 2, 3...`). |
