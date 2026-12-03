import React, { useEffect, useMemo, useState } from "react";
import {
  UploadCloud,
  Film,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  HardDrive,
  AlertCircle,
  Play,
  Terminal,
  X,
} from "lucide-react";
import { apiFetch, formatBytes, formatDuration } from "../api/client";
import { Badge, Button, EmptyState } from "./ui/Primitives";
import { CsvUserImportPanel } from "./CsvUserImportPanel";
import {
  CollapsiblePanel,
  ProgressBar,
  RevealSection,
} from "./ui/Motion";

interface CourseItem {
  id: string;
  title: string;
  code: string;
}

interface VideoRecord {
  id: string;
  title: string;
  original_filename: string;
  status: "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
  progress_percent: number;
  duration_sec: number;
  file_size_bytes: number;
  resolutions: string[];
  mirrored_to_backup: number;
  course_id?: string;
  course_title?: string;
  error_message?: string;
  created_at: string;
}

interface InstructorStudioProps {
  courses: CourseItem[];
  onRefreshCourses: () => void;
  onOpenWatchRoom: (courseId: string) => void;
}

export const InstructorStudio: React.FC<InstructorStudioProps> = ({
  courses,
  onRefreshCourses,
  onOpenWatchRoom,
}) => {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    courses[0]?.id || "crs-cloud-computing"
  );
  const [lectureTitle, setLectureTitle] = useState<string>("");
  const [lectureDesc, setLectureDesc] = useState<string>("");
  const [isFreePreview, setIsFreePreview] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);

  const [uploadStage, setUploadStage] = useState<
    "IDLE" | "PRESIGNING" | "UPLOADING_S3" | "QUEUED" | "ERROR"
  >("IDLE");
  const [s3UploadPct, setS3UploadPct] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isGeneratingDemo, setIsGeneratingDemo] = useState<boolean>(false);

  // New course creation state
  const [showNewCourse, setShowNewCourse] = useState<boolean>(false);
  const [newCourseTitle, setNewCourseTitle] = useState<string>("");
  const [newCourseCode, setNewCourseCode] = useState<string>("");
  const [newCourseCategory, setNewCourseCategory] = useState<string>("Cloud Computing");
  const [newCourseLevel, setNewCourseLevel] = useState<string>("Chuyên ngành");
  const [newCourseDesc, setNewCourseDesc] = useState<string>("");
  const [creatingCourse, setCreatingCourse] = useState<boolean>(false);

  const fetchVideos = async () => {
    try {
      const { data } = await apiFetch<{ videos: VideoRecord[] }>("/api/videos");
      setVideos(data.videos);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchVideos();
    const timer = setInterval(fetchVideos, 2500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (courses.length > 0 && !selectedCourseId) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  const metrics = useMemo(() => {
    const ready = videos.filter((v) => v.status === "READY").length;
    const active = videos.filter(
      (v) => v.status === "UPLOADING" || v.status === "QUEUED" || v.status === "PROCESSING"
    ).length;
    return {
      totalCourses: courses.length,
      totalVideos: videos.length,
      readyStreams: ready,
      activeJobs: active,
    };
  }, [courses.length, videos]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTitle.trim() || !newCourseCode.trim()) return;
    setCreatingCourse(true);
    try {
      const { data } = await apiFetch<{ id: string }>("/api/courses", {
        method: "POST",
        body: JSON.stringify({
          title: newCourseTitle.trim(),
          code: newCourseCode.trim(),
          description:
            newCourseDesc.trim() ||
            "Học phần trực tuyến lưu trữ phân tán trên hạ tầng MinIO S3 và truyền phát HLS AES-128.",
          category: newCourseCategory,
          level: newCourseLevel,
        }),
      });
      setNewCourseTitle("");
      setNewCourseCode("");
      setNewCourseDesc("");
      setShowNewCourse(false);
      onRefreshCourses();
      setSelectedCourseId(data.id);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Lỗi tạo học phần");
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleDirectUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !lectureTitle.trim()) return;

    try {
      setUploadStage("PRESIGNING");
      setS3UploadPct(0);
      setStatusMessage("Đang khởi tạo AWS S3 Presigned PUT URL...");

      const { data: initData } = await apiFetch<{
        videoId: string;
        uploadUrl: string;
        rawBucket: string;
        rawKey: string;
      }>("/api/videos/init-upload", {
        method: "POST",
        body: JSON.stringify({
          title: lectureTitle.trim(),
          filename: selectedFile.name,
          contentType: selectedFile.type || "video/mp4",
          fileSizeBytes: selectedFile.size,
          courseId: selectedCourseId,
          lessonDescription: lectureDesc,
          isFreePreview,
        }),
      });

      setUploadStage("UPLOADING_S3");
      setStatusMessage(
        `Đang tải trực tiếp lên MinIO (${initData.rawBucket}/${initData.rawKey})...`
      );

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", initData.uploadUrl, true);
        xhr.setRequestHeader("Content-Type", selectedFile.type || "video/mp4");
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setS3UploadPct(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`MinIO PUT failed (${xhr.status})`));
        };
        xhr.onerror = () => reject(new Error("Lỗi kết nối trực tiếp tới MinIO (:9000)"));
        xhr.send(selectedFile);
      });

      await apiFetch(`/api/videos/${initData.videoId}/complete-upload`, {
        method: "POST",
      });

      setUploadStage("QUEUED");
      setStatusMessage(
        "Đã đẩy tệp gốc lên MinIO. Tiến trình FFmpeg Worker đang chuyển mã HLS đa độ phân giải và mã hóa AES-128."
      );
      setLectureTitle("");
      setLectureDesc("");
      setSelectedFile(null);
      await fetchVideos();
      onRefreshCourses();
    } catch (err: unknown) {
      setUploadStage("ERROR");
      setStatusMessage(err instanceof Error ? err.message : "Lỗi tải video lên MinIO");
    }
  };

  const handleGenerateDemoLecture = async () => {
    setIsGeneratingDemo(true);
    try {
      await apiFetch("/api/videos/generate-demo", {
        method: "POST",
        body: JSON.stringify({
          courseId: selectedCourseId,
          title:
            lectureTitle.trim() ||
            `Bài giảng Thực hành #${videos.length + 1}: Phân phối HLS AES-128 trên MinIO Cloud`,
        }),
      });
      setLectureTitle("");
      await fetchVideos();
      onRefreshCourses();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Lỗi khởi tạo luồng kiểm thử");
    } finally {
      setIsGeneratingDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Page Header */}
      <div className="pb-5 border-b border-line-subtle flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-content-primary tracking-tight">
            Instructor Studio
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-1">
            Quản lý học phần, tải tệp video gốc trực tiếp lên MinIO qua S3 Presigned URL và giám sát hàng đợi chuyển mã FFmpeg ABR.
          </p>
        </div>

        <Button
          variant={showNewCourse ? "secondary" : "primary"}
          size="md"
          aria-expanded={showNewCourse}
          onClick={() => setShowNewCourse((v) => !v)}
          leftIcon={
            showNewCourse ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )
          }
        >
          {showNewCourse ? "Đóng biểu mẫu" : "Tạo học phần mới"}
        </Button>
      </div>

      {/* Real-time Studio Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Học phần đang mở",
            value: metrics.totalCourses,
            valueClass: "text-content-primary",
          },
          {
            label: "Tổng video bài giảng",
            value: metrics.totalVideos,
            valueClass: "text-content-primary",
          },
          {
            label: "Luồng HLS sẵn sàng",
            value: metrics.readyStreams,
            valueClass: "text-emerald-600",
          },
          {
            label: "Đang chuyển mã FFmpeg",
            value: metrics.activeJobs,
            valueClass: "text-amber-600",
          },
        ].map((item, idx) => (
          <div
            key={item.label}
            style={{ "--stagger-index": idx } as React.CSSProperties}
            className="motion-stagger-item p-4 rounded-xl bg-surface border border-line-subtle"
          >
            <div className="text-xs text-content-secondary">{item.label}</div>
            <div className={`mt-1 text-xl font-semibold font-mono ${item.valueClass}`}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Smooth Collapsible Course Creation Form */}
      <CollapsiblePanel open={showNewCourse} unmountOnExit>
        <form
          onSubmit={handleCreateCourse}
          className="p-5 rounded-xl bg-surface border border-line shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
            <h2 className="text-sm font-semibold text-content-primary">
              Khởi tạo Học phần Mới
            </h2>
            <span className="text-xs text-content-muted">Thông tin bắt buộc đánh dấu *</span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="new-course-title" className="label-field">
                Tên học phần *
              </label>
              <input
                id="new-course-title"
                required
                value={newCourseTitle}
                onChange={(e) => setNewCourseTitle(e.target.value)}
                placeholder="VD: Kiến trúc Vi dịch vụ Đám mây"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="new-course-code" className="label-field">
                Mã học phần *
              </label>
              <input
                id="new-course-code"
                required
                value={newCourseCode}
                onChange={(e) => setNewCourseCode(e.target.value)}
                placeholder="VD: INT1499"
                className="input-field font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="new-course-cat" className="label-field">
                Chuyên ngành
              </label>
              <select
                id="new-course-cat"
                value={newCourseCategory}
                onChange={(e) => setNewCourseCategory(e.target.value)}
                className="input-field cursor-pointer"
              >
                <option value="Cloud Computing">Cloud Computing</option>
                <option value="Data Engineering">Data Engineering</option>
                <option value="Cyber Security">Cyber Security</option>
                <option value="Software Engineering">Software Engineering</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-4 items-end">
            <div className="sm:col-span-3">
              <label htmlFor="new-course-desc" className="label-field">
                Mô tả đề cương tóm tắt
              </label>
              <input
                id="new-course-desc"
                value={newCourseDesc}
                onChange={(e) => setNewCourseDesc(e.target.value)}
                placeholder="Tóm tắt mục tiêu và nội dung chính của học phần..."
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="new-course-level" className="label-field">
                Cấp độ đào tạo
              </label>
              <select
                id="new-course-level"
                value={newCourseLevel}
                onChange={(e) => setNewCourseLevel(e.target.value)}
                className="input-field cursor-pointer"
              >
                <option value="Cơ sở ngành">Cơ sở ngành</option>
                <option value="Chuyên ngành">Chuyên ngành</option>
                <option value="Nâng cao">Nâng cao</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowNewCourse(false)}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={creatingCourse}>
              Lưu học phần
            </Button>
          </div>
        </form>
      </CollapsiblePanel>

      {/* Main Upload & Stream Provisioning Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Direct-to-S3 Upload Form */}
        <form
          onSubmit={handleDirectUpload}
          className="lg:col-span-7 p-5 sm:p-6 rounded-xl bg-surface border border-line-subtle space-y-4"
        >
          <div className="pb-3 border-b border-line-subtle flex items-center justify-between">
            <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-brand-text" aria-hidden="true" />
              Tải lên Video Bài giảng (S3 Presigned PUT)
            </h2>
            <Badge variant="mono">raw-videos</Badge>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="upload-course" className="label-field">
                Học phần đích
              </label>
              <select
                id="upload-course"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="input-field cursor-pointer truncate"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.code}] {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="upload-title" className="label-field">
                Tiêu đề bài giảng *
              </label>
              <input
                id="upload-title"
                required
                value={lectureTitle}
                onChange={(e) => setLectureTitle(e.target.value)}
                placeholder="VD: Bài 2 - Kiến trúc Erasure Coding trên MinIO"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="upload-desc" className="label-field">
              Mô tả nội dung bài giảng
            </label>
            <input
              id="upload-desc"
              value={lectureDesc}
              onChange={(e) => setLectureDesc(e.target.value)}
              placeholder="Ghi chú nội dung hoặc tài liệu tham khảo đi kèm..."
              className="input-field"
            />
          </div>

          {/* Accessible File Dropzone */}
          <div>
            <label
              htmlFor="video-file-input"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) setSelectedFile(dropped);
              }}
              className={`group block rounded-xl border border-dashed p-6 text-center cursor-pointer transition-[border-color,background-color,transform] duration-component ease-out-quart ${
                isDraggingFile
                  ? "border-brand bg-brand-soft/40 scale-[1.005]"
                  : "border-line-strong hover:border-brand-muted hover:bg-slate-50/80 bg-canvas"
              }`}
            >
              <input
                id="video-file-input"
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
              <UploadCloud
                className="w-7 h-7 text-content-secondary group-hover:text-brand group-hover:-translate-y-0.5 transition-[color,transform] duration-component ease-out-quart mx-auto mb-2"
                aria-hidden="true"
              />
              {selectedFile ? (
                <div key={selectedFile.name} className="motion-text-swap space-y-1">
                  <p className="text-xs sm:text-sm font-medium text-emerald-700 font-mono">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-content-secondary">
                    Dung lượng: {formatBytes(selectedFile.size)} • Sẵn sàng đẩy trực tiếp lên MinIO
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-medium text-content-primary">
                    Chọn tệp video từ máy tính (.mp4, .mov, .mkv, .webm)
                  </p>
                  <p className="text-xs text-content-muted">
                    Tự động chuẩn hóa H.264/AAC đa độ phân giải 360p / 720p / 1080p và mã hóa AES-128
                  </p>
                </div>
              )}
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={isFreePreview}
                onChange={(e) => setIsFreePreview(e.target.checked)}
                className="rounded border-line bg-canvas text-brand focus:ring-brand-muted cursor-pointer"
              />
              Cho phép xem thử miễn phí (vẫn yêu cầu đăng nhập lấy khóa AES-128)
            </label>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!selectedFile || !lectureTitle.trim() || uploadStage === "UPLOADING_S3"}
              loading={uploadStage === "PRESIGNING" || uploadStage === "UPLOADING_S3"}
            >
              {uploadStage === "UPLOADING_S3"
                ? `Đang tải lên S3 (${s3UploadPct}%)`
                : "Tải lên & Xử lý HLS"}
            </Button>
          </div>

          {uploadStage !== "IDLE" && (
            <div className="motion-alert-enter p-3.5 rounded-lg bg-canvas border border-line-subtle space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={
                    uploadStage === "ERROR" ? "text-rose-700 font-medium" : "text-content-secondary"
                  }
                >
                  {statusMessage}
                </span>
                {uploadStage === "UPLOADING_S3" && (
                  <span className="font-mono font-medium text-content-primary">
                    {s3UploadPct}%
                  </span>
                )}
              </div>
              {uploadStage === "UPLOADING_S3" && (
                <ProgressBar
                  value={s3UploadPct}
                  animateOnMount={false}
                  trackClassName="w-full h-1.5 rounded-full bg-surface-elevated"
                  barClassName="bg-brand"
                />
              )}
            </div>
          )}
        </form>

        {/* Right 5 Cols: Synthetic Test Stream Utility */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-xl bg-surface border border-line-subtle flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
              <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
                <Terminal className="w-4 h-4 text-content-secondary" aria-hidden="true" />
                Khởi tạo Luồng Kiểm chuẩn Tự động
              </h2>
              <Badge variant="neutral">FFmpeg 1080p</Badge>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed">
              Công cụ hỗ trợ kiểm thử nhanh toàn bộ pipeline khi chưa có sẵn tệp MP4 trên thiết bị.
              Máy chủ sẽ tổng hợp luồng chuẩn 1920x1080 (24fps, âm thanh AAC), lưu vào{" "}
              <code className="font-mono text-content-primary">raw-videos</code> và kích hoạt nén ABR tự động.
            </p>

            <div className="space-y-2 pt-1 text-xs text-content-secondary">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-muted border border-line-subtle">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>Sinh khóa AES-128 riêng & bọc bằng AES-256-GCM Master Key</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-muted border border-line-subtle">
                <HardDrive className="w-4 h-4 text-brand-text shrink-0" aria-hidden="true" />
                <span>Tự động đồng bộ bản sao dự phòng sang MinIO DR (:9010)</span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            loading={isGeneratingDemo}
            onClick={handleGenerateDemoLecture}
            className="w-full"
          >
            {isGeneratingDemo
              ? "Đang tổng hợp & đẩy vào hàng đợi..."
              : "Sinh bài giảng kiểm chuẩn 1080p"}
          </Button>
        </div>
      </div>

      {/* Transcoding Pipeline Table */}
      <RevealSection>
        <div className="rounded-xl bg-surface border border-line-subtle overflow-hidden">
          <div className="px-5 py-3.5 bg-surface-muted border-b border-line-subtle flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
              <Film className="w-4 h-4 text-content-secondary" aria-hidden="true" />
              Hàng đợi Chuyển mã FFmpeg & Danh sách Video ({videos.length})
            </h2>
            <span className="text-[11px] font-mono text-content-muted">
              Đồng bộ trạng thái tự động (2.5s)
            </span>
          </div>

          {videos.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Film className="w-5 h-5" aria-hidden="true" />}
                title="Chưa có video bài giảng nào trong kho lưu trữ"
                description="Hãy chọn tệp MP4 tải lên ở khung bên trên hoặc khởi tạo một luồng kiểm chuẩn 1080p để kiểm tra pipeline."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas/60 text-content-muted border-b border-line-subtle uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Bài giảng / Tệp gốc</th>
                    <th className="px-4 py-3 font-medium">Trạng thái Xử lý</th>
                    <th className="px-4 py-3 font-medium">Độ phân giải ABR</th>
                    <th className="px-4 py-3 font-medium">Kích thước / Thời lượng</th>
                    <th className="px-4 py-3 font-medium">Mã hóa & Dự phòng</th>
                    <th className="px-5 py-3 font-medium text-right">Truy cập</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {videos.map((v) => (
                    <tr
                      key={v.id}
                      className="hover:bg-surface-muted/60 transition-colors duration-micro ease-in-out-cubic"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-content-primary text-xs sm:text-sm">
                          {v.title}
                        </div>
                        <div className="text-content-secondary mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{v.course_title || "Chưa liên kết học phần"}</span>
                          <span className="text-content-muted">•</span>
                          <span className="font-mono text-[11px] text-content-muted">
                            {v.original_filename}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 min-w-[170px]">
                        {v.status === "READY" ? (
                          <Badge variant="success">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            READY (100%)
                          </Badge>
                        ) : v.status === "FAILED" ? (
                          <Badge variant="danger" title={v.error_message}>
                            <AlertCircle className="w-3 h-3" aria-hidden="true" />
                            FAILED
                          </Badge>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-amber-700 font-mono text-[11px]">
                              <span className="inline-flex items-center gap-1.5">
                                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                                {v.status}
                              </span>
                              <span>{v.progress_percent}%</span>
                            </div>
                            <ProgressBar
                              value={v.progress_percent}
                              animateOnMount={false}
                              trackClassName="w-full h-1.5 rounded-full bg-slate-100"
                              barClassName="bg-amber-500"
                            />
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {v.resolutions.length > 0 ? (
                            v.resolutions.map((r) => (
                              <Badge key={r} variant="mono">
                                {r}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-content-muted">—</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-content-secondary whitespace-nowrap">
                        {formatBytes(v.file_size_bytes)} • {formatDuration(v.duration_sec)}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="space-y-0.5 text-[11px]">
                          <div className="text-content-primary font-medium">AES-128 Envelope</div>
                          <div
                            className={
                              v.mirrored_to_backup ? "text-emerald-600 font-medium" : "text-content-muted"
                            }
                          >
                            {v.mirrored_to_backup ? "DR Mirrored (:9010)" : "Pending DR Sync"}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        {v.status === "READY" && v.course_id && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onOpenWatchRoom(v.course_id!)}
                            leftIcon={<Play className="w-3 h-3" aria-hidden="true" />}
                          >
                            Phát thử
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </RevealSection>

      {/* Nhap hang loat danh sach sinh vien lop hoc phan bang CSV */}
      <RevealSection>
        <CsvUserImportPanel
          endpoint="/api/courses/import-students"
          allowRoleColumn={false}
          courses={courses}
          onImportComplete={onRefreshCourses}
        />
      </RevealSection>
    </div>
  );
};
