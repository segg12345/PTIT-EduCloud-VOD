# PHẦN 2 [CLO2]: CÁC GIẢI PHÁP SAO LƯU, BẢO MẬT DỮ LIỆU VÀ DỊCH VỤ, KỸ THUẬT ĐIỀU PHỐI LƯU LƯỢNG VÀ QUY TRÌNH KHÔI PHỤC DỊCH VỤ

## DẪN NHẬP PHẦN 2

Nếu như Phần 1 [CLO1] tập trung xác lập nền tảng lý thuyết, phân tích yêu cầu, thiết kế kiến trúc hệ thống phát video bài giảng theo yêu cầu tương thích chuẩn AWS S3 (PTIT EduCloud VOD) và đánh giá ưu, nhược điểm của tổ hợp dịch vụ công nghệ đám mây lựa chọn (MinIO, FFmpeg Worker, Node.js/Express, SQLite WAL và Nginx Edge Gateway), thì Phần 2 [CLO2] giải quyết bài toán cốt lõi thứ hai của kỹ thuật vận hành hệ thống điện toán đám mây: **làm thế nào để hệ thống duy trì độ bền vững dữ liệu, bảo vệ toàn vẹn học liệu và dịch vụ, phân phối lưu lượng ổn định dưới tải truy cập bất đối xứng cao, đồng thời bảo đảm khả năng khôi phục dịch vụ nhanh chóng khi xảy ra sự cố hay thảm họa hạ tầng**.

Trong môi trường giáo dục đại học quy mô lớn, đặc thù của một hệ thống Video-on-Demand (VOD) đặt ra những thách thức vận hành khác biệt hoàn toàn so với các hệ thống thông tin quản lý truyền thống. Thứ nhất, dữ liệu bài giảng mang tính lưỡng cực rõ rệt: kho lưu trữ đối tượng (Object Storage) chứa hàng chục đến hàng trăm nghìn tệp nhị phân dung lượng lớn (video gốc và phân đoạn HLS), trong khi cơ sở dữ liệu quan hệ lưu trữ siêu dữ liệu nghiệp vụ có kích thước nhỏ hơn nhiều nhưng lại mang tính nhất quán giao dịch (ACID) cực kỳ chặt chẽ và chứa các khóa mã hóa đã bọc — chỉ cần thất lạc hoặc hỏng dữ liệu siêu dữ liệu là toàn bộ kho video đã mã hóa sẽ trở nên vô nghĩa. Thứ hai, yêu cầu bảo vệ bản quyền học liệu số luôn tồn tại mâu thuẫn nội tại với mục tiêu tối ưu hiệu năng truyền phát qua bộ nhớ đệm biên (Edge Caching). Thứ ba, lưu lượng truy cập mang tính đột biến mạnh vào các đợt ôn thi, đòi hỏi cơ chế cân bằng tải lớp ứng dụng và lưu đệm biên phải phối hợp nhịp nhàng để tránh sụp đổ tầng lưu trữ. Thứ tư, khi xảy ra lỗi ổ đĩa, lỗi nút xử lý hoặc ngừng hoạt động toàn cụm lưu trữ chính, hệ thống cần có cơ chế tự động chuyển mạch dự phòng và quy trình khôi phục dịch vụ chuẩn hóa (Disaster Recovery SOP) với các mục tiêu RPO và RTO được định nghĩa tường minh.

Bám sát đúng kiến trúc và các thành phần công nghệ được sử dụng trong đề tài PTIT EduCloud VOD, Phần 2 trình bày có hệ thống cơ sở lý thuyết và nguyên lý thiết kế của bốn trụ cột vận hành bao gồm: (1) Các giải pháp sao lưu và bảo vệ dữ liệu đa tầng; (2) Giải pháp bảo mật dữ liệu và bảo mật dịch vụ theo nguyên tắc phòng thủ nhiều lớp; (3) Kỹ thuật điều phối lưu lượng và tối ưu phân phối biên; và (4) Quy trình khôi phục dịch vụ sau thảm họa. Toàn bộ bốn trụ cột được phân tích theo hướng liên kết hữu cơ, thể hiện rõ sự cộng hưởng giữa từng thành phần hạ tầng nhằm bảo đảm đồng thời ba thuộc tính nền tảng của an toàn thông tin và độ tin cậy đám mây: **Tính bí mật (Confidentiality)**, **Tính toàn vẹn (Integrity)** và **Tính sẵn sàng (Availability)**.

---

## CHƯƠNG 1: CÁC GIẢI PHÁP SAO LƯU VÀ BẢO VỆ DỮ LIỆU ĐA TẦNG

### 1.1. Phân loại tài sản dữ liệu và mục tiêu độ tin cậy (RPO, RTO) trong hệ thống VOD

Thiết kế một chiến lược sao lưu hiệu quả trong điện toán đám mây không thể áp dụng một chính sách đồng nhất cho mọi loại dữ liệu, bởi điều đó vừa gây lãng phí nghiêm trọng dung lượng lưu trữ và băng thông nhân bản, vừa làm tăng thời gian khôi phục không cần thiết. Bước nền tảng của mọi giải pháp sao lưu là **phân loại tài sản dữ liệu theo vai trò nghiệp vụ, tần suất biến động, tính chất có thể tái tạo và mức độ trọng yếu đối với tính liên tục dịch vụ**. Trong kiến trúc PTIT EduCloud VOD, toàn bộ dữ liệu bền vững được chia thành ba nhóm tách biệt rõ ràng:

1. **Nhóm dữ liệu video nguồn đầu vào (`raw-videos`):** Bao gồm các tệp video gốc (`.mp4`, `.mov`, `.mkv`, `.webm`) do giảng viên tải trực tiếp lên kho lưu trữ đối tượng MinIO Primary. Nhóm dữ liệu này có đặc trưng dung lượng rất lớn (thường lớn gấp hai đến ba lần tổng dung lượng đầu ra HLS sau khi nén lại theo chuẩn H.264/AAC), tần suất ghi thấp, chỉ được đọc một lần bởi tiến trình FFmpeg Transcoder Worker và không trực tiếp phục vụ sinh viên xem bài giảng. Do đó, dữ liệu video nguồn không cần nhân bản sang cụm dự phòng thảm họa (DR Replica) để tối ưu chi phí không gian lưu trữ dự phòng, mà được bảo vệ tại chỗ thông qua cơ chế mã hóa xóa phân mảnh chịu lỗi của cụm MinIO chính.
2. **Nhóm dữ liệu luồng phát phân đoạn đã mã hóa (`hls-videos`):** Bao gồm tệp danh sách phát chính (`master.m3u8`), các danh sách phát theo mức chất lượng (`360p/index.m3u8`, `720p/index.m3u8`, `1080p/index.m3u8`), tập hợp các phân đoạn video đã mã hóa AES-128-CBC (`seg_000.ts`, `seg_001.ts`, ...) và ảnh bìa đại diện (`thumbnail.jpg`). Đây là tài sản lõi trực tiếp quyết định tính sẵn sàng của dịch vụ học tập trực tuyến. Đặc tính kỹ thuật nổi bật của nhóm dữ liệu này là **tính bất biến sau khi khởi tạo (write-once, read-many — WORM)**: một khi quá trình chuyển mã hoàn tất, các phân đoạn `.ts` hầu như không bị chỉnh sửa mà chỉ được đọc lặp lại hàng nghìn lần. Nhóm dữ liệu này đòi hỏi mức độ bảo vệ cao nhất, bao gồm chịu lỗi phần cứng tại chỗ, quản lý đa phiên bản chống xóa nhầm và nhân bản độc lập sang cụm dự phòng DR để sẵn sàng chuyển mạch đọc tức thời.
3. **Nhóm dữ liệu siêu dữ liệu quan hệ và bản sao lưu hệ thống (SQLite WAL & `system-backups`):** Bao gồm cơ sở dữ liệu quan hệ 7 bảng (`users`, `courses`, `videos`, `lessons`, `enrollments`, `watch_progress`, `system_events`) vận hành ở chế độ Write-Ahead Logging (WAL). Tuy dung lượng rất nhỏ so với kho video, nhưng đây là lớp dữ liệu có **tần suất thay đổi liên tục cao nhất** (mỗi khi sinh viên đăng nhập, ghi danh, lưu tiến độ xem mỗi 6 giây hoặc quản trị viên thay đổi phân quyền) và có **giá trị sống còn tuyệt đối**. Đặc biệt, bảng `videos` lưu trữ khóa giải mã bài giảng đã được bọc mã hóa (`aes_key_wrapped`) và véc-tơ khởi tạo (`aes_iv_hex`). Nếu mất cơ sở dữ liệu mà không có bản sao lưu nhất quán tương ứng, toàn bộ hàng nghìn phân đoạn `.ts` đã mã hóa trong `hls-videos` sẽ không thể giải mã được dù vẫn còn nguyên vẹn trên ổ đĩa.

Để lượng hóa mức độ an toàn của từng chiến lược sao lưu cho ba nhóm dữ liệu trên, lý thuyết kỹ thuật độ tin cậy đám mây sử dụng hai thước đo chuẩn mực:
- **Mục tiêu điểm khôi phục — RPO (Recovery Point Objective):** Biểu thị khoảng thời gian mất mát dữ liệu tối đa có thể chấp nhận được tính ngược từ thời điểm xảy ra sự cố tới mốc sao lưu hợp lệ gần nhất. Về mặt bản chất, RPO quyết định **tần suất và phương thức sao lưu/nhân bản**. Với các bài giảng HLS mới hoàn tất chuyển mã và được nhân bản tự động ngay sang cụm DR, RPO tiến gần tới giá trị bằng $0$ đối với tài nguyên video; trong khi đó, đối với dữ liệu tiến độ học tập và nhật ký trong cơ sở dữ liệu, RPO phụ thuộc trực tiếp vào chu kỳ chụp nóng cơ sở dữ liệu (`VACUUM INTO`) lên kho `system-backups`.
- **Mục tiêu thời gian khôi phục — RTO (Recovery Time Objective):** Biểu thị khoảng thời gian tối đa cho phép kể từ lúc sự cố xảy ra cho tới khi dịch vụ được khôi phục hoạt động bình thường theo cam kết. RTO quyết định **kiến trúc chuyển mạch và quy trình phục hồi**. Trong hệ thống PTIT EduCloud VOD, RTO được phân tách làm hai cấp độ rõ ràng: RTO đối với **luồng phát video đang phục vụ người học** (tiệm cận $0$ giây nhờ chuyển mạch tự động tại tầng biên Nginx sang cụm DR) và RTO đối với **phục hồi hoàn toàn dữ liệu về cụm lưu trữ chính** sau khi hạ tầng chính được dựng lại.

Bảng 1.1 hệ thống hóa sự phân loại tài sản dữ liệu, phương thức bảo vệ áp dụng và mục tiêu RPO/RTO tương ứng trong dự án.

**Bảng 1.1. Phân loại tài sản dữ liệu, chiến lược sao lưu và mục tiêu RPO/RTO trong PTIT EduCloud VOD**

| Nhóm tài sản dữ liệu | Kho chứa & định dạng | Đặc tính biến động & dung lượng | Cơ chế sao lưu & bảo vệ áp dụng | Mục tiêu RPO / RTO |
| :--- | :--- | :--- | :--- | :--- |
| **Video nguồn gốc** | Bucket `raw-videos` trên MinIO Primary (`.mp4`, `.mov`, `.mkv`, `.webm`) | Ghi một lần, dung lượng rất lớn; không phục vụ trực tiếp người học | Chịu lỗi cục bộ bằng MinIO Erasure Coding (`EC:2`); tắt Versioning; không nhân bản sang DR | RPO: Mức cụm lưu trữ (chịu hỏng phần cứng tại chỗ); không ảnh hưởng RTO luồng phát |
| **Luồng phát HLS đã mã hóa** | Bucket `hls-videos` trên MinIO Primary và MinIO DR (`.m3u8`, `.ts`, `.jpg`) | Bất biến sau chuyển mã, dung lượng trung bình–lớn, tần suất đọc cực cao | Đa tầng: Erasure Coding + Bucket Versioning + Auto-Mirror ngay sau chuyển mã + On-demand Backup + `mc mirror` định kỳ | RPO $\approx 0$ (với video đã mirror); RTO luồng đọc $\approx 0$ giây; RTO phục hồi cụm chính tính theo tốc độ đồng bộ ngược |
| **CSDL siêu dữ liệu & khóa bọc** | SQLite WAL (7 bảng) và bucket `system-backups` trên cả Primary & DR | Biến động liên tục, dung lượng nhỏ, yêu cầu toàn vẹn ACID tuyệt đối | Chế độ WAL bền vững giao dịch + Sao lưu nóng `VACUUM INTO` gắn dấu thời gian ISO-8601 đẩy lên cả 2 cụm + Versioning | RPO bằng chu kỳ chụp snapshot (hoặc bằng 0 trước thay đổi quản trị); RTO phục hồi nhanh nhờ kích thước bản chụp nhỏ |

### 1.2. Cơ chế chịu lỗi tại chỗ bằng Mã hóa xóa phân mảnh Reed-Solomon Erasure Coding trên MinIO

Trong hệ thống lưu trữ đối tượng phân tán MinIO được sử dụng ở tầng lưu trữ của dự án, lớp phòng vệ đầu tiên chống lại hỏng hóc phần cứng ổ đĩa không phải là sao lưu ngoại tuyến truyền thống mà là **cơ chế chịu lỗi trực tuyến ở cấp độ đối tượng bằng thuật toán Mã hóa xóa phân mảnh Reed-Solomon (Reed-Solomon Erasure Coding)**.

#### 1.2.1. Cơ sở toán học và nguyên lý phân mảnh dữ liệu

Về mặt lý thuyết mã hóa kênh và lưu trữ phân tán, mã Reed-Solomon là một lớp mã tuyến tính khoảng cách cực đại (Maximum Distance Separable — MDS) xây dựng trên trường hữu hạn Galois $GF(2^8)$ (trong đó mỗi phần tử biểu diễn đúng 1 byte gồm 8 bit). Khi một đối tượng video hoặc phân đoạn HLS được ghi vào MinIO, hệ thống chia tệp dữ liệu thành các dải khối (stripes), mỗi dải được tách tiếp thành $k$ khối dữ liệu gốc (data blocks) $D_1, D_2, \dots, D_k$. Thông qua phép nhân ma trận mã hóa (thường là ma trận Vandermonde hoặc Cauchy) trên trường $GF(2^8)$, thuật toán tính toán sinh thêm $m$ khối chẵn lẻ (parity blocks) $P_1, P_2, \dots, P_m$:

$$\begin{bmatrix} D_1 \\ \vdots \\ D_k \\ P_1 \\ \vdots \\ P_m \end{bmatrix} = \begin{bmatrix} I_{k \times k} \\ A_{m \times k} \end{bmatrix} \cdot \begin{bmatrix} D_1 \\ \vdots \\ D_k \end{bmatrix}$$

Toàn bộ $N = k + m$ khối (bao gồm $k$ khối dữ liệu và $m$ khối parity) được phân tán đồng thời lên $N$ ổ đĩa vật lý hoặc logic độc lập tạo thành một tập xóa (**Erasure Set**). Nhờ tính chất MDS của mã Reed-Solomon, bất kỳ tập con nào gồm đúng $k$ khối còn nguyên vẹn trong tổng số $N$ khối đều tạo thành một hệ phương trình tuyến tính khả nghịch trên $GF(2^8)$, cho phép giải ngược chính xác $100\%$ toàn bộ $k$ khối dữ liệu gốc ban đầu. Hệ quả trực tiếp là hệ thống có khả năng chịu đựng hư hỏng đồng thời tối đa $m = N - k$ ổ đĩa mà không đánh mất bất kỳ bit dữ liệu nào.

