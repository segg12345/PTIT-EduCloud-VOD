# Kết quả kiểm tra XML (cỡ chữ, phông chữ, lề) và chuẩn hóa báo cáo — PTIT EduCloud VOD

> **Đề tài:** Nghiên cứu, thiết kế hệ thống phát video bài giảng theo yêu cầu trên nền tảng điện toán đám mây tương thích chuẩn AWS S3 (**PTIT EduCloud VOD**)  
> **File gốc được kiểm tra:** `docs/final (2).docx` (Nhóm 8, 68 trang)  
> **File đã chuẩn hóa tự động:** `docs/final_chuan_hoa.docx`  
> **Ngày kiểm tra:** `2026-12-06`

---

## Phần A. Kết quả kiểm tra XML thực tế trên `docs/final (2).docx`

### 1. Phông chữ (`styles.xml`, `theme1.xml`, `document.xml`)
- `theme1.xml` đặt `majorFont` là **Calibri**, còn `docDefaults` / `Normal` đặt **Times New Roman**. Do các style `Heading1–3`, `hinh`, `bang` và nhiều run dùng `majorHAnsi`, toàn bài bị chia đôi phông chữ:
  - **Times New Roman (`49.600` ký tự ngoài bảng):** chỉ xuất hiện ở `TÀI LIỆU THAM KHẢO` và phần thân văn bản `Câu 2`.
  - **Calibri qua `majorHAnsi` (`46.698` ký tự ngoài bảng):** toàn bộ Trang bìa, Phụ lục 6, Mục lục, Phần đầu, Chương 1, Chương 2, Chương 3, tất cả các bảng (`Bảng 1–12, 14`) và toàn bộ `Heading 1–3` (kể cả trong `Câu 2`).
  - **Consolas (`9pt`):** dùng cho 2 khung `Đoạn mã` (hợp lý cho log và biến môi trường).

### 2. Cỡ chữ (`pt`) — Các vị trí bị lệch
- Phần lớn thân bài là `13pt` (`94.592` ký tự), nhưng phát hiện nhiều điểm không đồng nhất:
  - **Trang bìa:** Dòng `HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG` bị gán nhầm style `hinh` (cỡ **`12pt`**, không đậm, căn trái); `BÁO CÁO BÀI TIỂU LUẬN CUỐI KỲ`, `MÔN HỌC`, `MÃ MÔN HỌC` chỉ ở **`13pt`** và căn trái (đẩy bằng phím Space).
  - **Tiêu đề `MỤC LỤC`:** cỡ **`15pt`**, căn trái (lệch với `Heading 1` `14pt`).
  - **Tên Bảng & Hình:** Style `hinh`/`bang` định nghĩa `12pt`, nhưng đa số tên Hình (`Hình 2.1`–`3.8`) và `Bảng 3.4` bị ép thủ công lên `13pt`, riêng `Bảng 3.3` giữ `12pt`.
  - **`Bảng 3.1`:** gán style `Normal` (`13pt`, căn trái) thay vì `bang` nên bị sót khỏi `DANH MỤC BẢNG BIỂU`.
  - **2 sơ đồ ở Câu 2:** dùng `Normal` (`13pt`) và chưa đánh số `Hình ...`, không có trong `DANH MỤC HÌNH VẼ`; 2 dòng `Nguồn:` của Câu 2 ở `13pt` trong khi Chương 2–3 là `12pt`.
  - **Chữ trong bảng (`Bảng 1–12, 14`):** đang để `13pt`, khá chật ở các bảng nhiều cột.
  - **Lỗi run vặt:** đoạn `P117` (*"Điểm cốt lõi tạo nên độ bền dữ liệu..."*) chứa 1 khoảng trắng cỡ `10.5pt`.

