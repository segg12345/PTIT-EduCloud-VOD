import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { Router, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { db, logSystemEvent } from "../db/database";
import { env } from "../config/env";
import { authenticate, requireRole } from "../middlewares/auth.middleware";
import { createPresignedPutUrl, primaryS3, uploadFileToS3 } from "../services/s3.service";
import { unwrapDataKey } from "../utils/crypto";

export const videosRouter = Router();

// Dem luot cap khoa AES-128 de tranh ghi log qua day dac tren moi segment
const keyAccessLogThrottle = new Map<string, number>();

videosRouter.get(
  "/",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  (_req: Request, res: Response) => {
    const videos = db
      .prepare(`
        SELECT
          v.id, v.title, v.original_filename, v.status, v.progress_percent,
          v.duration_sec, v.file_size_bytes, v.width, v.height,
          v.resolutions_json, v.hls_master_key, v.thumbnail_key,
          v.mirrored_to_backup, v.error_message, v.created_at, v.updated_at,
          u.full_name AS uploader_name,
          (SELECT l.course_id FROM lessons l WHERE l.video_id = v.id LIMIT 1) AS course_id,
          (SELECT c.title FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.video_id = v.id LIMIT 1) AS course_title
        FROM videos v
        JOIN users u ON u.id = v.uploaded_by
        ORDER BY v.created_at DESC
      `)
      .all() as Array<Record<string, unknown>>;

    res.json({
      videos: videos.map((v) => ({
        ...v,
        resolutions: JSON.parse(String(v.resolutions_json || "[]")),
        hlsUrl: v.hls_master_key
          ? `${env.cdnBaseUrl.replace(/\/$/, "")}/${v.hls_master_key}`
          : null,
        thumbnailUrl: v.thumbnail_key
          ? `${env.cdnBaseUrl.replace(/\/$/, "")}/${v.thumbnail_key}`
          : null,
      })),
    });
  }
);

/**
 * Buoc 1 Luong Upload: Tao Presigned PUT URL de trinh duyet upload thang len MinIO
 */
videosRouter.post(
  "/init-upload",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  async (req: Request, res: Response) => {
    try {
      const {
        title,
        filename,
        contentType,
        fileSizeBytes,
        courseId,
        lessonDescription,
        isFreePreview,
      } = req.body || {};

      if (!title || !filename) {
        res.status(400).json({ error: "Vui lòng cung cấp tiêu đề bài giảng và tên file video." });
        return;
      }

      const videoId = uuidv4();
      const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
      const rawKey = `uploads/${videoId}/${safeName}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO videos (
          id, title, original_filename, raw_bucket, raw_key, hls_bucket,
          status, progress_percent, file_size_bytes, uploaded_by, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'UPLOADING', 0, ?, ?, ?, ?)
      `).run(
        videoId,
        String(title).trim(),
        safeName,
        env.rawBucket,
        rawKey,
        env.hlsBucket,
        Number(fileSizeBytes || 0),
        req.user!.id,
        now,
        now
      );

      let lessonId: string | null = null;
      if (courseId) {
        const maxOrderRow = db
          .prepare("SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM lessons WHERE course_id = ?")
          .get(String(courseId)) as { maxOrder: number };

        lessonId = uuidv4();
        db.prepare(`
          INSERT INTO lessons (id, course_id, title, description, sort_order, video_id, is_free_preview, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          lessonId,
          String(courseId),
          String(title).trim(),
          String(
            lessonDescription ||
              "Bài giảng được truyền phát qua kiến trúc HLS Adaptive Bitrate & bảo vệ bởi mã hóa AES-128."
          ).trim(),
          (maxOrderRow?.maxOrder || 0) + 1,
          videoId,
          isFreePreview ? 1 : 0,
          now
        );
      }

      const uploadUrl = await createPresignedPutUrl(
        rawKey,
        String(contentType || "video/mp4"),
        900
      );

      logSystemEvent(
        "UPLOAD_PRESIGNED",
        "INFO",
        req.user!.email,
        `Cấp Presigned PUT URL trực tiếp lên MinIO (${env.rawBucket}/${rawKey}).`,
        { videoId, courseId, lessonId }
      );

      res.status(201).json({
        videoId,
        lessonId,
        rawBucket: env.rawBucket,
        rawKey,
        uploadUrl,
        expiresInSeconds: 900,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: `Không thể khởi tạo Presigned URL: ${msg}` });
    }
  }
);

/**
 * Buoc 2 Luong Upload: Sau khi PUT len MinIO thanh cong -> Day job vao hang doi QUEUED
 */
videosRouter.post(
  "/:id/complete-upload",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  (req: Request, res: Response) => {
    const videoId = String(req.params.id);
    const video = db.prepare("SELECT id, title FROM videos WHERE id = ?").get(videoId) as
      | { id: string; title: string }
      | undefined;

    if (!video) {
      res.status(404).json({ error: "Không tìm thấy bản ghi video." });
      return;
    }

    db.prepare(`
      UPDATE videos
      SET status = 'QUEUED', progress_percent = 1, updated_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), videoId);

    logSystemEvent(
      "UPLOAD_COMPLETED",
      "INFO",
      req.user!.email,
      `Upload hoàn tất lên MinIO. Đã đưa "${video.title}" vào hàng đợi nén FFmpeg HLS AES-128.`,
      { videoId }
    );

    res.json({ videoId, status: "QUEUED" });
  }
);

videosRouter.get("/:id/status", authenticate, (req: Request, res: Response) => {
  const videoId = String(req.params.id);
  const video = db
    .prepare(
      "SELECT id, title, status, progress_percent, duration_sec, resolutions_json, mirrored_to_backup, error_message, updated_at FROM videos WHERE id = ?"
    )
    .get(videoId) as Record<string, unknown> | undefined;

  if (!video) {
    res.status(404).json({ error: "Không tìm thấy video." });
    return;
  }

  res.json({
    ...video,
    resolutions: JSON.parse(String(video.resolutions_json || "[]")),
  });
});

/**
 * MAY CHU CAP KHOA GIAI MA HLS AES-128 (KEY DELIVERY SERVER - TRONG TAM CAU 2)
 * Chi khi nguoi xem gui JWT hop le VA da ghi danh khoa hoc, API moi giai boc (unwrap)
 * Data Key 16-byte tu Master Key va tra ve duoi dang nhi phan cho hls.js giai ma.
 */
videosRouter.get("/:id/key", authenticate, (req: Request, res: Response) => {
  const videoId = String(req.params.id);
  const video = db
    .prepare("SELECT id, title, status, aes_key_wrapped FROM videos WHERE id = ?")
    .get(videoId) as
    | { id: string; title: string; status: string; aes_key_wrapped: string | null }
    | undefined;

  if (!video || video.status !== "READY" || !video.aes_key_wrapped) {
    res.status(404).json({ error: "Khóa giải mã video chưa sẵn sàng." });
    return;
  }

  // Kiem tra quyen truy cap bai giang (RBAC + Enrollment)
  const user = req.user!;
  let authorized = user.role === "ADMIN" || user.role === "INSTRUCTOR";

  if (!authorized) {
    const accessRow = db
      .prepare(`
        SELECT l.id
        FROM lessons l
        LEFT JOIN enrollments e ON e.course_id = l.course_id AND e.user_id = ?
        WHERE l.video_id = ? AND (l.is_free_preview = 1 OR e.id IS NOT NULL)
        LIMIT 1
      `)
      .get(user.id, videoId);
    authorized = Boolean(accessRow);
  }

  if (!authorized) {
    logSystemEvent(
      "KEY_ACCESS_DENIED",
      "WARN",
      user.email,
      `Từ chối cấp khóa AES-128 cho video "${video.title}" (chưa đăng ký học phần).`,
      { videoId }
    );
    res.status(403).json({ error: "Bạn cần đăng ký khóa học để nhận khóa giải mã bài giảng này." });
    return;
  }

  try {
    const rawKeyBuffer = unwrapDataKey(video.aes_key_wrapped);

    const throttleKey = `${user.id}:${videoId}`;
    const nowMs = Date.now();
    if (!keyAccessLogThrottle.has(throttleKey) || nowMs - keyAccessLogThrottle.get(throttleKey)! > 60000) {
      keyAccessLogThrottle.set(throttleKey, nowMs);
      logSystemEvent(
        "KEY_DELIVERED",
        "SUCCESS",
        user.email,
        `Cấp khóa giải mã HLS AES-128 (16-byte Envelope Unwrap) cho bài giảng "${video.title}".`,
        { videoId, handledBy: env.instanceId }
      );
    }

    res
      .status(200)
      .set({
        "Content-Type": "application/octet-stream",
        "Content-Length": String(rawKeyBuffer.length),
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
      })
      .send(rawKeyBuffer);
  } catch (err) {
    console.error("[Key Unwrap Error]", err);
    res.status(500).json({ error: "Lỗi giải bọc khóa mã hóa video." });
  }
});

/**
 * Luu tien do hoc tap cua Sinh vien (Resume Playback)
 */
videosRouter.post("/:id/progress", authenticate, (req: Request, res: Response) => {
  const videoId = String(req.params.id);
  const { lessonId, watchedSeconds, completed } = req.body || {};

  if (!lessonId) {
    res.status(400).json({ error: "Thiếu lessonId." });
    return;
  }

  db.prepare(`
    INSERT INTO watch_progress (user_id, lesson_id, video_id, watched_seconds, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, lesson_id) DO UPDATE SET
      watched_seconds = excluded.watched_seconds,
      completed = MAX(watch_progress.completed, excluded.completed),
      updated_at = excluded.updated_at
  `).run(
    req.user!.id,
    String(lessonId),
    videoId,
    Math.max(0, Number(watchedSeconds || 0)),
    completed ? 1 : 0,
    new Date().toISOString()
  );

  res.json({ saved: true });
});

/**
 * Tien ich: Tu dong sinh 1 Video Bai giang HD mau bang FFmpeg (1080p, 16 giay) va day vao luong nen
 * Giup demo/test toan luong ngay lap tuc ke ca khi chua co san file .mp4 tren may!
 */
videosRouter.post(
  "/generate-demo",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  async (req: Request, res: Response) => {
    const { courseId, title } = req.body || {};
    const targetCourseId = String(courseId || "crs-cloud-computing");
    const lectureTitle = String(
      title || "Bài 1: Kiến trúc Lưu trữ MinIO Erasure Coding & Mã hóa HLS AES-128"
    );

    const videoId = uuidv4();
    const rawKey = `uploads/${videoId}/demo-lecture-1080p.mp4`;
    const tmpDir = path.join(env.tmpTranscodeDir, `gen-${videoId}`);
    const tmpMp4 = path.join(tmpDir, "demo-lecture-1080p.mp4");
    fs.mkdirSync(tmpDir, { recursive: true });

    try {
      await new Promise<void>((resolve, reject) => {
        const ff = spawn(
          "ffmpeg",
          [
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=1920x1080:rate=24:duration=16",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=528:sample_rate=44100:duration=16",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            tmpMp4,
          ],
          { windowsHide: true }
        );
        ff.on("error", reject);
        ff.on("close", (code) =>
          code === 0 ? resolve() : reject(new Error(`FFmpeg synth failed (${code})`))
        );
      });

      const sizeBytes = fs.statSync(tmpMp4).size;
      await uploadFileToS3(primaryS3, env.rawBucket, rawKey, tmpMp4, "video/mp4");

      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO videos (
          id, title, original_filename, raw_bucket, raw_key, hls_bucket,
          status, progress_percent, file_size_bytes, uploaded_by, created_at, updated_at
        )
        VALUES (?, ?, 'demo-lecture-1080p.mp4', ?, ?, ?, 'QUEUED', 2, ?, ?, ?, ?)
      `).run(videoId, lectureTitle, env.rawBucket, rawKey, env.hlsBucket, sizeBytes, req.user!.id, now, now);

      const maxOrderRow = db
        .prepare("SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM lessons WHERE course_id = ?")
        .get(targetCourseId) as { maxOrder: number };

      const lessonId = uuidv4();
      db.prepare(`
        INSERT INTO lessons (id, course_id, title, description, sort_order, video_id, is_free_preview, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        lessonId,
        targetCourseId,
        lectureTitle,
        "Video bài giảng Full HD 1080p được sinh tự động, lưu trên MinIO và băm thành 3 luồng 360p/720p/1080p kèm khóa bảo mật AES-128.",
        (maxOrderRow?.maxOrder || 0) + 1,
        videoId,
        now
      );

      logSystemEvent(
        "DEMO_VIDEO_GENERATED",
        "SUCCESS",
        req.user!.email,
        `Tạo tự động bài giảng mẫu 1080p "${lectureTitle}" và đưa vào pipeline mã hóa HLS.`,
        { videoId, lessonId }
      );

      res.status(201).json({ videoId, lessonId, status: "QUEUED" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: `Lỗi tạo video mẫu: ${msg}` });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
);