#### 1.2.2. Nguyên lý Quorum đọc/ghi, chống suy biến bit ngầm (Bitrot) và cấu hình trong dự án

Để bảo đảm tính nhất quán mạnh (Strong Consistency) ngay lập tức sau mỗi thao tác ghi (`read-after-write consistency`), MinIO áp dụng cơ chế đồng thuận theo ngưỡng **Quorum** trên từng tập xóa $N = k + m$:
- **Ngưỡng đọc (Read Quorum — $Q_R$):** Yêu cầu tối thiểu $Q_R = k$ ổ đĩa trực tuyến và trả về khối dữ liệu hợp lệ để tái dựng toàn vẹn đối tượng.
- **Ngưỡng ghi (Write Quorum — $Q_W$):** Yêu cầu tối thiểu $Q_W$ ổ đĩa trực tuyến để chấp nhận một thao tác ghi mới. Theo nguyên tắc nhất quán phân tán, khi $m = k$ (ví dụ $N=4, k=2, m=2$), ngưỡng ghi được nâng lên $Q_W = k + 1$ nhằm tránh hiện tượng chia tách não (split-brain) giữa hai nửa tập đĩa có kích thước bằng nhau.

Trong dự án PTIT EduCloud VOD, hệ thống triển khai hai cấu hình hạ tầng rõ ràng tương ứng với hai chế độ vận hành:
1. **Chế độ triển khai Windows Native (Cụm 4 ổ đĩa — `disk1..disk4`):** Tập xóa có kích thước $N = 4$ ổ đĩa với mức chẵn lẻ chuẩn `EC:2` ($k = 2$ khối dữ liệu, $m = 2$ khối parity). Với cấu hình này, Read Quorum $Q_R = 2$ (chịu hỏng đồng thời tối đa **2 trên 4 ổ đĩa** mà toàn bộ bài giảng HLS vẫn đọc và phát bình thường) và Write Quorum $Q_W = 3$ (chịu hỏng đồng thời tối đa **1 trên 4 ổ đĩa** mà hệ thống vẫn tiếp nhận upload video và chuyển mã bình thường).
2. **Chế độ đóng gói Docker Compose phân tán (4 nút MinIO × 2 ổ đĩa = 8 ổ đĩa):** Khi triển khai phân tán trên nhiều nút container (`minio1..minio4`, mỗi nút gắn 2 volume), tập xóa có kích thước $N = 8$ ổ đĩa, giúp mở rộng đồng thời cả băng thông I/O lẫn khả năng chịu lỗi ở cấp độ nút máy chủ vật lý (node-level fault tolerance). Việc phân biệt rạch ròi giữa hai cấu hình này bảo đảm độ chính xác về mặt kiến trúc chịu lỗi, tránh đánh đồng ngưỡng chịu lỗi giữa môi trường thử nghiệm đơn nút 4 ổ đĩa và cụm đa nút 8 ổ đĩa.

Bên cạnh khả năng chống chết ổ đĩa vật lý, dữ liệu video lưu trữ dài hạn nhiều năm trong kho học liệu đại học còn đối mặt với hiện tượng **suy biến bit ngầm (Silent Data Corruption / Bitrot)** — tình trạng các bit trên bề mặt đĩa từ hoặc ô nhớ flash tự đảo trạng thái do lão hóa vật liệu hay nhiễu bức xạ mà bộ điều khiển ổ đĩa không báo lỗi đọc. MinIO khắc phục triệt để rủi ro này bằng cơ chế **Bitrot Protection** tích hợp ở từng khối dữ liệu: khi ghi mỗi khối lên ổ đĩa, MinIO tính toán chữ ký băm tốc độ cao **HighwayHash** (tối ưu bằng tập lệnh SIMD trên CPU hiện đại) và lưu kèm trong siêu dữ liệu khối (`xl.meta`). Ở mọi lần đọc phân đoạn `.ts`, MinIO tính lại mã băm và đối chiếu ngay trên đường truyền; nếu phát hiện khối nào bị sai lệch bit, MinIO tự động bỏ qua khối lỗi, tái dựng dữ liệu chuẩn từ các khối parity trên các ổ đĩa còn lại và kích hoạt tiến trình tự chữa lành mức đối tượng (**Object-level Healing**) mà không cần quét hay xây dựng lại toàn bộ ổ đĩa hàng terabyte như RAID phần cứng truyền thống.

#### 1.2.3. Đánh giá hiệu quả lưu trữ so với nhân bản toàn phần truyền thống

So với kỹ thuật nhân bản 3 bản truyền thống (3-way Replication — sao chép nguyên vẹn đối tượng lên 3 nút khác nhau, thường dùng trong các hệ thống tệp phân tán đời cũ), Erasure Coding mang lại sự cân bằng tối ưu giữa độ tin cậy và chi phí dung lượng:
- Với nhân bản 3 bản, chi phí dung lượng vật lý là $300\%$ (hiệu suất sử dụng đĩa $33{,}3\%$), chịu được tối đa 2 bản sao hỏng.
- Với cấu hình `EC:2` trên 4 ổ đĩa của dự án, chi phí dung lượng vật lý giảm xuống còn $200\%$ (hiệu suất sử dụng đĩa $50\%$) trong khi vẫn giữ nguyên khả năng chịu hỏng tối đa 2 ổ đĩa khi đọc. Khi mở rộng sang cụm 8 ổ đĩa với `EC:2` ($k=6, m=2$), chi phí dung lượng chỉ còn $133{,}3\%$ (hiệu suất sử dụng đĩa đạt $75\%$). Điều này đặc biệt có ý nghĩa kinh tế đối với kho lưu trữ video bài giảng đại học có tốc độ tăng trưởng dung lượng nhanh qua từng học kỳ.

### 1.3. Cơ chế quản lý đa phiên bản đối tượng (Bucket Versioning)

Mã hóa xóa Erasure Coding bảo vệ hệ thống trước **lỗi phần cứng (hardware failures)** nhưng hoàn toàn bất lực trước **lỗi logic (logical failures)** — chẳng hạn quản trị viên hoặc kịch bản tự động thực thi nhầm lệnh xóa tệp, lỗi lập trình ở Worker vô tình ghi đè danh sách phát `.m3u8` bằng nội dung rỗng, hay mã độc/tài khoản bị chiếm đoạt cố tình phá hoại dữ liệu. Khi một lệnh xóa hợp lệ được gửi tới MinIO, cụm lưu trữ sẽ thực thi xóa đồng bộ trên tất cả các khối dữ liệu và parity. Để khép kín khoảng trống bảo vệ này, hệ thống áp dụng cơ chế **quản lý đa phiên bản đối tượng (Bucket Versioning)** tương thích chuẩn Amazon S3.

#### 1.3.1. Nguyên lý hoạt động với `VersionId` và `Delete Marker`

Khi Bucket Versioning được kích hoạt trên một kho chứa, mô hình lưu trữ chuyển từ trạng thái "ghi đè phá hủy" sang mô hình **lịch sử bất biến theo phiên bản**:
- **Thao tác ghi (`PUT Object`):** Mỗi đối tượng mới được tải lên với khóa `Key` đều được hệ thống sinh một mã định danh phiên bản duy nhất (`VersionId`). Nếu một thao tác `PUT` sau đó sử dụng lại đúng `Key` đã tồn tại, MinIO không xóa dữ liệu cũ mà lưu phiên bản mới song song với `VersionId` mới và đánh dấu nó là phiên bản hiện hành (`Current Version`); phiên bản trước đó trở thành phiên bản cũ (`Noncurrent Version`) vẫn được bảo toàn nguyên vẹn.
- **Thao tác xóa thông thường (`DELETE Object` không chỉ định `VersionId`):** MinIO không xóa vật lý bất kỳ byte dữ liệu nào trên ổ đĩa mà chỉ chèn thêm một đối tượng rỗng đặc biệt gọi là **dấu xóa (`Delete Marker`)** lên đỉnh lịch sử phiên bản của khóa đó. Khi người dùng hoặc ứng dụng gọi `GET` tới khóa này, MinIO nhận diện `Delete Marker` ở vị trí hiện hành và trả về mã `404 Not Found` như thể đối tượng đã bị xóa. Để khôi phục tức thì đối tượng bị xóa nhầm, quản trị viên chỉ cần xóa bỏ `Delete Marker` (hoặc thực hiện thao tác **Rewind** về mốc thời gian trước sự cố), toàn bộ dữ liệu gốc sẽ lập tức xuất hiện trở lại mà không cần đọc từ bản sao lưu ngoại vi.
- **Thao tác xóa vĩnh viễn:** Chỉ xảy ra khi người dùng có quyền quản trị tường minh gửi lệnh `DELETE` kèm chính xác mã `VersionId` cụ thể.

#### 1.3.2. Thiết kế áp dụng có chọn lọc trong PTIT EduCloud VOD

Trong hệ thống PTIT EduCloud VOD, chính sách Bucket Versioning được áp dụng có chọn lọc thay vì bật tràn lan, nhằm cân bằng tối ưu giữa an toàn dữ liệu và chi phí không gian lưu trữ:
- **Kích hoạt Versioning trên `hls-videos` và `system-backups`:** Đây là hai kho chứa trực tiếp tài nguyên phát bài giảng và các bản chụp cơ sở dữ liệu. Việc bật Versioning bảo đảm mọi thay đổi vô ý đối với danh sách phát `.m3u8`, phân đoạn `.ts` hay tệp snapshot `.sqlite` đều có thể quay ngược về trạng thái sạch gần nhất.
- **Không bật Versioning trên `raw-videos`:** Mỗi tệp video gốc có dung lượng rất lớn và khóa lưu trữ đã được cô lập theo mã định danh duy nhất `uploads/{videoId}/{safeName}` (sử dụng UUIDv4) nên hầu như không xảy ra hiện tượng ghi đè trùng tên. Việc tắt Versioning trên `raw-videos` tránh tích tụ lâu dài các phiên bản video gốc đã xóa gây cạn kiệt dung lượng cụm lưu trữ chính.

### 1.4. Cơ chế sao lưu nóng cơ sở dữ liệu nhất quán ACID với SQLite WAL và `VACUUM INTO`

Nếu kho đối tượng MinIO lưu giữ phần "thân xác" nhị phân của bài giảng, thì cơ sở dữ liệu quan hệ SQLite lưu giữ toàn bộ "bộ não" điều phối hệ thống: danh tính người dùng, mật khẩu băm, phân quyền RBAC, cấu trúc học phần/bài giảng, bảng ghi danh, tiến độ học tập, nhật ký kiểm toán và đặc biệt là **khóa AES-128 đã bọc (`aes_key_wrapped`)**. Vì vậy, sao lưu cơ sở dữ liệu đòi hỏi tiêu chuẩn nhất quán giao dịch (**ACID Consistency**) tuyệt đối nghiêm ngặt.

#### 1.4.1. Kiến trúc Write-Ahead Logging (WAL) và rủi ro của sao chép tệp thô

Trong chế độ vận hành đồng thời của PTIT EduCloud VOD, có tới ba tiến trình cùng truy cập tệp cơ sở dữ liệu (`api-node-1`, `api-node-2` và `FFmpeg Worker`). Hệ thống cấu hình SQLite với bốn tham số tối ưu độ tin cậy và khả năng đồng thời:
- `PRAGMA journal_mode = WAL`: Chuyển đổi từ cơ chế nhật ký hoàn tác cổ điển (Rollback Journal) sang **Write-Ahead Logging**. Thay vì sửa đổi trực tiếp trang dữ liệu trong tệp `.sqlite` chính khi có giao dịch ghi (khiến mọi tiến trình đọc bị khóa), mọi thay đổi mới được ghi nối tiếp tuần tự vào tệp nhật ký `-wal` đi kèm tệp chỉ mục bộ nhớ chia sẻ `-shm`. Nhờ đó, **người đọc không chặn người ghi và người ghi không chặn người đọc (Concurrent Readers & Writer)**.
- `PRAGMA synchronous = NORMAL`: Bảo đảm tính bền vững giao dịch cao trong chế độ WAL (mọi giao dịch đã commit được bảo toàn khi tiến trình ứng dụng dừng đột ngột) đồng thời tránh độ trễ `fsync()` quá lớn trên từng thao tác cập nhật tiến độ xem mỗi 6 giây.
- `PRAGMA foreign_keys = ON`: Cưỡng chế toàn vẹn tham chiếu giữa 7 bảng nghiệp vụ.
- `PRAGMA busy_timeout = 5000`: Cho phép các tiến trình chờ tối đa 5 giây khi gặp xung đột ghi đồng thời thay vì báo lỗi `SQLITE_BUSY` ngay lập tức.

Chính cấu trúc ba tệp động (`.sqlite`, `.sqlite-wal`, `.sqlite-shm`) của chế độ WAL khiến phương pháp sao lưu sơ khai bằng lệnh sao chép tệp hệ điều hành (`copy` hoặc `cp`) trở nên **cực kỳ nguy hiểm**. Nếu thực hiện sao chép khi một giao dịch ghi hoặc tiến trình hợp nhất checkpoint đang diễn ra, bản sao thu được có thể chứa trạng thái nửa chừng giữa tệp chính và tệp `-wal`, dẫn tới lỗi hỏng cấu trúc B-Tree (`database disk image is malformed`) khi mang ra khôi phục sau thảm họa.

#### 1.4.2. Nguyên lý sao lưu nóng trực tuyến (Hot Online Snapshot) bằng `VACUUM INTO`

Để giải quyết triệt để vấn đề trên mà không cần dừng dịch vụ (Zero-Downtime Backup), hệ thống PTIT EduCloud VOD áp dụng cơ chế sao lưu nóng trực tuyến bằng câu lệnh SQL chuẩn hóa **`VACUUM INTO`** (được giới thiệu từ SQLite 3.27 trở lên):

1. **Tính nhất quán giao dịch (Transactionally Consistent Snapshot):** Khi Backend Admin thực thi `VACUUM INTO '<snapshot_path>'`, lõi SQLite mở một giao dịch đọc cô lập (read snapshot transaction) tại chính thời điểm phát lệnh. Toàn bộ các trang dữ liệu hợp lệ đã commit — bao gồm cả dữ liệu mới nhất đang nằm trong tệp `-wal` chưa checkpoint — được đọc nhất quán và xây dựng thành một tệp `.sqlite` đơn độc lập, hoàn chỉnh, không phụ thuộc tệp `-wal`/`-shm` phụ trợ.
2. **Không gián đoạn phục vụ (Non-blocking Concurrency):** Trong suốt thời gian `VACUUM INTO` chạy, cả hai nút API vẫn tiếp tục phục vụ sinh viên đăng nhập, lấy khóa AES-128 và xem bài giảng mà không bị treo hay khóa đọc.
3. **Tối ưu cấu trúc và chống phân mảnh:** Khác với sao chép khối thô, `VACUUM INTO` tái tổ chức lại toàn bộ cây B-Tree, loại bỏ các trang trống (`freelist pages`) sinh ra sau các thao tác xóa/cập nhật, tạo ra bản chụp có kích thước gọn nhẹ nhất và tự động kiểm tra tính toàn vẹn cấu trúc trong quá trình tái dựng.
4. **Lưu trữ kép gắn dấu thời gian bất biến:** Tệp bản chụp tạm thời sau khi sinh ra được đặt tên theo chuẩn thời gian quốc tế ISO-8601 (`db-snapshots/educloud-db-<timestamp>.sqlite`), được đẩy đồng thời qua AWS SDK v3 (`PutObjectCommand`) lên bucket `system-backups` của **cả Cụm MinIO Primary lẫn Cụm MinIO DR Backup**, sau đó tệp tạm cục bộ trên đĩa được dọn sạch nhằm bảo đảm vệ sinh bảo mật và không rò rỉ dữ liệu nhạy cảm trên thư mục tạm.