### 3. Giãn dòng, Thụt đầu dòng & Căn lề đoạn văn
- Toàn bài lẫn lộn **3–4 kiểu định dạng đoạn văn**:
  - **121 đoạn dùng style `NoSpacing`:** giãn dòng `1.5` (`line=360`), `before=6pt`, `after=6pt`, thụt đầu dòng `1.27 cm`, căn đều 2 bên (`both`).
  - **Một cụm đoạn Chương 3 (`P253` trở đi):** giãn dòng `1.35` (`line=324`), `after=6pt`, thụt đầu dòng `1.0 cm`.
  - **Nhiều đoạn `Normal` ở Chương 1, 2, 3:** dính `docDefaults` giãn dòng `1.15` (`line=276`), `after=10pt`, căn trái (`left`), không thụt đầu dòng.
- **Căn lề `Heading 1` không đều:** Câu 1 căn giữa, Câu 2 căn trái.
- **71 đoạn văn rỗng:** nhiều chuỗi Enter liên tiếp (`14` dòng ở bìa, `10` dòng trước `DANH MỤC HÌNH VẼ`, `15` dòng trước `THUẬT NGỮ VIẾT TẮT`) thay cho `Page Break`.

### 4. Khổ giấy, Lề trang, Bảng & Hình tràn lề
- **Section 2 (Nội dung chính):** Khổ A4 (`21.0 × 29.7 cm`), lề trên `2.5 cm`, dưới `2.5 cm`, trái `3.0 cm`, phải `2.0 cm` (vùng in hợp lệ rộng **`16.0 cm`**) — đạt chuẩn PTIT. Đánh số trang Ả Rập liên tục từ Phụ lục 6 (`1 → 68`).
- **Section 1 (Trang bìa):** Lề trên `2.08 cm`, trái `2.75 cm`, phải `1.25 cm`, **lề dưới chỉ `0.49 cm`**, khung bìa rộng **`17.45 × 27.05 cm`** dễ bị cắt mép khi in.
- **Các đối tượng tràn khỏi bề rộng vùng in `16.0 cm`:**
  - `Bảng 1.5` (đối sánh AWS): **`16.74 cm`**
  - `Bảng 2.1` (đặc tả yêu cầu): **`16.24 cm`**
  - `Bảng phân công nhiệm vụ`: **`16.22 cm`**
  - Bảng tiêu đề Đề thi (Phụ lục 6): **`16.15 cm`**
  - `Hình 2.3` (Pha 1 – Tải video): **`16.37 cm`**
  - Đường kẻ ngang (`Image 2`): **`16.63 cm`**
- **Toàn bộ 15 bảng đều tắt `Repeat Header Rows` (`tblHeader=False`).**

---

## Phần B. Các mục đã được tự động chuẩn hóa trong `docs/final_chuan_hoa.docx`

> **Lưu ý khi mở file chuẩn hóa:** Khi mở `docs/final_chuan_hoa.docx` trong Microsoft Word, bấm **Yes** nếu có hộp thoại cập nhật trường (hoặc nhấn **`Ctrl + A`** → **`F9`** → *Update entire table*) để Word cập nhật lại toàn bộ số trang cho `MỤC LỤC`, `DANH MỤC BẢNG BIỂU` và `DANH MỤC HÌNH VẼ`.

