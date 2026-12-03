import { Router, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { db, logSystemEvent } from "../db/database";
import { authenticate, optionalAuth, requireRole } from "../middlewares/auth.middleware";
import { env } from "../config/env";
import { importUsersFromCsv } from "../services/user-import.service";

export const coursesRouter = Router();

/**
 * DASHBOARD TRACKING TIEN DO CUA SINH VIEN DANG DANG NHAP
 * Tra ve tong quan tien do tung khoa hoc da ghi danh & chi tiet tung bai giang da xem
 */
coursesRouter.get("/my/student-dashboard", authenticate, (req: Request, res: Response) => {
  const userId = req.user!.id;

  const enrolledCourses = db
    .prepare(`
      SELECT
        c.id,
        c.code,
        c.title,
        c.category,
        c.level,
        c.description,
        u.full_name AS instructor_name,
        u.department AS instructor_department,
        e.enrolled_at,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
        (
          SELECT COUNT(*)
          FROM lessons l
          JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = ?
          WHERE l.course_id = c.id AND wp.completed = 1
        ) AS completed_lessons,
        (
          SELECT COALESCE(SUM(v.duration_sec), 0)
          FROM lessons l
          JOIN videos v ON v.id = l.video_id
          WHERE l.course_id = c.id AND v.status = 'READY'
        ) AS total_duration_sec,
        (
          SELECT COALESCE(SUM(wp.watched_seconds), 0)
          FROM lessons l
          JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = ?
          WHERE l.course_id = c.id
        ) AS total_watched_sec,
        (
          SELECT MAX(wp.updated_at)
          FROM lessons l
          JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = ?
          WHERE l.course_id = c.id
        ) AS last_activity_at
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = c.instructor_id
      WHERE e.user_id = ?
      ORDER BY COALESCE(last_activity_at, e.enrolled_at) DESC
    `)
    .all(userId, userId, userId, userId) as Array<Record<string, unknown>>;

  const formattedCourses = enrolledCourses.map((row) => {
    const totalLessons = Number(row.total_lessons || 0);
    const completedLessons = Number(row.completed_lessons || 0);
    const totalDur = Number(row.total_duration_sec || 0);
    const watchedSec = Number(row.total_watched_sec || 0);

    let progressPercent = 0;
    if (totalLessons > 0) {
      if (completedLessons > 0) {
        progressPercent = Math.min(100, Math.round((completedLessons / totalLessons) * 100));
      } else if (totalDur > 0 && watchedSec > 0) {
        progressPercent = Math.min(95, Math.round((watchedSec / totalDur) * 100));
      }
    }

    const status =
      totalLessons > 0 && completedLessons >= totalLessons
        ? "COMPLETED"
        : watchedSec > 0 || completedLessons > 0
        ? "IN_PROGRESS"
        : "NOT_STARTED";

    return {
      id: row.id,
      code: row.code,
      title: row.title,
      category: row.category,
      level: row.level,
      description: row.description,
      instructorName: row.instructor_name,
      instructorDepartment: row.instructor_department,
      enrolledAt: row.enrolled_at,
      totalLessons,
      completedLessons,
      totalDurationSec: totalDur,
      totalWatchedSec: Math.min(watchedSec, totalDur || watchedSec),
      progressPercent,
      lastActivityAt: row.last_activity_at || row.enrolled_at,
      status,
    };
  });

  const instructors = db
    .prepare(`
      SELECT id, full_name, email, department, avatar_url
      FROM users
      WHERE role = 'INSTRUCTOR'
      ORDER BY full_name ASC
    `)
    .all();

  const totalLessonsAll = formattedCourses.reduce((s, c) => s + c.totalLessons, 0);
  const completedLessonsAll = formattedCourses.reduce((s, c) => s + c.completedLessons, 0);
  const overallProgress =
    formattedCourses.length > 0
      ? Math.round(
          formattedCourses.reduce((s, c) => s + c.progressPercent, 0) / formattedCourses.length
        )
      : 0;

  res.json({
    summary: {
      enrolledCoursesCount: formattedCourses.length,
      completedCoursesCount: formattedCourses.filter((c) => c.status === "COMPLETED").length,
      totalLessons: totalLessonsAll,
      completedLessons: completedLessonsAll,
      overallProgress,
      totalWatchedSec: formattedCourses.reduce((s, c) => s + c.totalWatchedSec, 0),
    },
    enrolledCourses: formattedCourses,
    instructors,
  });
});

/**
 * DASHBOARD TRACKING TIEN DO TOAN BO SINH VIEN DANG KY KHOA HOC (CHO INSTRUCTOR & ADMIN)
 */
coursesRouter.get(
  "/instructor/tracking",
  authenticate,
  requireRole("INSTRUCTOR", "ADMIN"),
  (_req: Request, res: Response) => {
    const courseRows = db
      .prepare(`
        SELECT
          c.id,
          c.code,
          c.title,
          c.category,
          (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
          (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
          (
            SELECT COALESCE(SUM(v.duration_sec), 0)
            FROM lessons l
            JOIN videos v ON v.id = l.video_id
            WHERE l.course_id = c.id AND v.status = 'READY'
          ) AS total_duration_sec
        FROM courses c
        ORDER BY c.created_at DESC
      `)
      .all() as Array<Record<string, unknown>>;

    const rawTracking = db
      .prepare(`
        SELECT
          e.id AS enrollment_id,
          e.enrolled_at,
          u.id AS student_id,
          u.full_name AS student_name,
          u.email AS student_email,
          u.department AS student_department,
          u.avatar_url AS student_avatar,
          c.id AS course_id,
          c.code AS course_code,
          c.title AS course_title,
          (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
          (
            SELECT COUNT(*)
            FROM lessons l
            JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = u.id
            WHERE l.course_id = c.id AND wp.completed = 1
          ) AS completed_lessons,
          (
            SELECT COALESCE(SUM(wp.watched_seconds), 0)
            FROM lessons l
            JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = u.id
            WHERE l.course_id = c.id
          ) AS watched_seconds,
          (
            SELECT COALESCE(SUM(v.duration_sec), 0)
            FROM lessons l
            JOIN videos v ON v.id = l.video_id
            WHERE l.course_id = c.id AND v.status = 'READY'
          ) AS course_duration_sec,
          (
            SELECT MAX(wp.updated_at)
            FROM lessons l
            JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = u.id
            WHERE l.course_id = c.id
          ) AS last_activity_at
        FROM enrollments e
        JOIN users u ON u.id = e.user_id
        JOIN courses c ON c.id = e.course_id
        ORDER BY COALESCE(last_activity_at, e.enrolled_at) DESC
      `)
      .all() as Array<Record<string, unknown>>;

    const studentRecords = rawTracking.map((r) => {
      const totalLessons = Number(r.total_lessons || 0);
      const completedLessons = Number(r.completed_lessons || 0);
      const watchedSec = Number(r.watched_seconds || 0);
      const courseDur = Number(r.course_duration_sec || 0);

      let progressPercent = 0;
      if (totalLessons > 0) {
        if (completedLessons > 0) {
          progressPercent = Math.min(100, Math.round((completedLessons / totalLessons) * 100));
        } else if (courseDur > 0 && watchedSec > 0) {
          progressPercent = Math.min(95, Math.round((watchedSec / courseDur) * 100));
        }
      }

      const status =
        totalLessons > 0 && completedLessons >= totalLessons
          ? "COMPLETED"
          : watchedSec > 0 || completedLessons > 0
          ? "IN_PROGRESS"
          : "NOT_STARTED";

      return {
        enrollmentId: r.enrollment_id,
        enrolledAt: r.enrolled_at,
        studentId: r.student_id,
        studentName: r.student_name,
        studentEmail: r.student_email,
        studentDepartment: r.student_department,
        studentAvatar: r.student_avatar,
        courseId: r.course_id,
        courseCode: r.course_code,
        courseTitle: r.course_title,
        totalLessons,
        completedLessons,
        watchedSeconds: Math.min(watchedSec, courseDur || watchedSec),
        courseDurationSec: courseDur,
        progressPercent,
        lastActivityAt: r.last_activity_at || null,
        status,
      };
    });

    const courseStats = courseRows.map((c) => {
      const courseStudents = studentRecords.filter((s) => s.courseId === c.id);
      const completedCount = courseStudents.filter((s) => s.status === "COMPLETED").length;
      const inProgressCount = courseStudents.filter((s) => s.status === "IN_PROGRESS").length;
      const avgProgress =
        courseStudents.length > 0
          ? Math.round(
              courseStudents.reduce((sum, s) => sum + s.progressPercent, 0) /
                courseStudents.length
            )
          : 0;
      return {
        id: c.id,
        code: c.code,
        title: c.title,
        category: c.category,
        totalLessons: Number(c.total_lessons || 0),
        enrolledCount: courseStudents.length,
        completedCount,
        inProgressCount,
        avgProgress,
      };
    });

    const totalEnrollments = studentRecords.length;
    const completedEnrollments = studentRecords.filter((s) => s.status === "COMPLETED").length;
    const inProgressEnrollments = studentRecords.filter((s) => s.status === "IN_PROGRESS").length;
    const avgCompletionPercent =
      totalEnrollments > 0
        ? Math.round(
            studentRecords.reduce((sum, s) => sum + s.progressPercent, 0) / totalEnrollments
          )
        : 0;

    res.json({
      summary: {
        totalCourses: courseStats.length,
        totalEnrollments,
        uniqueStudents: new Set(studentRecords.map((s) => s.studentId)).size,
        completedEnrollments,
        inProgressEnrollments,
        avgCompletionPercent,
      },
      courseStats,
      studentRecords,
    });
  }
);

coursesRouter.get("/", optionalAuth, (req: Request, res: Response) => {
  const courses = db
    .prepare(`
      SELECT
        c.*,
        u.full_name AS instructor_name,
        u.department AS instructor_department,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count,
        (
          SELECT COALESCE(SUM(v.duration_sec), 0)
          FROM lessons l
          JOIN videos v ON v.id = l.video_id
          WHERE l.course_id = c.id AND v.status = 'READY'
        ) AS total_duration_sec
      FROM courses c
      JOIN users u ON u.id = c.instructor_id
      ORDER BY c.created_at DESC
    `)
    .all() as Array<Record<string, unknown>>;

  const enrolledSet = new Set<string>();
  if (req.user) {
    const rows = db
      .prepare("SELECT course_id FROM enrollments WHERE user_id = ?")
      .all(req.user.id) as Array<{ course_id: string }>;
    rows.forEach((r) => enrolledSet.add(r.course_id));
  }

  res.json({
    courses: courses.map((c) => ({
      ...c,
      is_enrolled: req.user
        ? req.user.role === "ADMIN" ||
          req.user.role === "INSTRUCTOR" ||
          enrolledSet.has(String(c.id))
        : false,
    })),
  });
});

coursesRouter.get("/:id", optionalAuth, (req: Request, res: Response) => {
  const courseId = String(req.params.id);
  const course = db
    .prepare(`
      SELECT c.*, u.full_name AS instructor_name, u.department AS instructor_department
      FROM courses c
      JOIN users u ON u.id = c.instructor_id
      WHERE c.id = ?
    `)
    .get(courseId) as Record<string, unknown> | undefined;

  if (!course) {
    res.status(404).json({ error: "Không tìm thấy khóa học." });
    return;
  }

  let isEnrolled = false;
  if (req.user) {
    if (req.user.role === "ADMIN" || req.user.role === "INSTRUCTOR") {
      isEnrolled = true;
    } else {
      const enr = db
        .prepare("SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?")
        .get(req.user.id, courseId);
      isEnrolled = Boolean(enr);
    }
  }

  const lessons = db
    .prepare(`
      SELECT
        l.id,
        l.course_id,
        l.title,
        l.description,
        l.sort_order,
        l.video_id,
        l.is_free_preview,
        l.created_at,
        v.status AS video_status,
        v.progress_percent AS video_progress,
        v.duration_sec,
        v.width,
        v.height,
        v.resolutions_json,
        v.hls_master_key,
        v.thumbnail_key,
        v.mirrored_to_backup
      FROM lessons l
      LEFT JOIN videos v ON v.id = l.video_id
      WHERE l.course_id = ?
      ORDER BY l.sort_order ASC, l.created_at ASC
    `)
    .all(courseId) as Array<Record<string, unknown>>;

  const progressMap = new Map<string, { watched_seconds: number; completed: number }>();
  if (req.user) {
    const progRows = db
      .prepare("SELECT lesson_id, watched_seconds, completed FROM watch_progress WHERE user_id = ?")
      .all(req.user.id) as Array<{ lesson_id: string; watched_seconds: number; completed: number }>;
    progRows.forEach((p) => progressMap.set(p.lesson_id, p));
  }

  const formattedLessons = lessons.map((l) => {
    const prog = progressMap.get(String(l.id));
    const canWatch = isEnrolled || Number(l.is_free_preview) === 1;
    const hlsUrl =
      canWatch && l.video_status === "READY" && l.hls_master_key
        ? `${env.cdnBaseUrl.replace(/\/$/, "")}/${l.hls_master_key}`
        : null;
    const thumbnailUrl = l.thumbnail_key
      ? `${env.cdnBaseUrl.replace(/\/$/, "")}/${l.thumbnail_key}`
      : null;

    let resolutions: string[] = [];
    try {
      resolutions = JSON.parse(String(l.resolutions_json || "[]"));
    } catch {
      resolutions = [];
    }

    return {
      id: l.id,
      courseId: l.course_id,
      title: l.title,
      description: l.description,
      sortOrder: l.sort_order,
      videoId: l.video_id,
      isFreePreview: Boolean(l.is_free_preview),
      videoStatus: l.video_status || null,
      videoProgress: l.video_progress ?? 0,
      durationSec: l.duration_sec || 0,
      resolutions,
      mirroredToBackup: Boolean(l.mirrored_to_backup),
      encryptedAes128: true,
      hlsUrl,
      thumbnailUrl,
      watchedSeconds: prog?.watched_seconds || 0,
      completed: Boolean(prog?.completed),
    };
  });

  res.json({
    course: {
      ...course,
      is_enrolled: isEnrolled,
    },
    lessons: formattedLessons,
  });
});

coursesRouter.post(
  "/",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  (req: Request, res: Response) => {
    const { title, code, description, category, level, thumbnailGradient } = req.body || {};
    if (!title || !code || !description) {
      res.status(400).json({ error: "Vui lòng nhập tên học phần, mã môn học và mô tả." });
      return;
    }

    const id = uuidv4();
    const now = new Date().toISOString();
    const gradient =
      thumbnailGradient || "from-indigo-600 via-purple-600 to-pink-600";

    db.prepare(`
      INSERT INTO courses (id, title, code, description, category, level, thumbnail_gradient, instructor_id, is_published, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      id,
      String(title).trim(),
      String(code).trim().toUpperCase(),
      String(description).trim(),
      String(category || "Cloud Computing"),
      String(level || "Chuyên ngành"),
      String(gradient),
      req.user!.id,
      now
    );

    logSystemEvent("COURSE_CREATED", "SUCCESS", req.user!.email, `Tạo khóa học mới: ${title} (${code})`);

    res.status(201).json({ id, title, code });
  }
);

coursesRouter.post("/:id/enroll", authenticate, (req: Request, res: Response) => {
  const courseId = String(req.params.id);
  const course = db.prepare("SELECT id, title FROM courses WHERE id = ?").get(courseId) as
    | { id: string; title: string }
    | undefined;

  if (!course) {
    res.status(404).json({ error: "Không tìm thấy khóa học." });
    return;
  }

  db.prepare(`
    INSERT OR IGNORE INTO enrollments (id, user_id, course_id, enrolled_at)
    VALUES (?, ?, ?, ?)
  `).run(uuidv4(), req.user!.id, courseId, new Date().toISOString());

  logSystemEvent(
    "COURSE_ENROLL",
    "INFO",
    req.user!.email,
    `Sinh viên ghi danh vào khóa học "${course.title}".`
  );

  res.json({ enrolled: true, courseId });
});

coursesRouter.post(
  "/:id/lessons",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  (req: Request, res: Response) => {
    const courseId = String(req.params.id);
    const { title, description, videoId, isFreePreview } = req.body || {};

    if (!title) {
      res.status(400).json({ error: "Vui lòng nhập tiêu đề bài giảng." });
      return;
    }

    const maxOrderRow = db
      .prepare("SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM lessons WHERE course_id = ?")
      .get(courseId) as { maxOrder: number };

    const lessonId = uuidv4();
    db.prepare(`
      INSERT INTO lessons (id, course_id, title, description, sort_order, video_id, is_free_preview, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      lessonId,
      courseId,
      String(title).trim(),
      String(description || "Bài giảng video lưu trữ phân tán trên MinIO & mã hóa HLS AES-128.").trim(),
      (maxOrderRow?.maxOrder || 0) + 1,
      videoId ? String(videoId) : null,
      isFreePreview ? 1 : 0,
      new Date().toISOString()
    );

    res.status(201).json({ id: lessonId, courseId });
  }
);

/**
 * NHAP HANG LOAT SINH VIEN TU CSV CHO GIANG VIEN & ADMIN
 * Khoa cung vai tro = STUDENT (chong leo thang dac quyen) va tu dong ghi danh vao hoc phan
 */
coursesRouter.post(
  "/import-students",
  authenticate,
  requireRole("ADMIN", "INSTRUCTOR"),
  (req: Request, res: Response) => {
    const { csvText, defaultCourseId, defaultPassword } = req.body || {};
    if (!csvText || typeof csvText !== "string") {
      res.status(400).json({ error: "Vui lòng gửi nội dung tệp CSV danh sách sinh viên." });
      return;
    }

    try {
      const summary = importUsersFromCsv(csvText, {
        actorEmail: req.user!.email,
        allowPrivilegedRoles: false, // Ep cung STUDENT cho luong Giang vien
        defaultCourseId: defaultCourseId ? String(defaultCourseId) : undefined,
        defaultPassword: defaultPassword ? String(defaultPassword) : undefined,
      });
      res.status(200).json(summary);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Lỗi xử lý file CSV." });
    }
  }
);