### 1.5. Cơ chế nhân bản chéo cụm sang MinIO Disaster Recovery Replica

Cả Erasure Coding lẫn Bucket Versioning đều hoạt động trong phạm vi một cụm lưu trữ duy nhất (MinIO Primary). Nếu xảy ra sự cố cấp độ toàn cụm — chẳng hạn hỏng bộ điều khiển lưu trữ, mất điện cục bộ, lỗi cấu hình toàn cụm, hoặc thảm họa vật lý tại máy chủ chính — toàn bộ dữ liệu trên cụm chính sẽ tạm thời hoặc vĩnh viễn không thể truy cập. Vì vậy, tầng bảo vệ tối thượng trong chiến lược sao lưu của PTIT EduCloud VOD là **nhân bản chéo cụm (Cross-Cluster Replication) sang nút dự phòng thảm họa độc lập (MinIO DR Replica)**.

#### 1.5.1. Nguyên tắc cô lập miền lỗi (Fault Domain Isolation)

Cụm dự phòng `MinIO DR Replica` được thiết kế tách biệt hoàn toàn khỏi `MinIO Primary Cluster` trên bốn phương diện cô lập lỗi:
- **Cô lập tiến trình và điểm cuối mạng:** Chạy như một thực thể dịch vụ độc lập tại cổng API riêng (`:9010`) và cổng quản trị riêng (`:9011`), tách rời khỏi cổng cụm chính (`:9000` / `:9001`).
- **Cô lập không gian lưu trữ vật lý:** Ghi dữ liệu vào thư mục/volume riêng biệt (`.data/minio-backup` trên Windows hoặc volume tách biệt `minio_backup_data` trong Docker Compose), ngăn ngừa lỗi hệ thống tệp cục bộ lan truyền giữa hai cụm.
- **Cô lập danh tính và quyền truy cập (Credential Isolation):** Sử dụng cặp khóa truy cập hoàn toàn khác biệt (`S3_BACKUP_ACCESS_KEY` / `S3_BACKUP_SECRET_KEY`), bảo đảm rằng nếu khóa quản trị của cụm chính bị lộ, kẻ tấn công không thể trực tiếp sử dụng cặp khóa đó để xóa sạch dữ liệu trên cụm dự phòng DR.
- **Cô lập phạm vi dữ liệu nhân bản:** Chỉ tiếp nhận hai bucket thiết yếu cho khôi phục dịch vụ là `hls-videos` và `system-backups`, không nhân bản `raw-videos` nhằm giữ kích thước kho DR tối ưu và tăng tốc độ đồng bộ.

#### 1.5.2. Cơ chế đồng bộ ba lớp bổ trợ (Hybrid Replication Strategy)

Để giải quyết đồng thời yêu cầu RPO thấp cho bài giảng mới, tính nhất quán của CSDL và khả năng tự vá lệch dữ liệu (anti-entropy), hệ thống kết hợp ba cơ chế đồng bộ hóa bổ trợ lẫn nhau:

1. **Nhân bản tự động hướng sự kiện (Event-driven Auto-Mirroring):** Ngay sau khi FFmpeg Transcoder Worker hoàn tất chuyển mã ABR, mã hóa AES-128 và đẩy toàn bộ đối tượng HLS lên bucket `hls-videos` của cụm chính, Worker tự động kích hoạt quy trình `replicateVideoHlsToBackup(videoId)` (khi cờ cấu hình `AUTO_MIRROR_TO_BACKUP` bật). Quy trình liệt kê toàn bộ đối tượng theo tiền tố `{videoId}/` trên `primaryS3`, tải luồng nhị phân kèm `Content-Type` chuẩn và ghi sang `backupS3`, sau đó cập nhật cờ trạng thái `mirrored_to_backup = 1` trong bảng `videos`. Cơ chế này kéo RPO của mọi bài giảng mới xuống gần như bằng $0$ ngay tại thời điểm video sẵn sàng phát.
2. **Sao lưu toàn phần theo yêu cầu quản trị (On-demand Full Cloud Backup):** Cung cấp điểm cuối quản trị được bảo vệ bằng quyền `ADMIN` (`POST /api/admin/backup/run`) thực hiện tuần tự hai tác vụ trong một chu trình thống nhất: chụp nóng cơ sở dữ liệu bằng `VACUUM INTO` đẩy lên `system-backups` của cả hai cụm, tiếp theo quét tất cả các video ở trạng thái `READY` để đồng bộ hóa đầy đủ sang MinIO DR và ghi dấu sự kiện `BACKUP_COMPLETED` vào nhật ký kiểm toán. Cơ chế này đặc biệt hữu ích trước các mốc vận hành nhạy cảm như nâng cấp hệ thống hoặc khai giảng học kỳ mới.
3. **Đồng bộ hóa định kỳ ngoài băng (Scheduled Out-of-Band Mirroring qua `mc mirror`):** Sử dụng kịch bản tự động hóa dòng lệnh (`infra/scripts/backup-cloud.ps1` có thể gắn vào Windows Task Scheduler hoặc Linux Cron) gọi công cụ MinIO Client (`mc mirror --overwrite`) đồng bộ trực tiếp hai bucket `hls-videos` và `system-backups` từ bí danh `primary` sang `drbackup`. Vì hoạt động hoàn toàn độc lập với tầng ứng dụng Node.js, cơ chế này đóng vai trò lưới an toàn cuối cùng nhằm phát hiện và vá kín mọi sai lệch dữ liệu phát sinh nếu quá trình Auto-Mirror trong ứng dụng từng gặp lỗi mạng tạm thời.

### 1.6. Ánh xạ tổng hợp theo mô hình chuẩn bảo vệ dữ liệu 3-2-1-1-0

Tổng hòa toàn bộ các lớp bảo vệ từ cấp độ khối đĩa đến cấp độ cụm độc lập, giải pháp sao lưu của PTIT EduCloud VOD đáp ứng đầy đủ triết lý bảo vệ dữ liệu hiện đại **3-2-1-1-0** như tổng kết tại Bảng 1.2.

**Bảng 1.2. Ánh xạ giải pháp sao lưu đa tầng của PTIT EduCloud VOD theo mô hình 3-2-1-1-0**

| Nguyên tắc 3-2-1-1-0 | Ý nghĩa chuẩn mực | Hiện thực hóa trong kiến trúc PTIT EduCloud VOD |
| :--- | :--- | :--- |
| **3 — Tối thiểu 3 bản sao** | Duy trì bản gốc sản xuất cùng các bản dự phòng độc lập | (1) Dữ liệu vận hành trên MinIO Primary (kèm dư thừa mã xóa `EC:2` trải trên 4 ổ đĩa); (2) Bản sao đồng bộ trên cụm MinIO DR Replica (`:9010`); (3) Bản chụp CSDL nóng `db-snapshots/*.sqlite` lưu song song trên cả 2 cụm (và bản cache biên tại Nginx) |
| **2 — 2 tầng/cơ chế lưu trữ khác nhau** | Tránh phụ thuộc vào một định dạng hay cơ chế đơn lẻ | Kết hợp cơ chế lưu trữ đối tượng phân tán S3-Compatible (MinIO Erasure Coding) với tệp cơ sở dữ liệu khối cục bộ (SQLite WAL) được đóng gói thành bản chụp bất biến trên Object Storage |
| **1 — 1 bản sao cô lập khác cụm** | Cô lập miền lỗi khi cụm chính ngừng hoạt động hoàn toàn | Nút MinIO DR Replica độc lập về tiến trình, cổng mạng (`:9010`), vùng lưu trữ đĩa và thông tin xác thực (`backupadmin`), sẵn sàng chuyển hướng sang Amazon S3 ngoại vi ở chế độ Hybrid Cloud |
| **1 — 1 cơ chế chống ghi đè/xóa nhầm** | Bảo vệ trước lỗi logic và thao tác phá hoại | Kích hoạt **Bucket Versioning** trên `hls-videos` và `system-backups` (lưu `VersionId` & `Delete Marker`) kết hợp đặt tên bản chụp CSDL gắn dấu thời gian ISO-8601 không ghi đè lẫn nhau |
| **0 — 0 lỗi sau kiểm chứng khôi phục** | Bản sao lưu phải được xác minh khả năng phục hồi thực tế | Hỗ trợ quy trình diễn tập khôi phục định kỳ (`POST /api/admin/dr/restore-hls`) có đo lường trực tiếp thời gian RTO, đối soát số lượng đối tượng và kiểm chứng giải mã AES-128 |

---

## CHƯƠNG 2: GIẢI PHÁP BẢO MẬT DỮ LIỆU VÀ BẢO MẬT DỊCH VỤ

### 2.1. Mô hình mối đe dọa và nguyên tắc phòng thủ theo chiều sâu (Defense-in-Depth)

Một hệ thống phát video bài giảng trực tuyến trên nền tảng đám mây không thể dựa vào một hàng rào bảo vệ đơn lẻ (như chỉ kiểm tra đăng nhập ở giao diện web), bởi kiến trúc phân tán bao gồm nhiều thành phần giao tiếp qua giao thức HTTP/REST mở (Trình duyệt, Nginx Edge Gateway, Backend API Replicas, Cơ sở dữ liệu và Cụm MinIO). Nếu một lớp bị xuyên thủng — chẳng hạn kẻ tấn công tìm ra đường dẫn tệp video trên CDN hoặc đánh cắp tệp sao lưu cơ sở dữ liệu — toàn bộ tài sản học liệu sẽ đối mặt nguy cơ thất thoát hàng loạt. Do đó, kiến trúc bảo mật của PTIT EduCloud VOD được xây dựng theo triết lý **phòng thủ theo chiều sâu (Defense-in-Depth)** kết hợp nguyên tắc **đặc quyền tối thiểu (Principle of Least Privilege)**: mỗi lớp từ mạng biên, xác thực phiên, phân quyền nghiệp vụ, mật mã hóa nội dung cho đến lưu trữ khóa và kho đối tượng đều triển khai chốt kiểm soát độc lập.

Phân tích mô hình mối đe dọa (Threat Modeling) đặc thù của dự án chỉ ra năm nhóm nguy cơ trọng yếu cần kiểm soát toàn diện, được hệ thống hóa tại Bảng 2.1.

**Bảng 2.1. Mô hình mối đe dọa và ma trận phòng thủ đa lớp trong PTIT EduCloud VOD**

| Nhóm mối đe dọa | Kịch bản tấn công / Rủi ro đặc thù | Cơ chế phòng thủ áp dụng trong hệ thống |
| :--- | :--- | :--- |
| **T1 — Truy cập trái phép kho lưu trữ gốc & bản sao lưu** | Quét URL MinIO nhằm tải video `.mp4` gốc trong `raw-videos` hoặc đánh cắp bản chụp CSDL trong `system-backups`; lạm dụng quyền tải lên tệp độc hại | Đặt chính sách `PRIVATE` (`anonymous none`) cho `raw-videos` & `system-backups`; chỉ cấp **Presigned PUT URL** ký AWS SigV4 giới hạn `900s` cho đúng 1 đối tượng sau khi xác thực quyền Giảng viên/Admin |
| **T2 — Tải lậu và phát tán trái phép bài giảng HLS** | Chặn bắt URL `master.m3u8` hoặc tải hàng loạt phân đoạn `.ts` từ bộ nhớ đệm Nginx về chia sẻ công khai | Mã hóa tĩnh từng phân đoạn `.ts` bằng **HLS AES-128-CBC** (IV riêng/video); tách biệt **Key Delivery Server** yêu cầu JWT + RBAC + Enrollment; cấm cache khóa (`Cache-Control: no-store`) |
| **T3 — Rò rỉ cơ sở dữ liệu và lộ hàng loạt khóa giải mã** | Kẻ tấn công lấy được tệp `.sqlite` hoặc bản sao lưu để trích xuất khóa AES-128 của toàn bộ bài giảng | **Envelope Encryption (AES-256-GCM)**: bọc từng Data Key 16B bằng Master Key 256-bit cô lập trong biến môi trường, kèm thẻ xác thực toàn vẹn AuthTag 128-bit |
| **T4 — Giả mạo danh tính, CSRF và leo thang đặc quyền** | Dò mật khẩu ngoại tuyến; tấn công CSRF ở luồng OAuth; sinh viên gọi API quản trị hoặc lấy khóa bài giảng chưa ghi danh | Băm mật khẩu bằng **bcrypt** (`cost=10`); phiên phi trạng thái **JWT** (`24h`); ký `state` OAuth bằng **HMAC-SHA256**; phân quyền 2 lớp **RBAC + Enrollment**; chống tự hạ quyền Admin |
| **T5 — Tấn công Brute-Force, Flood Key Server & DDoS lớp 7** | Gửi hàng nghìn yêu cầu dò mật khẩu `/api/auth/login` hoặc spam `/api/videos/:id/key` gây quá tải Backend/SQLite | **Nginx Rate Limiting** thuật toán Leaky Bucket chia 3 vùng (`auth_limit`, `key_limit`, `api_limit`); Security Headers (`X-Frame-Options`, `X-Content-Type-Options`); ghi vết **Audit Stream** |

### 2.2. Bảo mật tầng lưu trữ đối tượng: Cô lập chính sách Bucket và AWS SigV4 Presigned PUT URL

Ở tầng lưu trữ đối tượng MinIO, hệ thống áp đặt ranh giới truy cập phân vùng chặt chẽ dựa trên bản chất dữ liệu của từng bucket:
- **Cô lập tuyệt đối kho nhạy cảm (`raw-videos` và `system-backups`):** Cả hai bucket đều được thiết lập chính sách truy cập ẩn danh ở mức `none` (Private hoàn toàn). Mọi yêu cầu HTTP không có chữ ký xác thực hợp lệ đều bị MinIO từ chối ngay tại lớp giao thức với mã `HTTP 403 Forbidden (AccessDenied)`. Điều này loại trừ nguy cơ công khai ngoài ý muốn (misconfigured public bucket) — vốn là một trong những nguyên nhân gây rò rỉ dữ liệu đám mây phổ biến nhất trên thực tế.
- **Cho phép đọc có kiểm soát đối với kho phân đoạn đã mã hóa (`hls-videos`):** Bucket `hls-videos` chỉ cho phép quyền đọc (`download`, cấm ghi/xóa ẩn danh) để Nginx Edge Gateway có thể truy xuất phân đoạn phục vụ cơ chế lưu đệm biên tốc độ cao. Tuy nhiên, quyền đọc này **không đánh đổi tính bí mật nội dung**, bởi mọi phân đoạn `.ts` bên trong đã được mã hóa hoàn toàn bằng AES-128-CBC trước khi đẩy lên kho lưu trữ.

Đối với chiều ghi tệp video bài giảng mới của giảng viên, hệ thống tránh hai sai lầm kinh điển: (a) nhúng khóa `S3_ACCESS_KEY` / `S3_SECRET_KEY` xuống mã nguồn Frontend (gây lộ toàn quyền kho lưu trữ), hoặc (b) trung chuyển toàn bộ tệp video hàng gigabyte đi qua máy chủ ứng dụng Node.js (gây cạn kiệt RAM, nghẽn băng thông và tăng bề mặt tấn công DoS). Thay vào đó, hệ thống sử dụng cơ chế **Ủy quyền ký sẵn tạm thời (Presigned PUT URL)** dựa trên chuẩn mật mã hóa **AWS Signature Version 4 (SigV4)**:

1. **Xác thực nghiệp vụ và sinh khóa định danh an toàn:** Khi giảng viên khởi tạo phiên tải lên (`POST /api/videos/init-upload`), Backend xác minh JWT và vai trò `INSTRUCTOR` hoặc `ADMIN`, làm sạch tên tệp (`safeName`, loại bỏ ký tự đặc biệt chống Path Traversal), rồi tạo một đường dẫn cô lập `uploads/{videoId}/{safeName}` bằng UUIDv4.
2. **Dẫn xuất chữ ký 4 tầng HMAC-SHA256:** Thông qua bộ thư viện chuẩn `@aws-sdk/s3-request-presigner`, máy chủ sử dụng khóa bí mật nội bộ thực hiện chuỗi dẫn xuất khóa bốn tầng theo chuẩn SigV4 (`DateKey` → `DateRegionKey` → `DateRegionServiceKey` → `SigningKey`), ký toàn bộ các thành phần chuẩn hóa gồm phương thức `PUT`, tên bucket đích (`raw-videos`), khóa đối tượng cụ thể, tiêu đề `Host`, `Content-Type` và khoảng thời gian hiệu lực `X-Amz-Expires=900` (15 phút).
3. **Tính ràng buộc chặt chẽ (Cryptographic Scoping):** URL ký sẵn trả về cho trình duyệt chỉ có tác dụng thực hiện duy nhất một lệnh `PUT` vào đúng một khóa đối tượng duy nhất trong vòng 900 giây. Bất kỳ nỗ lực sửa đổi tên bucket, thay đổi đường dẫn đối tượng, đổi sang phương thức `GET`/`DELETE` hay kéo dài thời gian hết hạn đều làm sai lệch chữ ký HMAC-SHA256 và lập tức bị MinIO từ chối. Ngoài ra, hệ thống tách biệt `publicSignerS3` (ký theo điểm cuối công khai mà trình duyệt gửi yêu cầu) khỏi `primaryS3` (giao tiếp nội bộ trong mạng container), bảo đảm tiêu đề `Host` luôn khớp tuyệt đối với chữ ký SigV4 mà không phải nới lỏng cơ chế xác thực.

### 2.3. Bảo mật nội dung học liệu số: Mã hóa HLS AES-128-CBC, Envelope Encryption AES-256-GCM và lời giải xung đột với CDN

#### 2.3.1. Bài toán xung đột kinh điển giữa Bảo mật Video và Hiệu năng Bộ nhớ đệm CDN

Trong thiết kế hệ thống phân phối video đám mây, kỹ sư kiến trúc thường đối mặt với một **nghịch lý giữa Bảo mật (Security) và Khả năng mở rộng (Scalability)**:
- **Phương án truyền thống thứ nhất (URL ký sẵn cá nhân hóa cho từng tệp video/phân đoạn):** Để kiểm soát chỉ sinh viên đã ghi danh mới tải được phân đoạn `.ts`, máy chủ cấp các Signed URL hoặc chuỗi tham số xác thực gắn kèm định danh/chữ ký riêng cho từng sinh viên. Hệ quả nghiêm trọng là nếu 500 sinh viên cùng xem bài giảng số 1, hệ thống sinh ra 500 URL khác nhau cho cùng một phân đoạn `seg_001.ts`. Bộ nhớ đệm biên (CDN/Nginx Proxy Cache) vốn lập chỉ mục dựa trên URI yêu cầu sẽ coi đây là 500 đối tượng hoàn toàn khác nhau, khiến **tỷ lệ Cache HIT sụp đổ về xấp xỉ 0%** và đẩy toàn bộ 500 luồng đọc trực tiếp xuống tầng lưu trữ gốc.
- **Phương án truyền thống thứ hai (Phân phối tệp rõ qua CDN chung):** Nếu sử dụng chung một URL cố định không mã hóa cho mọi sinh viên để đạt tỷ lệ Cache HIT gần 100%, bất kỳ người học nào cũng có thể sao chép địa chỉ tệp hoặc dùng công cụ tự động tải trọn bộ video bài giảng về chia sẻ ra ngoài, làm mất hoàn toàn quyền kiểm soát bản quyền học liệu.

Hệ thống PTIT EduCloud VOD giải quyết triệt để mâu thuẫn này thông qua nguyên lý **tách rời tính bí mật khỏi đường dẫn phân phối (Decoupling Confidentiality from Content Delivery)**:
- **Dữ liệu băng thông lớn (các phân đoạn `.ts`) được mã hóa tĩnh một lần duy nhất** ở bước chuyển mã và phân phối qua một đường dẫn đồng nhất `/hls/{videoId}/{quality}/seg_xxx.ts` cho tất cả người học. Nhờ đó, bộ nhớ đệm biên Nginx lưu giữ đúng **một bản sao duy nhất** của mỗi phân đoạn đã mã hóa và phục vụ hàng trăm sinh viên với tỷ lệ Cache HIT tối đa.
- **Quyền truy cập nội dung được kiểm soát động tập trung tại luồng cấp khóa (Key Delivery Plane)** có kích thước cực nhỏ (chỉ 16 byte nhị phân cho cả bài giảng). Chỉ trình duyệt của người học đã xác thực hợp lệ mới nhận được khóa để giải mã trực tiếp trên bộ nhớ RAM.

#### 2.3.2. Nguyên lý mật mã hóa phân đoạn HLS theo chuẩn AES-128-CBC

Theo đặc tả kỹ thuật IETF RFC 8216 (mục Encryption), mỗi bài giảng khi đi qua đường ống chuyển mã FFmpeg Worker đều được sinh ngẫu nhiên một cặp bí mật độc lập bằng bộ sinh số ngẫu nhiên an toàn mật mã học (`crypto.randomBytes`): một **Khóa dữ liệu (Data Encryption Key — DEK)** dài 128 bit (16 byte) và một **Véc-tơ khởi tạo (Initialization Vector — IV)** dài 128 bit (16 byte, biểu diễn dạng 32 ký tự thập lục phân).

Quá trình mã hóa sử dụng thuật toán khối đối xứng **AES-128 hoạt động ở chế độ liên kết khối mật mã CBC (Cipher Block Chaining)** kèm chuẩn đệm **PKCS#7**:
- Mỗi tệp phân đoạn `.ts` được chia thành các khối bản rõ 128 bit $P_1, P_2, \dots, P_n$.
- Khối đầu tiên $P_1$ được thực hiện phép XOR với véc-tơ khởi tạo $IV$ trước khi đưa qua hàm mã hóa khối $E_K$:

$$C_1 = E_K(P_1 \oplus IV)$$

- Mỗi khối tiếp theo $P_i$ ($i \ge 2$) được XOR với khối bản mã liền trước $C_{i-1}$ trước khi mã hóa:

$$C_i = E_K(P_i \oplus C_{i-1})$$

Chế độ CBC bảo đảm rằng ngay cả khi nhiều khung hình video có vùng nền đồng nhất (như slide bài giảng nền trắng lặp lại), các khối bản rõ giống hệt nhau vẫn cho ra các khối bản mã hoàn toàn khác biệt, che giấu triệt để mẫu hình thống kê của dữ liệu video. Đặc biệt, theo chuẩn đóng gói MPEG Transport Stream (ISO/IEC 13818-1), mọi gói tin `.ts` kích thước 188 byte hợp lệ đều bắt buộc bắt đầu bằng byte đồng bộ đặc trưng `0x47`. Sau khi mã hóa AES-128-CBC, toàn bộ phân đoạn `.ts` lưu trên MinIO và Nginx Cache biến thành dòng byte giả ngẫu nhiên không còn dấu vết `0x47`, khiến các trình phát đa phương tiện thông thường (VLC, trình phát hệ điều hành) hoàn toàn không thể nhận diện hay giải mã tệp nếu bị tải lậu.

Trong tệp Media Playlist (`index.m3u8`), FFmpeg nhúng chỉ thị tiêu chuẩn:
`#EXT-X-KEY:METHOD=AES-128,URI="/api/videos/{videoId}/key",IV=0x{hlsIvHex}`
Khóa `enc.key` cục bộ chỉ tồn tại tạm thời trong thư mục làm việc của Worker trong vài giây nén video rồi bị xóa ngay lập tức cùng thư mục tạm ngay khi quá trình chuyển mã kết thúc (hoặc gặp lỗi) thông qua khối `finally`, bảo đảm khóa dạng rõ không bao giờ tồn đọng trên hệ thống tệp.

#### 2.3.3. Kiến trúc Mã hóa phong bì (Envelope Encryption) với AES-256-GCM

Một lỗ hổng thường gặp khi triển khai HLS AES-128 ở mức cơ bản là lưu trực tiếp khóa 16 byte dạng rõ (plaintext) vào cột dữ liệu của bảng `videos`, hoặc đặt tệp `.key` trực tiếp lên máy chủ tệp. Nếu cơ sở dữ liệu hoặc bản sao lưu `system-backups/*.sqlite` bị rò rỉ, kẻ tấn công sẽ nắm giữ khóa của toàn bộ kho bài giảng.

PTIT EduCloud VOD loại bỏ rủi ro này bằng mô hình **Mã hóa phong bì (Envelope Encryption)** — kiến trúc quản lý khóa chuẩn công nghiệp tương đương nguyên lý hoạt động của dịch vụ AWS Key Management Service (KMS) với phân cấp hai tầng khóa:
- **Tầng 1 — Khóa dữ liệu (DEK — Data Encryption Key):** Khóa AES-128 (16 byte) sinh ngẫu nhiên riêng biệt cho từng bài giảng, dùng để mã hóa các phân đoạn `.ts`. Việc cấp khóa riêng cho từng video giúp thu hẹp tối đa bán kính ảnh hưởng (**Blast Radius**): ngay cả trong kịch bản xấu nhất một người học hợp lệ trích xuất được khóa 16 byte từ RAM trình duyệt khi xem Bài giảng A, khóa đó cũng hoàn toàn vô dụng với Bài giảng B và toàn bộ các học phần khác.
- **Tầng 2 — Khóa chủ bọc khóa (KEK — Key Encryption Key / Master Key):** Khóa bí mật 256 bit (32 byte) được cô lập tuyệt đối bên ngoài cơ sở dữ liệu (lưu tại biến môi trường máy chủ `MASTER_KEY_HEX` và chuẩn hóa bằng hàm băm SHA-256 nếu đầu vào chưa đủ 64 ký tự hex).

Trước khi ghi bản ghi video vào SQLite, DEK được bọc bằng thuật toán **AES-256-GCM (Galois/Counter Mode)** theo chuẩn NIST SP 800-38D. Khác với các chế độ mã hóa cổ điển chỉ bảo vệ tính bí mật, AES-256-GCM thuộc lớp **mã hóa xác thực AEAD (Authenticated Encryption with Associated Data)**:
1. Sinh một giá trị khởi tạo ngẫu nhiên (`gcmIv`) dài 96 bit (12 byte — độ dài chuẩn tối ưu hiệu năng và tính an toàn mật mã của GCM) cho mỗi lần bọc khóa.
2. Thực hiện mã hóa DEK bằng khóa chủ 256 bit kết hợp `gcmIv` thu được bản mã `encryptedDataKey` (16 byte).
3. Đồng thời tính toán **Thẻ xác thực toàn vẹn (`authTag`)** dài 128 bit (16 byte) bằng phép nhân đa thức trên trường hữu hạn $GF(2^{128})$ (hàm GHASH).
4. Đóng gói chuỗi lưu vào cột `aes_key_wrapped` của cơ sở dữ liệu theo định dạng ba thành phần phân tách: `gcmIv:authTag:encryptedDataKey`.

Khi **Key Delivery Server** (`GET /api/videos/:id/key`) tiếp nhận yêu cầu hợp lệ, hệ thống tách ba thành phần, nạp `authTag` vào bộ giải mã AES-256-GCM và thực hiện giải bọc (`unwrapDataKey`). Nếu bất kỳ một bit nào của bản mã, `gcmIv` hoặc `authTag` bị chỉnh sửa trái phép trong cơ sở dữ liệu, phép kiểm chứng thẻ xác thực ở bước `decipher.final()` sẽ lập tức ném ngoại lệ và từ chối trả khóa. Khóa 16 byte sau khi giải bọc được trả về trình duyệt kèm bộ tiêu đề HTTP nghiêm ngặt:
- `Content-Type: application/octet-stream`
- `Content-Length: 16`
- `Cache-Control: no-store, no-cache, must-revalidate, private` và `Pragma: no-cache`

Chính sách `no-store` buộc cả Nginx Edge Gateway lẫn bộ nhớ đệm đĩa của trình duyệt không bao giờ được lưu lại khóa giải mã; thư viện `hls.js` chỉ nạp khóa vào bộ nhớ khả biến (RAM) của phiên đang chạy để giải mã luồng `.ts` và đưa vào phần tử `<video>` qua Media Source Extensions (MSE).

### 2.4. Bảo mật định danh, xác thực đa phương thức và kiểm soát truy cập (RBAC + Enrollment)

#### 2.4.1. Lưu trữ mật khẩu an toàn với hàm băm thích ứng `bcrypt`

Đối với tài khoản đăng nhập nội bộ của học viện (Email/Mật khẩu), hệ thống không bao giờ lưu mật khẩu dạng rõ hay dùng các hàm băm nhanh (như MD5, SHA-1, SHA-256 vốn dễ bị bẻ khóa hàng tỷ phép thử mỗi giây trên GPU). Thay vào đó, mật khẩu được băm bằng thuật toán **bcrypt** (xây dựng trên thuật toán khối Blowfish) với **hệ số chi phí `cost factor = 10`** ($2^{10} = 1.024$ vòng mở rộng khóa Eksblowfish) và chuỗi muối (**salt**) ngẫu nhiên 128 bit riêng biệt cho từng người dùng. Cơ chế này vô hiệu hóa hoàn toàn tấn công tra bảng cầu vồng (Rainbow Table) và đẩy chi phí tính toán của tấn công vét cạn ngoại tuyến lên mức không khả thi về mặt kinh tế, ngay cả khi tệp cơ sở dữ liệu bị lộ.

#### 2.4.2. Xác thực phi trạng thái bằng JWT và tính tương thích với kiến trúc đa thực thể

Sau khi xác thực thành công, Backend cấp phát **JSON Web Token (JWT)** theo chuẩn IETF RFC 7519 gồm ba phần: `Header` (thuật toán ký), `Payload` (mang tối thiểu bốn định danh nghiệp vụ gồm `id`, `email`, `fullName`, `role` — không chứa dữ liệu nhạy cảm như mật khẩu) và `Signature` (ký xác thực bằng khóa bí mật `JWT_SECRET` với thời hạn hiệu lực `expiresIn: 24h`).

Về mặt kiến trúc điện toán đám mây, JWT phi trạng thái (stateless authentication) là mảnh ghép bắt buộc giúp hệ thống chạy song song nhiều thực thể Backend (`api-node-1` và `api-node-2`) phía sau bộ cân bằng tải Nginx `least_conn` mà **không cần duy trì phiên dính (Sticky Sessions)** hay bộ nhớ chia sẻ phiên tập trung. Bất kỳ nút Backend nào nhận được yêu cầu đính kèm `Authorization: Bearer <token>` đều có thể tự xác minh chữ ký mật mã và trích xuất vai trò người dùng trong thời gian hằng số $O(1)$ ngay trên bộ nhớ cục bộ.

#### 2.4.3. Đăng nhập liên kết Google OAuth 2.0 / OIDC và chống CSRF phi trạng thái