- [x] **Đồng bộ 100% phông `Times New Roman`** trên `theme1.xml`, `styles.xml` và toàn bộ `document.xml` (giữ `Consolas 9pt` cho 2 khối `Đoạn mã`).
- [x] **Chuẩn hóa trang bìa (Section 1):** Sửa `HỌC VIỆN...` từ style `hinh` về `14pt` đậm căn giữa; chuẩn hóa `KHOA VIỄN THÔNG 1` (`14pt`), `BÁO CÁO BÀI TIỂU LUẬN CUỐI KỲ` (`18pt`), `MÔN HỌC` / `MÃ MÔN HỌC` (`14pt`), thông tin nhóm & `Hà Nội – 2026` (`13pt`) đều căn giữa bằng `jc="center"` (bỏ khoảng trắng thừa); chỉnh lề bìa dưới/phải lên `1.5 cm` và co khung viền bìa về `16.8 × 26.04 cm`.
- [x] **Chuẩn hóa thân bài & tiêu đề (Section 2):** Toàn bộ đoạn văn nội dung về `Times New Roman 13pt`, giãn dòng `1.5` (`line=360`), `after=6pt`, căn đều hai bên (`both`), thụt đầu dòng `1.27 cm` (gạch đầu dòng `•` dùng `hanging=0.63 cm`); `Heading 1` cỡ `14pt` đậm căn giữa; `Heading 2` cỡ `13pt` đậm; `Heading 3` cỡ `13pt` đậm nghiêng; tiêu đề `MỤC LỤC` về `14pt` đậm căn giữa; xóa lỗi khoảng trắng `10.5pt` tại `P117`.
- [x] **Chuẩn hóa Bảng, Hình & Nguồn:** `bang` thống nhất `12pt` đậm căn giữa (đã gán style `bang` cho `Bảng 3.1` để tự lên `DANH MỤC BẢNG BIỂU`); `hinh` và `Nguồn:` thống nhất `12pt` nghiêng căn giữa; tách ảnh `Hình 3.3` ra khỏi đoạn văn bản; co toàn bộ bảng và hình ở Section 2 về tối đa **`16.0 cm`**; bật **`Repeat Header Rows`** (`tblHeader`) và `cantSplit` cho tất cả các bảng dữ liệu; đưa cỡ chữ trong bảng nội dung về **`12pt`**.
- [x] **Sắp xếp lại bố cục chuẩn & đánh số Câu 2:**
  - Chuyển `Câu 1...` + `Nhóm thực hiện chủ đề:...` từ trước `MỤC LỤC` xuống ngay trước `CHƯƠNG 1`.
  - Chuyển `KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN` và `TÀI LIỆU THAM KHẢO` từ giữa bài xuống cuối cùng sau phần Câu 2; đổi `KẾT LUẬN` cuối Câu 2 thành `4.5. KẾT LUẬN PHẦN 2`.
  - Đánh số thống nhất cho Câu 2 (`4.1.`–`4.5.` và `4.1.1.`–`4.4.4.`), bổ sung dấu chấm thiếu ở `1.8.` và `1.8.1.`–`1.8.5.`, xóa các chuỗi Enter rỗng và thay bằng `pageBreakBefore`.
- [x] **Sửa đánh số, tham chiếu chéo & chính tả tự động:**
  - Sửa `nhóm 10` → `nhóm 8`; chuẩn hóa `Bảng 1.`, `Bảng 1.5. Đối sánh...`, `Bảng 3.2.`, `Bảng 3.3.`, `Đoạn mã 3.1.`, `Đoạn mã 3.2.`, `Hình 4.1.`, `Hình 4.2.`.
  - Sửa các tham chiếu chéo: `(Hình 1.1)` → `(Hình 2.1)`, `Hình 2.2, Hình 2.3 và Hình 2.4` → `Hình 2.3, Hình 2.4 và Hình 2.5`, `Bảng 4.3` → `Bảng 3.2`, `Bảng 4.4 và hình 4.8` → `Bảng 3.3 và Hình 3.8`, `Đoạn mã 4.2` → `Đoạn mã 3.1`, `Đoạn mã 4.3` → `Đoạn mã 3.2`, sửa câu dẫn ở Mục `2.4`.
  - Sửa các lỗi văn bản: `bảng1.` → `Bảng 1.`, `720pvà` → `720p và`, `Véc-tơ khởi tạo ngẫu` → `Véc-tơ khởi tạo ngẫu nhiên`, `giữa trạng thái MISS,` → `giữa trạng thái MISS và HIT,`, `quản trị viên.Hệ thống` → `quản trị viên. Hệ thống`, `dung lượng lớn .Control Plane` → `dung lượng lớn. Control Plane`, `Chức năng(` / `Phi chức năng(`, hoàn thiện câu cụt ở Mục `3.3.5`, chuẩn hóa `kĩ thuật` → `kỹ thuật`, `phần trăm` (sau số) → `%`, `megabyte` (sau số) → `MB`, và sửa lỗi khoảng trắng quanh dấu phẩy/chấm.