Hệ thống hỗ trợ đăng nhập liên kết (Federated SSO) theo luồng **Authorization Code Flow** của chuẩn OAuth 2.0 / OpenID Connect (IETF RFC 6749). Điểm nhấn thiết kế bảo mật quan trọng của luồng này trong môi trường cân bằng tải nhiều nút Backend là cơ chế bảo vệ tham số **`state` phi trạng thái chống tấn công giả mạo yêu cầu liên trang (CSRF)** và chống chuyển hướng mở (Open Redirect):
1. **Kiểm duyệt nguồn trả về (Return Origin Allowlist):** Địa chỉ quay lại Frontend (`returnOrigin`) được đối chiếu chặt chẽ với tập danh sách cho phép cố định (`ALLOWED_RETURN_ORIGINS`), chặn đứng nguy cơ kẻ tấn công lợi dụng luồng OAuth để điều hướng mã thông báo sang tên miền giả mạo.
2. **Ký xác thực `state` bằng HMAC-SHA256:** Thay vì lưu giá trị `state` ngẫu nhiên vào RAM của một tiến trình Backend (sẽ gây lỗi xác thực nếu bước `/google/start` rơi vào `api-node-1` nhưng bước `/google/callback` lại được Nginx định tuyến sang `api-node-2`), Backend đóng gói đối tượng gồm dấu thời gian (`ts`), giá trị dùng một lần ngẫu nhiên (`nonce` 96 bit) và `origin`, mã hóa Base64URL rồi ký xác thực bằng **HMAC-SHA256** với khóa bí mật chung.
3. **Xác minh tại bước Callback:** Khi Google chuyển hướng trở lại kèm `code` và `state`, bất kỳ nút Backend nào nhận yêu cầu cũng tính lại chữ ký HMAC-SHA256, kiểm tra khớp tuyệt đối và kiểm tra giới hạn thời gian sống tối đa **10 phút** (chống tấn công phát lại — Replay Attack) trước khi trao đổi `code` lấy thông tin định danh từ Google và phát hành JWT nội bộ.

#### 2.4.4. Mô hình phân quyền hai lớp: RBAC và Kiểm soát truy cập theo ghi danh

Hệ thống áp dụng kiểm soát truy cập ở hai tầng phân cấp rõ ràng:
- **Tầng 1 — Kiểm soát truy cập dựa trên vai trò (RBAC — Role-Based Access Control):** Mọi người dùng được gán một trong ba vai trò tường minh (`ADMIN`, `INSTRUCTOR`, `STUDENT`). Middleware `authenticate` (kiểm tra JWT, trả `HTTP 401` nếu thiếu hoặc hết hạn) và `requireRole(...)` (kiểm tra vai trò, trả `HTTP 403` nếu vượt thẩm quyền) bảo vệ nghiêm ngặt từng nhóm endpoint. Riêng nghiệp vụ thay đổi vai trò của quản trị viên tích hợp quy tắc bảo vệ chống khóa hệ thống: không cho phép quản trị viên tự hạ quyền tài khoản `ADMIN` đang đăng nhập của chính mình.
- **Tầng 2 — Kiểm soát truy cập theo ngữ cảnh dữ liệu (Enrollment-Based Access Control):** Đối với endpoint nhạy cảm nhất của hệ thống VOD là máy chủ cấp khóa `GET /api/videos/:id/key`, việc sở hữu tài khoản `STUDENT` hợp lệ là **chưa đủ**. Backend thực hiện truy vấn đối chiếu liên bảng giữa `lessons` và `enrollments`: sinh viên chỉ được giải bọc và cấp khóa 16 byte nếu thỏa mãn điều kiện đã ghi danh vào học phần chứa bài giảng đó (`enrollments.id IS NOT NULL`) hoặc bài giảng được giảng viên đánh dấu công khai học thử (`is_free_preview = 1`). Mọi yêu cầu chưa ghi danh đều bị từ chối với mã `HTTP 403 Forbidden` và tự động ghi nhận cảnh báo an ninh `KEY_ACCESS_DENIED` vào nhật ký kiểm toán.

Bảng 2.2 tóm tắt ma trận phân quyền RBAC và kiểm soát truy cập trên các nhóm API cốt lõi của hệ thống.

**Bảng 2.2. Ma trận phân quyền RBAC và kiểm soát truy cập theo nhóm giao diện API**

| Nhóm Endpoint API | `STUDENT` | `INSTRUCTOR` | `ADMIN` | Ràng buộc bổ sung & mã lỗi từ chối |
| :--- | :---: | :---: | :---: | :--- |
| `POST /api/auth/login`, `/register`, `/google/*` | Có | Có | Có | Công khai; áp đặt Rate Limit `auth_limit`; `state` OAuth ký HMAC-SHA256 (hạn 10 phút) |
| `GET /api/courses`, `POST /api/courses/:id/enroll` | Có | Có | Có | Yêu cầu JWT hợp lệ khi ghi danh (`HTTP 401` nếu chưa đăng nhập) |
| `GET /api/videos/:id/key` *(Key Server)* | Có điều kiện | Có | Có | Sinh viên bắt buộc đã ghi danh học phần hoặc bài `is_free_preview=1` (`401`/`403` + ghi log `KEY_ACCESS_DENIED`); header `Cache-Control: no-store` |
| `POST /api/videos/init-upload`, `/complete-upload`, `/generate-demo` | Không (`403`) | Có | Có | Chỉ cấp Presigned PUT URL `900s` vào `raw-videos` |
| `POST /api/courses`, nhập CSV danh sách lớp | Không (`403`) | Có | Có | Giảng viên chỉ được nhập sinh viên (`STUDENT`); Admin được nhập đa vai trò |
| `GET /api/admin/overview`, `/analytics`, `PATCH /users/:id/role` | Không (`403`) | Không (`403`) | Có | Cấm Admin tự hạ quyền chính mình (`HTTP 400`); ghi vết `RBAC_ROLE_UPDATED` |
| `POST /api/admin/backup/run`, `POST /api/admin/dr/restore-hls` | Không (`403`) | Không (`403`) | Có | Thực thi tác vụ sao lưu/khôi phục hạ tầng; bắt buộc ghi vết Audit Trail |

### 2.5. Bảo mật lớp dịch vụ và kiểm toán truy vết (Nginx Rate Limiting, Security Headers & Audit Trail)

#### 2.5.1. Thuật toán Thùng rò (Leaky Bucket) và phân vùng giới hạn tần suất trên Nginx

Ở tầng biên mạng, hệ thống đối mặt với hai dạng lạm dụng dịch vụ phổ biến: tấn công dò mật khẩu tự động (Brute-Force / Credential Stuffing) nhắm vào API đăng nhập, và tấn công làm ngập yêu cầu (HTTP Flood / Scraping) nhắm vào API cấp khóa hoặc danh mục học phần. Nếu để các yêu cầu này lọt xuống tầng Node.js mới xử lý, tài nguyên CPU (đặc biệt do phép băm `bcrypt` và truy vấn SQLite) sẽ nhanh chóng cạn kiệt.

Nginx Edge Gateway triển khai cơ chế **Giới hạn tần suất (Rate Limiting)** thông qua mô-đun `ngx_http_limit_req_module` vận hành theo thuật toán **Thùng rò (Leaky Bucket)**:
- Mỗi địa chỉ IP khách hàng được nén thành khóa nhị phân 4 byte (IPv4) hoặc 16 byte (IPv6) qua biến `$binary_remote_addr` và lưu trạng thái vào vùng bộ nhớ chia sẻ dung lượng `10m` (có thể theo dõi đồng thời khoảng 160.000 địa chỉ IP khác nhau).
- Mỗi vùng quy định tốc độ rò cố định (`rate`, ví dụ 10–20 yêu cầu/phút hoặc 20–40 yêu cầu/giây) và sức chứa hàng đợi hấp thụ xung đột biến (`burst`).
- Tham số **`nodelay`** cho phép các yêu cầu hợp lệ nằm trong ngưỡng `burst` (ví dụ khi trình duyệt tải trang mở đồng thời nhiều API khởi tạo, hoặc nhiều sinh viên dùng chung một địa chỉ IP NAT trong phòng máy thực hành của trường) được phục vụ ngay lập tức không bị trễ nhân tạo, đồng thời **lập tức cắt đứt và trả về `HTTP 503 Service Temporarily Unavailable`** ngay tại tầng biên đối với mọi yêu cầu vượt quá giới hạn tràn thùng.

Bảng 2.3 trình bày chính sách phân vùng Rate Limiting được thiết kế theo mức độ nhạy cảm của từng nhóm dịch vụ (gồm cả cấu hình Docker sản xuất và cấu hình Windows thử nghiệm).

**Bảng 2.3. Chính sách phân vùng giới hạn tần suất (Rate Limiting) tại Nginx Edge Gateway**

| Tên vùng (`zone`) | Nhánh đường dẫn áp dụng | Ngưỡng tốc độ (`rate`) & đột biến (`burst`) | Mục tiêu phòng vệ dịch vụ |
| :--- | :--- | :--- | :--- |
| `auth_limit` | `/api/auth/` | Docker: `10r/m`, `burst=15 nodelay` Windows: `20r/m`, `burst=20 nodelay` | Mức nghiêm ngặt nhất; chặn đứng tấn công dò mật khẩu (Brute-Force) và thử tài khoản hàng loạt trước khi chạm tới phép tính `bcrypt` tốn CPU |
| `key_limit` | `^/api/videos/[^/]+/key$` | Docker: `20r/s`, `burst=30 nodelay` Windows: `30r/s`, `burst=40 nodelay` | Bảo vệ Máy chủ cấp khóa AES-128 trước hành vi vét khóa tự động nhưng vẫn đủ rộng cho nhiều sinh viên trong cùng mạng LAN/NAT mở bài giảng đồng thời |
| `api_limit` | `/api/` *(các API còn lại)* | Docker: `30r/s`, `burst=60 nodelay` Windows: `40r/s`, `burst=80 nodelay` | Chống tấn công từ chối dịch vụ lớp ứng dụng (HTTP Flood) vào tầng nghiệp vụ và cơ sở dữ liệu SQLite |

#### 2.5.2. Gia cố tiêu đề HTTP và hệ thống kiểm toán truy vết (Audit Trail)

Song song với Rate Limiting, Nginx Edge Gateway bổ sung lớp gia cố bảo mật tầng trình duyệt gồm:
- `X-Frame-Options: SAMEORIGIN`: Ngăn chặn kỹ thuật chèn khung ẩn từ tên miền lạ (Clickjacking) nhằm đánh lừa giảng viên hoặc quản trị viên nhấn nhầm các nút nhạy cảm như sao lưu hay phân quyền.
- `X-Content-Type-Options: nosniff`: Ngăn trình duyệt tự suy đoán kiểu MIME khác với khai báo `Content-Type`, giảm thiểu nguy cơ tấn công thực thi mã kịch bản liên trang (XSS thông qua MIME-Sniffing).
- Cấu hình **CORS tường minh** cho nhánh `/hls/` (chỉ cho phép các phương thức đọc `GET, HEAD, OPTIONS` và chỉ công khai các tiêu đề chẩn đoán cần thiết `X-Cache-Status, X-Storage-Node, Content-Length, Content-Range`).
- Giới hạn kích thước thân yêu cầu tối đa đi qua cổng ứng dụng (`client_max_body_size 50M`), vừa bảo vệ Backend khỏi tấn công làm đầy bộ nhớ bằng payload khổng lồ, vừa khẳng định nguyên tắc mọi tệp video lớn đều phải đi trực tiếp tới MinIO qua Presigned PUT URL.

Về khía cạnh **trách nhiệm giải trình và điều tra sự cố (Accountability & Forensics)**, mọi hành động nhạy cảm trong hệ thống đều được ghi vết có cấu trúc vào bảng `system_events` gồm: `event_type` (`UPLOAD_PRESIGNED`, `TRANSCODE_START`, `TRANSCODE_SUCCESS`, `KEY_DELIVERED`, `KEY_ACCESS_DENIED`, `RBAC_ROLE_UPDATED`, `BACKUP_COMPLETED`, `DR_RESTORE_COMPLETED`, ...), mức độ `severity` (`INFO`, `SUCCESS`, `WARN`, `ERROR`), định danh chủ thể `actor`, mô tả tường minh và `metadata_json` (chứa `videoId`, `handledBy`, `rtoMs`, `syncedObjects`). Đặc biệt, đối với sự kiện cấp khóa `KEY_DELIVERED` vốn có thể bị trình phát HLS gọi lặp lại khi chuyển độ phân giải, Backend áp dụng cơ chế **điều tiết ghi nhật ký theo cửa sổ 60 giây (`keyAccessLogThrottle`)** trên cặp khóa `(userId, videoId)`, vừa giữ trọn khả năng truy vết người xem vừa chống làm ngập và phình to bảng nhật ký kiểm toán.

### 2.6. Phân tích giới hạn bảo mật và đánh đổi kiến trúc

Theo tinh thần đánh giá khách quan của kỹ thuật hệ thống, mô hình bảo mật hiện tại có hai giới hạn cố hữu cần nhận diện rõ:
1. **Ranh giới bảo mật phía thiết bị đầu cuối của HLS AES-128:** Khác với các hệ thống DRM phần cứng thương mại (như Google Widevine L1 hoặc Apple FairPlay giải mã trong vùng thực thi tin cậy TEE của phần cứng), phương pháp HLS AES-128 thực hiện giải mã trên bộ nhớ trình duyệt thông qua `hls.js`. Do đó, giải pháp ngăn chặn hiệu quả hành vi chia sẻ URL, tải lậu trực tiếp tệp `.ts`, truy cập chưa ghi danh và bảo vệ kho lưu trữ, nhưng không thể ngăn chặn tuyệt đối việc người dùng hợp pháp quay lại màn hình (screen recording) hoặc trích xuất khóa từ bộ nhớ gỡ lỗi trình duyệt. Đây là sự đánh đổi hợp lý về chi phí bản quyền và tính mở cho môi trường giáo dục đại học.
2. **Bảo vệ khóa chủ (Master Key) và vòng đời JWT:** Hiện tại Master Key được quản lý qua biến môi trường máy chủ và JWT có thời hạn 24 giờ không có danh sách thu hồi tức thời (revocation list). Khi nâng cấp lên quy mô vận hành toàn Học viện, Master Key cần được di chuyển vào dịch vụ quản lý bí mật chuyên dụng có hỗ trợ xoay vòng khóa định kỳ (Key Rotation) và kết hợp cặp Access Token ngắn hạn kèm Refresh Token có thể thu hồi.

---

## CHƯƠNG 3: KỸ THUẬT ĐIỀU PHỐI LƯU LƯỢNG VÀ TỐI ƯU PHÂN PHỐI BIÊN

### 3.1. Đặc thù lưu lượng VOD và nguyên lý phân tách ba mặt phẳng truyền dẫn

Hệ thống phát video bài giảng đại học sở hữu mô hình lưu lượng đặc trưng bởi **tính bất đối xứng cực đoan giữa đọc và ghi (Read-Heavy Asymmetry)** cùng **tính cục bộ theo thời gian (Temporal Locality)**. Cụ thể, vào các tuần trước kỳ thi giữa kỳ và cuối kỳ, hàng nghìn sinh viên thuộc cùng một khóa học thường truy cập tập trung vào một tập hợp nhỏ gồm vài chục bài giảng trọng tâm (tuân theo quy luật phân phối lũy thừa Zipf/Pareto: khoảng 20% số bài giảng tạo ra tới 80% tổng lưu lượng tải xuống).

Nếu dồn toàn bộ lưu lượng tải lên tệp lớn, lưu lượng điều khiển API và lưu lượng phát video đi chung một ống dẫn qua máy chủ ứng dụng, hệ thống sẽ nhanh chóng sụp đổ do tranh chấp băng thông mạng, bộ nhớ RAM và vòng lặp sự kiện đơn luồng (single-threaded Event Loop) của Node.js. Kiến trúc PTIT EduCloud VOD giải quyết triệt để vấn đề này bằng nguyên lý **điều phối phân tách ba mặt phẳng lưu lượng độc lập**:

1. **Mặt phẳng Nạp dữ liệu (Ingest Plane — Bypass trực tiếp):** Lưu lượng tải tệp video gốc `.mp4` dung lượng hàng trăm MB đến hàng GB từ trình duyệt giảng viên được tách hoàn toàn khỏi Nginx Edge Gateway và cụm Backend API nhờ Presigned PUT URL, truyền thẳng tới `raw-videos` trên cụm MinIO Primary. Nhờ đó, một buổi upload đồng loạt của nhiều giảng viên hoàn toàn không làm tăng độ trễ phản hồi của sinh viên đang học.
2. **Mặt phẳng Điều khiển (Control Plane — `/api/*`):** Bao gồm các gói tin JSON nhỏ, mang tính động cao (đăng nhập, danh mục học phần, trạng thái ghi danh, lưu tiến độ mỗi 6 giây, cấp khóa 16 byte). Mặt phẳng này được điều phối bởi bộ cân bằng tải lớp 7 của Nginx phân phối đồng đều tới các nút Backend API phi trạng thái.
3. **Mặt phẳng Phân phối nội dung (Data / Delivery Plane — `/hls/*`):** Chiếm trên 95% tổng băng thông chiều ra của toàn hệ thống, gồm các yêu cầu đọc tĩnh lặp lại nhiều lần đối với tệp `.m3u8`, `.ts` và `.jpg`. Mặt phẳng này đi qua lớp bộ nhớ đệm biên tốc độ cao của Nginx kết nối trực tiếp tới cụm lưu trữ MinIO, hoàn toàn không đi qua tầng ứng dụng Node.js.

### 3.2. Kỹ thuật cân bằng tải lớp ứng dụng (Layer 7 Load Balancing) với thuật toán `least_conn`

#### 3.2.1. Nền tảng kiến trúc hướng sự kiện của Nginx và lựa chọn thuật toán `least_conn`

Nginx Edge Gateway đóng vai trò điểm tiếp nhận duy nhất (Single Entry Point — cổng `:8080`) cho mặt phẳng điều khiển. Nhờ kiến trúc xử lý hướng sự kiện bất đồng bộ không chặn (Asynchronous Non-blocking Event-Driven Architecture), mỗi tiến trình worker của Nginx có thể duy trì đồng thời hàng nghìn kết nối TCP mở (`worker_connections 1024–2048`) mà chỉ tiêu thụ vài megabyte bộ nhớ, vượt trội hoàn toàn so với mô hình cấp phát một tiến trình/luồng cho mỗi kết nối truyền thống.

Trong khối định nghĩa cụm máy chủ ứng dụng (`upstream backend_cluster`) gồm hai thực thể độc lập `api-node-1` (`:4001`) và `api-node-2` (`:4002`), việc lựa chọn thuật toán phân tải có ảnh hưởng trực tiếp tới độ trễ đuôi (tail latency) của hệ thống:
- **Thuật toán xoay vòng (`Round-Robin` mặc định):** Phân phát yêu cầu tuần tự từng cái một bất kể máy chủ đích đang rảnh hay bận. Thuật toán này hoạt động tốt khi mọi yêu cầu có thời gian xử lý tương đương nhau, nhưng dễ gây lệch tải cục bộ trong hệ thống PTIT EduCloud VOD do thời gian xử lý giữa các API chênh lệch tới hàng trăm lần — ví dụ: `/api/health` hoặc `/api/videos/:id/key` hoàn tất trong vài mili-giây, trong khi `POST /api/auth/login` (băm `bcrypt`), `POST /api/admin/users/import-csv` (nhập hàng loạt) hay `POST /api/admin/backup/run` (`VACUUM INTO` + đồng bộ S3) mất hàng trăm mili-giây đến vài giây.
- **Thuật toán băm địa chỉ nguồn (`IP Hash`):** Cố định mỗi IP khách hàng vào một nút Backend duy nhất. Trong bối cảnh trường đại học nơi toàn bộ một phòng máy thực hành hoặc mạng Wi-Fi giảng đường đi ra ngoài qua cùng một địa chỉ IP NAT, `IP Hash` sẽ dồn toàn bộ lưu lượng của hàng trăm sinh viên vào duy nhất một nút Backend, làm vô hiệu hóa hoàn toàn lợi ích cân bằng tải.
- **Thuật toán ít kết nối nhất (`least_conn` — giải pháp được lựa chọn):** Tại thời điểm có yêu cầu mới đến, Nginx theo dõi số lượng kết nối đang hoạt động (active connections) trên từng thực thể Backend và định tuyến yêu cầu tới nút đang có ít kết nối xử lý đồng thời nhất. Nếu `api-node-1` đang bận thực thi một yêu cầu sao lưu hoặc nhập CSV kéo dài, các yêu cầu cấp khóa AES-128 và lưu tiến độ của sinh viên sẽ tự động được ưu tiên chuyển sang `api-node-2`. Nhờ hệ thống áp dụng xác thực JWT phi trạng thái và cơ sở dữ liệu SQLite WAL hỗ trợ đọc đồng thời, mọi yêu cầu đều có thể xử lý tại bất kỳ nút nào mà không gặp rào cản trạng thái phiên.

#### 3.2.2. Kiểm tra sức khỏe thụ động (Passive Healthcheck) và tối ưu kết nối bền vững

Để bảo đảm tính sẵn sàng cao ngay cả khi một tiến trình Node.js bị treo hoặc sập đột ngột, cụm `backend_cluster` tích hợp cơ chế **kiểm tra sức khỏe thụ động (Passive Healthcheck)** thông qua hai tham số chuẩn:
- `max_fails` (giá trị `2` trên Windows, `3` trên Docker): Số lần kết nối thất bại hoặc hết thời gian chờ liên tiếp tối đa trong khoảng cửa sổ thời gian trước khi Nginx đánh dấu nút Backend đó ở trạng thái không khả dụng (`unavailable`).
- `fail_timeout` (giá trị `5s` trên Windows, `10s` trên Docker): Vừa là cửa sổ thời gian đếm lỗi `max_fails`, vừa là khoảng thời gian tạm cô lập (circuit-breaking period) mà Nginx ngừng gửi lưu lượng tới nút lỗi. Hết khoảng `fail_timeout`, Nginx tự động chuyển nút sang trạng thái dò thử (half-open) bằng cách gửi một yêu cầu thăm dò; nếu nút phản hồi thành công, nó lập tức được đưa trở lại vòng phân tải bình thường mà không cần can thiệp thủ công.

Ở môi trường đóng gói container, cụm upstream bổ sung chỉ thị `keepalive 32` (cùng `proxy_http_version 1.1`), duy trì sẵn bể kết nối TCP tái sử dụng giữa Nginx và hai nút Backend nhằm triệt tiêu chi phí bắt tay ba bước TCP (TCP 3-way handshake) và tránh cạn kiệt cổng cục bộ (`TIME_WAIT` exhaustion) khi mật độ yêu cầu API tăng cao. Mọi phản hồi từ tầng ứng dụng đều được Nginx gắn tiêu đề `X-Upstream-Server $upstream_addr`, cung cấp khả năng quan sát trực quan (observability) phục vụ kiểm định phân bố tải và khoanh vùng nhanh sự cố theo từng thực thể.

### 3.3. Kỹ thuật bộ nhớ đệm biên (Edge Proxy Caching) cho luồng HLS và chống hiệu ứng bầy đàn

Nếu cân bằng tải bảo vệ tầng ứng dụng, thì **Bộ nhớ đệm biên (Edge Proxy Cache)** của Nginx là lá chắn quyết định giúp cụm lưu trữ đối tượng MinIO không bị quá tải I/O khi hàng nghìn sinh viên xem bài giảng đồng thời.

#### 3.3.1. Kiến trúc chỉ mục hai tầng RAM–Đĩa và cơ chế lưu đệm HLS

Các phân đoạn video HLS `.ts` có kích thước vừa phải (vài trăm kilobyte đến vài megabyte cho mỗi đoạn 4 giây) và có tính bất biến hoàn toàn sau khi chuyển mã — đây là đối tượng lý tưởng nhất cho lưu đệm HTTP. Trong cấu hình Nginx của dự án (`proxy_cache_path`), tầng bộ nhớ đệm biên được tổ chức theo mô hình hai tầng tốc độ cao:
1. **Tầng chỉ mục khóa trên bộ nhớ RAM (`keys_zone=hls_cache:20m`):** Lưu trữ bảng băm ánh xạ từ khóa cache (`proxy_cache_key "$uri"`) tới siêu dữ liệu và vị trí tệp trên đĩa. Với dung lượng 20 MB RAM (mỗi megabyte chứa được khoảng 8.000 khóa chỉ mục), vùng nhớ này có thể quản lý đồng thời khoảng **160.000 phân đoạn `.ts`**, tương đương hàng trăm giờ bài giảng đa độ phân giải mà vẫn bảo đảm tốc độ tra cứu ở mức micro-giây.
2. **Tầng lưu trữ nội dung phân đoạn trên ổ đĩa biên (`levels=1:2`, `max_size`, `inactive=60m`):**
   - Tham số **`levels=1:2`** phân bổ các tệp cache vào cây thư mục băm 2 cấp (dựa trên 1 ký tự cuối và 2 ký tự kế cuối của mã băm MD5 khóa cache, tạo ra $16 \times 256 = 4.096$ thư mục con). Thiết kế này ngăn chặn tình trạng chứa hàng chục nghìn tệp trong một thư mục phẳng duy nhất vốn gây suy giảm nghiêm trọng hiệu năng tra cứu hệ thống tệp.
   - Tham số **`use_temp_path=off`** ghi trực tiếp tệp đệm mới tải vào đúng phân vùng đĩa chứa cache thay vì ghi vào thư mục tạm hệ thống rồi mới sao chép lại, loại bỏ một lượt ghi đĩa dư thừa (zero double-write I/O).
   - Tham số **`max_size` (`1g–2g`) và `inactive=60m`** kích hoạt tiến trình quản lý bộ nhớ đệm nền (`cache manager`) tự động giải phóng các phân đoạn ít được truy cập nhất theo chính sách **LRU (Least Recently Used)** hoặc không có lượt đọc nào trong vòng 60 phút, bảo đảm ổ đĩa máy chủ biên không bao giờ bị tràn dung lượng.
   - Tham số **`proxy_cache_valid 200 206 60m`** lưu đệm cả phản hồi toàn phần (`HTTP 200 OK`) lẫn phản hồi từng phần theo dải byte (`HTTP 206 Partial Content`) phục vụ thao tác tua video chính xác của trình phát.

#### 3.3.2. Hiệu ứng giảm tải tầng lưu trữ và chống hiệu ứng bầy đàn (`proxy_cache_lock`)

Gọi $N_u$ là số lượng sinh viên đồng thời yêu cầu cùng một phân đoạn `seg_k.ts` trong khoảng cửa sổ hiệu lực cache (60 phút), và $H$ là tỷ lệ trúng bộ nhớ đệm (`Cache Hit Ratio`). Tỷ lệ giảm tải đọc xuống cụm lưu trữ gốc MinIO được xác định bởi:

$$\text{Offload Ratio} = H = \frac{N_u - 1}{N_u} \times 100\%$$

Với $N_u = 100$ sinh viên cùng xem một bài giảng trong một ca học, chỉ có duy nhất yêu cầu đầu tiên rơi vào trạng thái `X-Cache-Status: MISS` phải đi qua đường mạng tới MinIO Primary; 99 yêu cầu tiếp theo nhận dữ liệu trực tiếp từ ổ đĩa biên ở trạng thái `X-Cache-Status: HIT` (tỷ lệ giảm tải đạt $99\%$), đồng thời giảm mạnh độ trễ phản hồi và giải phóng hoàn toàn băng thông đọc/tính toán Erasure Coding trên cụm MinIO.

Tuy nhiên, một tình huống nguy hiểm trong thực tế giảng dạy là **Hiệu ứng bầy đàn (Thundering Herd / Cache Stampede)**: khi giảng viên vừa mở khóa một bài giảng mới hoặc phát lệnh cho cả lớp 200 sinh viên cùng bấm phát vào đúng một giây, phân đoạn `seg_000.ts` lúc đó chưa tồn tại trong cache. Nếu không có cơ chế điều phối đồng bộ, cả 200 yêu cầu đều thấy `MISS` và đồng loạt tràn xuống cụm MinIO để tải cùng một đối tượng 200 lần song song. Nginx giải quyết triệt để hiện tượng này bằng chỉ thị **`proxy_cache_lock on`**: khi yêu cầu đầu tiên gây ra `MISS`, Nginx đặt một khóa đồng bộ trên khóa cache tương ứng và chỉ cho phép **duy nhất 1 yêu cầu** đi xuống MinIO tải phân đoạn; 199 yêu cầu đến đồng thời còn lại được giữ ngắn hạn trong hàng đợi sự kiện nhẹ của Nginx và ngay khi yêu cầu đầu tiên nạp xong tệp vào cache, tất cả 199 sinh viên lập tức nhận dữ liệu từ bản đệm đó mà không gửi thêm bất kỳ truy vấn nào tới MinIO.

### 3.4. Điều phối tác vụ chuyển mã bất đồng bộ và thích ứng băng thông phía máy khách

#### 3.4.1. Điều phối hàng đợi chuyển mã bất đồng bộ bằng giao dịch nguyên tử (`BEGIN IMMEDIATE`)

Quá trình chuyển mã video đa độ phân giải bằng FFmpeg (`libx264` + `aac` cho 360p/720p/1080p) là tác vụ tiêu thụ CPU đặc biệt cao (CPU-bound), có thể kéo dài từ vài giây đến nhiều phút tùy thời lượng bài giảng. Nếu chạy trực tiếp tác vụ này bên trong tiến trình xử lý yêu cầu HTTP, luồng sự kiện Node.js sẽ bị nghẽn hoặc yêu cầu upload bị ngắt kết nối (Gateway Timeout).

Hệ thống áp dụng mô hình **Tách tải bất đồng bộ theo vòng đời trạng thái (`UPLOADING` → `QUEUED` → `PROCESSING` → `READY`/`FAILED`)**:
- Sau khi trình duyệt hoàn tất `PUT` tệp nguồn lên `raw-videos` và gọi `complete-upload`, API chỉ cập nhật trạng thái bản ghi video sang `QUEUED` và trả phản hồi ngay lập tức trong vài mili-giây.
- Tiến trình **FFmpeg Transcoder Worker** (chạy nhúng trên `api-node-1` ở chế độ Windows hoặc tách hoàn toàn thành container `worker` độc lập trong Docker Compose) thực hiện quét hàng đợi định kỳ (polling 2.000–2.500 ms).
- Để ngăn chặn **điều kiện tranh chấp (Race Condition / Double-Claiming)** khi nhiều thực thể Worker cùng quét thấy một video đang ở trạng thái `QUEUED`, hệ thống sử dụng cơ chế **Nhận việc nguyên tử (Atomic Job Claiming)** bên trong khối giao dịch khóa ghi tức thời **`BEGIN IMMEDIATE`** của SQLite: chỉ một Worker duy nhất thành công lấy bản ghi `QUEUED` cũ nhất, cập nhật ngay trạng thái sang `PROCESSING` và xác nhận `COMMIT`, sau đó mới tiến hành tải tệp gốc, chuyển mã, mã hóa AES-128 và dọn dẹp sạch thư mục làm việc tạm.

#### 3.4.2. Điều phối băng thông phía máy khách với Adaptive Bitrate (ABR)