---

## Phần C. Các mục còn lại cần chỉnh sửa thủ công (liên quan đến ảnh & nội dung)

- [ ] **Trang bìa:** Bổ sung **tên đề tài** đầy đủ lên trang bìa (hiện chỉ có tên môn học và mã môn học).
- [ ] **Phụ lục 6:** Kiểm tra lại dòng mẫu `(Ban hành kèm theo Quyết định số:         /QĐ-ĐHM ngày     tháng    năm 2023 của Học viện công nghệ bưu chính viễn thông )` (mã `ĐHM`, viết hoa tên Học viện, bỏ khoảng trắng trước `)`).
- [ ] **Hình 3.1 (Giao diện đăng nhập) — ưu tiên thay gấp:** Thay ảnh chân dung Thủ tướng Israel Benjamin Netanyahu + cờ Israel và xóa tooltip Gmail cá nhân (`theanh228922@gmail.com`) bằng ảnh minh họa giáo dục/công nghệ phù hợp với PTIT.
- [ ] **Cắt gọn (crop) ảnh chụp màn hình (Hình 3.1 – 3.7):** Cắt bỏ thanh tab trình duyệt cá nhân, thanh Bookmark và thanh Taskbar Windows 11 để hình sắc nét và gọn gàng hơn.
- [ ] **Xuất lại sơ đồ Draw.io sạch (Hình 2.1–2.4, Hình 2.6, Hình 4.1, Hình 4.2):**
  - Tắt nền lưới ô vuông (**Grid**) và đường kẻ đứt chia trang khi xuất PNG.
  - Bỏ khung chọn màu xanh (dấu `x` xanh / mũi tên hover) dính trên **Hình 2.4** và **Hình 2.6**.
  - Sửa **Hình 2.6**: mở rộng khung để không cắt sát chữ `WATCH_PROGRESS`, bỏ mũi tên cam ở mép trái, nối bảng `SYSTEM_EVENTS` và bổ sung cột khóa chính/khóa ngoại (`PK/FK`).
  - Sửa **Hình 2.2**: thay tên định danh code (`AWS_STORAGE`, `PTIT_DB`...) bằng tên dịch vụ thực (`Amazon S3 → MinIO`, `MediaConvert → FFmpeg Worker`, `RDS → SQLite WAL`, `KMS/IAM/WAF → Envelope Encryption / JWT / Nginx Rate Limit`...) và bỏ nhãn `S3 / HTTP` đặt sai trên cặp DB/Security.
  - Sửa **Hình 4.1**: sửa `8 nodes` thành `4 nodes / 8 drives, EC:2` cho khớp với văn bản và `docker-compose.yml`.
- [ ] **Đồng bộ lại số liệu giữa văn bản và ảnh Chương 3:**
  - Mục `3.3.2` văn bản ghi tài khoản *quản trị* và *4 tầng kiến trúc*, nhưng **Hình 3.2** là màn hình tài khoản **STUDENT (`Trần Hoàng Anh`)**.
  - Đồng bộ lại số video / số đối tượng / dung lượng giữa văn bản (`4 video`), **Hình 3.3** (`5 video`), **Hình 3.4** (`202 objects`, `116.74 MB`), **Hình 3.5–3.6** (`65 objects`, `70.0 MiB` vs `48.2 MiB`), và **Hình 3.8** (`102.52 MB`).
- [ ] **Bổ sung bảng tóm tắt ở Câu 2 & đánh số trang La Mã:** Nên chèn thêm 2–3 bảng tóm tắt ở Câu 2 (bảng RPO/RTO theo nhóm tài sản, ma trận Threat–Control, bảng 4 cấp độ sự cố DR) và tách đánh số trang La Mã (`i, ii, iii...`) cho phần đầu trước Chương 1 nếu giảng viên yêu cầu chặt theo mẫu đồ án.