Tầng điều phối lưu lượng cuối cùng diễn ra ngay tại trình duyệt người học thông qua thư viện `hls.js` sử dụng API chuẩn **Media Source Extensions (MSE)**. Thay vì buộc máy chủ phải đoán biết chất lượng mạng của từng sinh viên, cơ chế **ABR kéo từ phía khách (Client-Driven Pull ABR)** cho phép trình phát liên tục ước lượng băng thông thực tế dựa trên kích thước và thời gian tải của từng phân đoạn `.ts` gần nhất, kết hợp giám sát mức đầy bộ đệm phát (playback buffer). Vì FFmpeg Worker đã đóng gói mọi mức độ phân giải (`360p` — 890 kbps, `720p` — 2.650 kbps, `1080p` — 4.850 kbps) với chu kỳ phân đoạn đồng nhất 4 giây và bắt đầu tại khung hình khóa độc lập (`independent_segments` / IDR keyframe), trình phát có thể nâng hoặc hạ độ phân giải ngay tại ranh giới mỗi phân đoạn 4 giây mà không gây khựng hình hay giật âm thanh. Sự kết hợp giữa ABR phía máy khách và Edge Cache phía Nginx vừa tối ưu trải nghiệm học tập trên mạng di động không ổn định, vừa tránh lãng phí băng thông máy chủ cho những thiết bị màn hình nhỏ.

Bảng 3.1 tổng kết toàn bộ hệ thống kỹ thuật điều phối lưu lượng xuyên suốt các tầng kiến trúc của dự án.

**Bảng 3.1. Tổng hợp kỹ thuật điều phối lưu lượng theo từng tầng kiến trúc PTIT EduCloud VOD**

| Tầng điều phối | Luồng lưu lượng phụ trách | Cơ chế kỹ thuật áp dụng | Giá trị hiệu năng & ổn định đạt được |
| :--- | :--- | :--- | :--- |
| **Luồng Ingest (Trình duyệt → MinIO)** | Tải lên tệp video gốc `.mp4/.mov/.mkv` | Direct-to-S3 **Presigned PUT URL** (bypass Backend & Nginx) | Giải phóng 100% RAM và băng thông tầng API khi upload video dung lượng lớn |
| **Tầng Biên — Load Balancer (`/api/*`)** | Yêu cầu API nghiệp vụ, Auth, Key Server | Nginx **`least_conn`** + Passive Healthcheck (`max_fails`, `fail_timeout`) + `keepalive` | Cân bằng tải tối ưu giữa các API nhẹ và nặng; tự động cô lập nút Backend lỗi |
| **Tầng Biên — Edge Cache (`/hls/*`)** | Phân đoạn `.ts`, danh sách `.m3u8`, `thumbnail.jpg` | Nginx **`proxy_cache`** (`levels=1:2`, `keys_zone`, `LRU`) + **`proxy_cache_lock on`** | Đạt Cache HIT tối đa trên dữ liệu mã hóa tĩnh; giảm trên 90% I/O đọc MinIO; chống hiệu ứng bầy đàn |
| **Tầng Xử lý bất đồng bộ (Worker)** | Chuyển mã H.264/AAC đa độ phân giải + AES-128 | Hàng đợi trạng thái SQLite + **Atomic Claim (`BEGIN IMMEDIATE`)** + tiến trình Worker tách biệt | Ngăn chặn nghẽn vòng lặp HTTP; tránh tranh chấp công việc giữa nhiều Worker |
| **Tầng Khách (Client Player)** | Thích ứng điều kiện mạng từng sinh viên | **HLS ABR (`hls.js` + MSE)** chuyển đổi 360p/720p/1080p theo ranh giới 4 giây | Triệt tiêu giật hình trên mạng yếu; không lãng phí băng thông tải trước phần chưa xem |

---

## CHƯƠNG 4: QUY TRÌNH KHÔI PHỤC DỊCH VỤ SAU THẢM HỌA (DISASTER RECOVERY SOP)

### 4.1. Phân loại cấp độ sự cố và kiến trúc sẵn sàng dự phòng

Trong kỹ thuật độ tin cậy hệ thống (Site Reliability Engineering — SRE), sự cố hạ tầng không phải là xác suất ngoại lệ mà là biến cố chắc chắn sẽ xảy ra theo thời gian vận hành. Giá trị thực tiễn của một hệ thống đám mây nằm ở khả năng **tự hấp thụ các lỗi cục bộ mà không gây gián đoạn người dùng** và sở hữu một **quy trình chuẩn hóa có thể lặp lại (Standard Operating Procedure — SOP)** để khôi phục nhanh chóng khi xảy ra thảm họa diện rộng.

Dựa trên cấu trúc hạ tầng thực tế của PTIT EduCloud VOD, các tình huống sự cố được phân loại thành bốn cấp độ tăng dần theo mức độ ảnh hưởng và cơ chế ứng phó tương ứng như trình bày tại Bảng 4.1.

**Bảng 4.1. Ma trận phân loại bốn cấp độ sự cố, cơ chế ứng phó và mục tiêu RPO/RTO**

| Cấp độ sự cố | Mô tả tình huống lỗi cụ thể | Cơ chế phản ứng của hệ thống | Tác động tới người học & Mục tiêu RPO/RTO |
| :--- | :--- | :--- | :--- |
| **Cấp độ 1 — Lỗi thành phần đơn lẻ** | (a) Hỏng 1–2 ổ đĩa trên cụm MinIO Primary (`EC:2`); hoặc (b) Sập 1 trong 2 nút Backend (`api-node-1` / `api-node-2`) | (a) MinIO tự tái dựng từ khối parity (Reed-Solomon) & tự chữa lành; (b) Nginx Passive Healthcheck (`max_fails`, `fail_timeout`) tự cô lập nút chết, dồn 100% tải sang nút còn lại | **Trong suốt hoàn toàn** với sinh viên; $RPO = 0$, $RTO \approx 0$ |
| **Cấp độ 2 — Ngừng hoạt động toàn cụm MinIO Primary** | Toàn bộ cụm MinIO Primary (`:9000`) sập tiến trình, mất kết nối mạng hoặc bảo trì phần cứng khẩn cấp | Nginx Edge Gateway tự động kích hoạt **Auto-Failover** chuyển luồng đọc `/hls/*` sang `MinIO DR Replica (:9010)` qua `upstream backup` và `proxy_next_upstream` | **Luồng xem bài giảng không gián đoạn** ($RTO_{\text{đọc}} \approx 0$); tạm hoãn upload video mới cho tới khi cụm chính hoạt động lại |
| **Cấp độ 3 — Hỏng/Xóa nhầm dữ liệu logic trên `hls-videos`** | Xóa nhầm bài giảng hoặc mất trắng đối tượng trong bucket `hls-videos` trên cụm chính | Đọc tức thời vẫn chuyển sang DR nhờ điều kiện `http_404` trong `proxy_next_upstream`; quản trị viên khôi phục bằng Rewind Versioning hoặc chạy `DR Restore` kéo toàn bộ từ DR về Primary | Luồng đọc không gián đoạn; $RPO \approx 0$ (với video đã mirror); $RTO_{\text{cụm chính}}$ bằng thời gian đồng bộ ngược |
| **Cấp độ 4 — Thảm họa toàn diện (Mất cả Primary & CSDL)** | Hư hỏng đồng thời cụm lưu trữ chính và tệp cơ sở dữ liệu SQLite WAL tại máy chủ vận hành | Dựng mới cụm MinIO Primary + tải bản chụp `.sqlite` mới nhất từ `system-backups` trên MinIO DR + kiểm tra khớp `MASTER_KEY` + phục hồi toàn bộ `hls-videos` từ DR | $RPO$ bằng khoảng thời gian từ lần chụp `VACUUM INTO` cuối cùng; $RTO$ gồm thời gian dựng lại hạ tầng + thời gian nạp DB và đồng bộ HLS |

### 4.2. Cơ chế tự động chuyển mạch tầng biên (Automatic Storage Failover — $RTO \approx 0$)

Điểm cốt lõi tạo nên tính liên tục dịch vụ vượt trội cho hệ thống PTIT EduCloud VOD là cơ chế **chuyển đổi dự phòng tự động theo mô hình Chủ động – Bị động (Active-Passive Storage Failover)** ngay tại tầng biên Nginx Edge Gateway đối với toàn bộ lưu lượng đọc `/hls/*`.

#### 4.2.1. Cấu trúc cụm lưu trữ `upstream backup` và điều kiện chuyển mạch `proxy_next_upstream`

Trong cấu hình cổng biên Nginx, tầng lưu trữ phân phát video được khai báo dưới dạng một cụm `upstream minio_hls_cluster` gồm hai thành viên phân cấp rõ ràng:
- **Nút chính (Primary Node — `127.0.0.1:9000` / `minio1:9000`):** Tiếp nhận 100% lưu lượng đọc trong điều kiện vận hành bình thường, đi kèm tham số kiểm tra sức khỏe thụ động `max_fails=2 fail_timeout=3s` (hoặc `5s` trong Docker) và thời gian chờ thiết lập kết nối ngắn `proxy_connect_timeout 2s` nhằm phát hiện sớm tình trạng nút chính không phản hồi mà không để trình phát video bị treo chờ lâu.
- **Nút dự phòng (Backup Node — `127.0.0.1:9010 backup` / `minio-backup:9010 backup`):** Từ khóa `backup` chỉ thị Nginx giữ nút này ở trạng thái dự bị hoàn toàn không nhận tải đọc thường nhật, và **chỉ định tuyến lưu lượng sang nút này khi toàn bộ các nút chính không khả dụng hoặc trả lỗi theo điều kiện quy định**.

Cơ chế chuyển mạch ở mức từng yêu cầu HTTP được kích hoạt thông qua chỉ thị:

`proxy_next_upstream error timeout http_500 http_502 http_503 http_504 http_404;`

Tập hợp bảy điều kiện này bao phủ toàn diện cả sự cố hạ tầng lẫn sự cố dữ liệu:
1. **`error` và `timeout`:** Xử lý tức thời khi tiến trình MinIO Primary bị sập, ngắt kết nối TCP đột ngột hoặc quá tải không thiết lập được kết nối trong 2 giây.
2. **`http_500`, `http_502`, `http_503`, `http_504`:** Xử lý tình huống cụm MinIO Primary vẫn mở cổng TCP nhưng bị mất Quorum (ví dụ hỏng vượt quá 2 trên 4 ổ đĩa) dẫn tới trả về lỗi máy chủ nội bộ hoặc dịch vụ không sẵn sàng.
3. **`http_404` (Cơ chế bảo vệ đặc biệt trước sự cố xóa nhầm cục bộ):** Trong trường hợp cụm MinIO Primary vẫn trực tuyến bình thường nhưng một hoặc toàn bộ đối tượng phân đoạn trong bucket `hls-videos` bị xóa nhầm cục bộ, truy vấn tới nút chính sẽ trả về `404 Not Found`. Thay vì trả lỗi vỡ video cho sinh viên, Nginx lập tức chuyển tiếp chính yêu cầu HTTP đó sang MinIO DR (`:9010`) để lấy bản sao nguyên vẹn và trả về `HTTP 200 OK` cho trình duyệt.

#### 4.2.2. Cộng hưởng giữa Edge Cache và Auto-Failover

Một ưu thế kiến trúc quan trọng là sự kết hợp giữa **Edge Proxy Cache** và **Auto-Failover**:
- Đối với các phân đoạn `.ts` đã nằm trong bộ nhớ đệm đĩa của Nginx, sự cố sập cụm MinIO Primary thậm chí không tạo ra bất kỳ độ trễ chuyển mạch nào do yêu cầu được đáp ứng ngay tại tầng biên (`X-Cache-Status: HIT`).
- Đối với các phân đoạn mới (`MISS`), Nginx tự động lấy từ MinIO DR (`:9010`), đồng thời lưu nạp ngay phân đoạn đó vào bộ nhớ đệm biên để phục vụ các sinh viên tiếp theo, giảm áp lực cho nút DR vốn có cấu hình nhỏ hơn cụm chính.
- Tiêu đề phản hồi `X-Storage-Node $upstream_addr` tự động ghi nhận địa chỉ nút thực tế đang phục vụ (hiển thị chuyển từ `127.0.0.1:9000` sang `127.0.0.1:9010`), giúp cả quản trị viên lẫn hệ thống giám sát nhận biết tức thời rằng hệ thống đang chạy ở chế độ dự phòng DR.

### 4.3. Quy trình chuẩn khôi phục dịch vụ 4 giai đoạn (Disaster Recovery SOP)

Auto-Failover chỉ là cơ chế **cầm máu tức thời** giúp duy trì tính liên tục ở chế độ chỉ đọc; hệ thống không thể vận hành vĩnh viễn trên nút dự phòng đơn lẻ vì lúc này không còn lớp dự phòng thứ hai và luồng tải lên bài giảng mới bị tạm dừng. Để đưa toàn bộ hệ thống trở lại trạng thái sẵn sàng đầy đủ (Full Redundancy) một cách kỷ luật và không phát sinh lỗi thứ cấp, PTIT EduCloud VOD chuẩn hóa **Quy trình Khôi phục Dịch vụ sau Thảm họa (DR SOP)** thành bốn giai đoạn tuần tự chặt chẽ.

#### Giai đoạn 1: Phát hiện sự cố, cô lập lỗi và đánh giá mức độ (Detection, Isolation & Triage)
- **Giám sát đa điểm:** Quản trị viên phát hiện sự cố thông qua ba nguồn tín hiệu đồng thời: (1) Bảng điều khiển *Cloud Operations & Disaster Recovery* thực hiện truy vấn định kỳ 4 giây/lần tới `GET /api/admin/overview` (gọi `HeadBucketCommand` và `ListObjectsV2Command` tới cả `primaryS3` và `backupS3`, hiển thị tức thời trạng thái `ONLINE`/`OFFLINE`, độ trễ ms và số lượng đối tượng từng bucket); (2) Kiểm tra điểm cuối sức khỏe tầng biên `/gateway-health` và `/api/health`; và (3) Theo dõi nhật ký lỗi dịch vụ và bảng sự kiện kiểm toán `system_events` (`severity = ERROR`).
- **Khoanh vùng và đóng băng luồng ghi (Write Freeze):** Xác định chính xác sự cố thuộc Cấp độ 1, 2, 3 hay 4 (theo Bảng 4.1). Nếu sự cố ở Cấp độ 2–4, tạm thời ngừng nhận tác vụ tải lên video mới và tạm dừng FFmpeg Worker nhằm tránh phát sinh bản ghi trạng thái `PROCESSING`/`FAILED` nửa chừng hoặc làm lệch dữ liệu giữa cơ sở dữ liệu và kho đối tượng trong lúc đang khôi phục.

#### Giai đoạn 2: Xác nhận duy trì liên tục dịch vụ và bảo vệ nguồn chân lý DR (Continuity & DR Protection)
- **Xác minh chế độ dự phòng đọc:** Kiểm tra trực tiếp tiêu đề `X-Storage-Node` trên luồng `/hls/*` xác nhận Nginx đã tự động chuyển hướng thành công sang `MinIO DR Replica (:9010)` và người học vẫn giải mã phát video bình thường qua Key Delivery Server.
- **Bảo vệ bản sao sạch trên cụm DR (Source-of-Truth Protection):** Tuyệt đối **không kích hoạt chiều đồng bộ xuôi** (`Primary` → `DR`, chẳng hạn `POST /api/admin/backup/run` hoặc `mc mirror primary drbackup`) trong khi cụm chính đang bị hỏng hoặc bị xóa trắng dữ liệu — bởi thao tác này có thể gây thảm họa thứ cấp là ghi đè trạng thái rỗng/lỗi từ cụm chính sang làm hỏng luôn bản sao sạch trên cụm dự phòng DR. Mọi thao tác trên cụm DR ở giai đoạn này phải tuân thủ nguyên tắc chỉ đọc (Read-Only).

#### Giai đoạn 3: Dựng lại hạ tầng cụm chính và phục hồi dữ liệu (Infrastructure Rebuild & Data Restoration)
Giai đoạn này xử lý khôi phục tuần tự từ hạ tầng nền, tầng dữ liệu đối tượng đến tầng cơ sở dữ liệu siêu dữ liệu:

1. **Tái thiết lập hạ tầng MinIO Primary:** Khởi tạo lại cụm lưu trữ chính với cấu trúc 4 ổ đĩa (hoặc 4 nút phân tán trong Docker Compose) bằng kịch bản tự động hóa hạ tầng (`start-infra-windows.ps1` hoặc `docker compose up -d`). Kịch bản tự động tái lập đầy đủ ba bucket (`raw-videos`, `hls-videos`, `system-backups`), bật lại **Bucket Versioning** trên `hls-videos` và `system-backups`, đồng thời áp đặt lại đúng chính sách truy cập `PRIVATE` (`anonymous none`) cho hai bucket nhạy cảm trước khi mở cổng phục vụ.
2. **Phục hồi kho đối tượng HLS từ MinIO DR về MinIO Primary:** Tùy theo quy mô dữ liệu và ngữ cảnh vận hành, hệ thống hỗ trợ hai phương thức phục hồi chuẩn hóa:
   - *Phục hồi qua giao diện và API quản trị (`POST /api/admin/dr/restore-hls`):* Kích hoạt hàm `restoreAllHlsFromBackup()` trong tầng dịch vụ S3. Cơ chế sử dụng vòng lặp phân trang `ListObjectsV2Command` kết hợp thẻ tiếp nối `ContinuationToken` (xử lý an toàn không giới hạn ngưỡng 1.000 đối tượng mặc định của S3 API) để liệt kê toàn bộ đối tượng trên `backupS3/hls-videos`, đọc luồng dữ liệu kèm đúng `Content-Type` (`application/vnd.apple.mpegurl`, `video/mp2t`, `image/jpeg`) và ghi phục hồi sang `primaryS3/hls-videos`, đồng thời đo đạc chính xác thời gian thực thi `rtoMs` và ghi sự kiện `DR_RESTORE_COMPLETED` vào `system_events`.
   - *Phục hồi khối lượng lớn qua dòng lệnh trực tiếp (`mc mirror`):* Với kho học liệu quy mô lớn hàng trăm gigabyte đến nhiều terabyte, quản trị viên sử dụng công cụ MinIO Client (`mc mirror drbackup/hls-videos primary/hls-videos`) để truyền tải song song đa luồng trực tiếp giữa hai cụm lưu trữ, bỏ qua tầng trung chuyển bộ nhớ của Node.js nhằm rút ngắn tối đa chỉ số RTO.
3. **Phục hồi cơ sở dữ liệu siêu dữ liệu (áp dụng với Cấp độ 4):**
   - Tạm dừng các tiến trình Backend API và Worker để loại bỏ hoàn toàn các tệp mở đang khóa trên hệ thống tệp.
   - Tải tệp bản chụp nóng `educloud-db-<timestamp>.sqlite` mới nhất từ `drbackup/system-backups/db-snapshots/`.
   - Xóa sạch các tệp `-wal` và `-shm` cũ còn sót lại của cơ sở dữ liệu hỏng (tránh tình trạng SQLite áp dụng nhầm nhật ký WAL cũ lên bản chụp mới gây hỏng dữ liệu), đặt tệp bản chụp vào đúng đường dẫn `DB_PATH` và kiểm tra toàn vẹn cấu trúc (`PRAGMA integrity_check`).
   - **Kiểm tra bắt buộc khóa mật mã gốc (`MASTER_KEY_HEX`):** Xác nhận biến môi trường trên máy chủ phục hồi nạp đúng giá trị Master Key 256-bit gốc đã dùng trước sự cố. Đây là điều kiện tiên quyết để hàm `unwrapDataKey()` có thể xác thực thẻ `AuthTag` (AES-256-GCM) và giải bọc chính xác khóa AES-128 của toàn bộ các bài giảng.

#### Giai đoạn 4: Kiểm chứng toàn vẹn, chuyển lưu lượng trở lại (Failback) và hậu kiểm (Verification, Failback & Post-Mortem)
Trước khi tuyên bố kết thúc sự cố, quản trị viên bắt buộc thực hiện quy trình nghiệm thu bốn bước:
1. **Đối soát dữ liệu lưu trữ:** So sánh số lượng đối tượng (`objectCount`) và tổng dung lượng (`totalBytes`) của bucket `hls-videos` trên cả MinIO Primary và MinIO DR bảo đảm trùng khớp 100%.
2. **Kiểm chứng toàn vẹn mật mã học End-to-End:** Thực thi kiểm tra xác thực cấp khóa (`GET /api/videos/:id/key`) xác nhận từ chối `HTTP 401` khi không có JWT, trả đúng 16 byte khóa khi có JWT hợp lệ, và giải mã AES-128-CBC một phân đoạn `.ts` tải từ cụm chính khôi phục ra đúng byte đồng bộ chuẩn MPEG-TS (`0x47`). Điều này xác nhận đồng thời cả ba thành phần (đối tượng `.ts` trên Primary, bản ghi `aes_key_wrapped`/`aes_iv_hex` trong SQLite và `MASTER_KEY` trên Backend) đều đồng bộ và nguyên vẹn tuyệt đối.
3. **Chuyển lưu lượng trở lại cụm chính (Failback):** Sau khi hết khoảng `fail_timeout` (3–5 giây), Nginx tự động dò thấy MinIO Primary (`:9000`) trực tuyến trở lại và đưa luồng đọc `/hls/*` quay về cụm chính (`X-Storage-Node: 127.0.0.1:9000`). Khởi động lại FFmpeg Worker và mở lại chức năng tải lên bài giảng cho giảng viên.
4. **Ghi nhận hậu kiểm (Post-Mortem):** Lưu trữ báo cáo sự cố kèm chỉ số RTO/RPO đo được từ `system_events`, xác định nguyên nhân gốc rễ (Root Cause Analysis) và cập nhật chu kỳ sao lưu hoặc cấu hình cảnh báo nhằm phòng ngừa tái diễn.

Bảng 4.2 hệ thống hóa toàn bộ quy trình DR SOP 4 giai đoạn theo đầu vào, hành động chuẩn và tiêu chí chuyển giai đoạn.

**Bảng 4.2. Quy trình chuẩn khôi phục dịch vụ sau thảm họa (DR SOP) 4 giai đoạn**

| Giai đoạn | Mục tiêu trọng tâm | Hành động kỹ thuật chuẩn hóa | Tiêu chí hoàn tất (Exit Criteria) |
| :--- | :--- | :--- | :--- |
| **1. Phát hiện & Cô lập** | Nhận diện đúng cấp độ lỗi; ngăn lan truyền sai lệch | Theo dõi `Cloud Ops Overview` (`ONLINE`/`OFFLINE`), `/gateway-health`, bảng `system_events`; phân loại cấp độ 1–4; tạm khóa luồng upload & Worker | Xác định rõ phạm vi hư hại; dừng hoàn toàn thao tác ghi phát sinh mới |
| **2. Duy trì liên tục (Failover)** | Bảo toàn trải nghiệm học tập; bảo vệ bản sao DR | Xác nhận Nginx đã định tuyến `/hls/*` sang `MinIO DR (:9010)` qua `upstream backup`; khóa nguyên tắc chỉ đọc trên DR (cấm đồng bộ xuôi từ Primary lỗi) | Luồng phát HLS hoạt động bình thường (`X-Storage-Node: :9010`); nguồn DR an toàn tuyệt đối |
| **3. Dựng lại & Phục hồi dữ liệu** | Tái thiết lập cụm chính và khôi phục 100% dữ liệu | Dựng lại MinIO Primary 4 ổ đĩa, tái tạo 3 buckets + Versioning + Policy Private; phục hồi `hls-videos` qua `restore-hls` / `mc mirror`; nạp bản chụp `.sqlite` mới nhất (xóa `-wal`/`-shm` cũ) & xác minh `MASTER_KEY` | Cụm Primary `ONLINE`; đủ 100% đối tượng HLS; CSDL vượt qua kiểm tra toàn vẹn |
| **4. Kiểm chứng, Failback & Hậu kiểm** | Bảo đảm toàn vẹn mật mã & đóng vòng đời sự cố | Đối soát số lượng/dung lượng Primary = DR; kiểm chứng giải mã AES-128 ra Sync Byte `0x47`; xác nhận Nginx quay về Primary; mở lại Worker & lập báo cáo Post-Mortem | 100% kiểm định E2E đạt; lưu lượng ổn định trên cụm chính; cập nhật `Audit Stream` |

### 4.4. Nguyên tắc diễn tập khôi phục định kỳ và mở rộng DR đa đám mây (Hybrid Cloud DR)

Một nguyên tắc bất di bất dịch trong quản trị độ tin cậy hệ thống là **“một kế hoạch sao lưu và khôi phục chưa từng được diễn tập thực tế thì không khác gì chưa tồn tại”** — chính là ý nghĩa của chữ số `0` (không lỗi sau kiểm thử khôi phục) trong chuẩn 3-2-1-1-0. Trên thực tế vận hành, rất nhiều hệ thống chỉ phát hiện bản sao lưu bị hỏng, thiếu quyền truy cập bucket, hoặc thất lạc Master Key vào đúng thời điểm thảm họa xảy ra. Do đó, PTIT EduCloud VOD tích hợp sẵn năng lực **diễn tập DR chủ động (Active DR Drill)** ngay trong bảng điều khiển quản trị (`Cloud Operations & Disaster Recovery`) và bộ kiểm thử tự động End-to-End, cho phép quản trị viên thực hành định kỳ quy trình giả lập mất cụm chính, đo lường chính xác chỉ số RTO theo tăng trưởng dung lượng kho học liệu và xác minh khả năng giải bọc khóa AES-256-GCM mà không cần chờ sự cố thật.

Bên cạnh đó, mô hình triển khai cục bộ hai cụm MinIO (Primary và DR) tại cùng một trung tâm dữ liệu vẫn tồn tại giới hạn địa lý nếu xảy ra thảm họa vật lý cấp độ toàn tòa nhà hoặc thiên tai khu vực. Nhờ lớp truy cập lưu trữ của hệ thống được chuẩn hóa hoàn toàn trên bộ thư viện chính thức `@aws-sdk/client-s3` (tách biệt cấu hình kết nối giữa `primaryS3` và `backupS3`), kiến trúc DR của PTIT EduCloud VOD có khả năng nâng cấp liền mạch lên mô hình **Đám mây lai dự phòng ngoại vi (Hybrid Cloud Geo-Redundant DR)**: giữ nguyên cụm MinIO Primary tại trung tâm dữ liệu của Học viện để hưởng lợi thế miễn phí băng thông chiều ra (Zero Egress Fee) cho sinh viên, đồng thời chỉ cần thay đổi biến cấu hình `S3_BACKUP_ENDPOINT` và bộ khóa truy cập của `backupS3` trỏ tới một bucket **Amazon S3** đặt tại vùng địa lý tách biệt (như `ap-southeast-1` Singapore) mà không phải chỉnh sửa logic nghiệp vụ sao lưu hay khôi phục. Cách tiếp cận này tối ưu hóa đồng thời bài toán kinh tế vận hành thường nhật và độ bền vững dữ liệu ở cấp độ liên vùng địa lý.

---

## KẾT LUẬN PHẦN 2 [CLO2]

Phần 2 [CLO2] đã hệ thống hóa đầy đủ cơ sở lý thuyết, nguyên lý thiết kế và cơ chế vận hành của bốn trụ cột cốt lõi trên nền tảng kiến trúc PTIT EduCloud VOD:

1. **Giải pháp sao lưu dữ liệu đa tầng** kết hợp chặt chẽ giữa chịu lỗi phần cứng tại chỗ (MinIO 4-Drive Reed-Solomon Erasure Coding `EC:2` và Bitrot Protection bằng HighwayHash), chống lỗi logic cục bộ (Bucket Versioning với `VersionId` và `Delete Marker`), sao lưu nóng cơ sở dữ liệu nhất quán ACID không gián đoạn (SQLite WAL kết hợp `VACUUM INTO`), và nhân bản cô lập chéo cụm sang MinIO DR Replica qua ba phương thức bổ trợ (Auto-Mirror theo sự kiện, On-demand Full Backup và `mc mirror` định kỳ) tuân thủ mô hình chuẩn 3-2-1-1-0.
2. **Giải pháp bảo mật dữ liệu và dịch vụ** theo nguyên tắc phòng thủ chiều sâu (Defense-in-Depth): khóa chặt kho `raw-videos` và `system-backups` ở chế độ `PRIVATE`, ủy quyền tải lên an toàn qua AWS SigV4 Presigned PUT URL giới hạn 900 giây, giải quyết triệt để mâu thuẫn giữa bản quyền học liệu và hiệu năng CDN bằng mã hóa tĩnh HLS AES-128-CBC kết hợp Envelope Encryption AES-256-GCM và Key Delivery Server cấm lưu đệm (`Cache-Control: no-store`), bảo vệ định danh đa phương thức (`bcrypt`, JWT phi trạng thái, Google OAuth 2.0 với `state` ký HMAC-SHA256 chống CSRF), áp đặt phân quyền hai lớp RBAC + Enrollment, cùng hệ thống phòng vệ biên Nginx Rate Limiting (thuật toán Leaky Bucket chia 3 vùng) và nhật ký kiểm toán truy vết `system_events`.
3. **Kỹ thuật điều phối lưu lượng và tối ưu phân phối biên** dựa trên nguyên lý tách rời ba mặt phẳng truyền dẫn (Ingest Bypass, Control Plane, Data Plane): cân bằng tải lớp ứng dụng `least_conn` kèm kiểm tra sức khỏe thụ động trên hai thực thể Backend phi trạng thái; bộ nhớ đệm biên Nginx Proxy Cache hai tầng RAM–Đĩa (`levels=1:2`, LRU) kết hợp `proxy_cache_lock on` triệt tiêu hiệu ứng bầy đàn; tách tải chuyển mã CPU bằng hàng đợi nguyên tử (`BEGIN IMMEDIATE`) và thích ứng băng thông phía máy khách với HLS ABR (`hls.js` + MSE).
4. **Quy trình khôi phục dịch vụ sau thảm họa (DR SOP)** phân cấp rõ bốn mức độ sự cố, khai thác sức mạnh chuyển mạch tự động tại tầng biên (`upstream backup` kết hợp `proxy_next_upstream` bao gồm cả `http_404`) để đạt $RTO \approx 0$ cho người đang xem bài giảng, đi kèm quy trình chuẩn hóa 4 giai đoạn khép kín từ phát hiện, cô lập, bảo vệ nguồn DR, dựng lại hạ tầng và phục hồi dữ liệu đến kiểm chứng toàn vẹn mật mã học (`0x47`), chuyển lưu lượng trở lại (Failback) và mở rộng sẵn sàng sang mô hình Hybrid Cloud DR.

Bốn trụ cột này không tồn tại rời rạc mà tương hỗ trực tiếp với nhau — tiêu biểu như mã hóa AES-128 giúp Edge Cache đạt tỷ lệ HIT tối đa mà vẫn giữ an toàn bản quyền, JWT phi trạng thái và OAuth `state` ký HMAC-SHA256 giúp Load Balancer `least_conn` phân tải tự do không cần Sticky Session, còn Bucket Versioning kết hợp MinIO DR và `proxy_next_upstream` bảo đảm tính liên tục dịch vụ trước cả lỗi phần cứng lẫn lỗi thao tác. Qua đó, hệ thống đáp ứng trọn vẹn các yêu cầu khắt khe về độ tin cậy, an toàn thông tin và khả năng sẵn sàng cao của một hệ thống điện toán đám mây hiện đại theo chuẩn đầu ra CLO2.
