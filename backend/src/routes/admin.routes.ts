import fs from "fs";
import path from "path";
import os from "os";
import { Router, Request, Response } from "express";
import { db, logSystemEvent } from "../db/database";
import { env } from "../config/env";
import { authenticate, requireRole } from "../middlewares/auth.middleware";
import {
  primaryS3,
  backupS3,
  inspectS3Node,
  uploadFileToS3,
  replicateVideoHlsToBackup,
  restoreAllHlsFromBackup,
} from "../services/s3.service";
import { importUsersFromCsv } from "../services/user-import.service";

export const adminRouter = Router();

adminRouter.get(
  "/overview",
  authenticate,
  requireRole("ADMIN"),
  async (_req: Request, res: Response) => {
    const [primaryStatus, backupStatus] = await Promise.all([
      inspectS3Node(primaryS3, [env.rawBucket, env.hlsBucket, env.backupBucket]),
      inspectS3Node(backupS3, [env.hlsBucket, env.backupBucket]),
    ]);

    const videoStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) AS ready,
          SUM(CASE WHEN status IN ('QUEUED', 'PROCESSING', 'UPLOADING') THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed,
          SUM(CASE WHEN mirrored_to_backup = 1 THEN 1 ELSE 0 END) AS mirrored
        FROM videos
      `)
      .get() as Record<string, number>;

    const counts = {
      users: (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c,
      courses: (db.prepare("SELECT COUNT(*) as c FROM courses").get() as { c: number }).c,
      lessons: (db.prepare("SELECT COUNT(*) as c FROM lessons").get() as { c: number }).c,
      enrollments: (db.prepare("SELECT COUNT(*) as c FROM enrollments").get() as { c: number }).c,
    };

    const events = db
      .prepare("SELECT * FROM system_events ORDER BY created_at DESC LIMIT 25")
      .all() as Array<Record<string, unknown>>;

    res.json({
      respondingNode: {
        instanceId: env.instanceId,
        port: env.port,
        pid: process.pid,
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        hostname: os.hostname(),
      },
      storage: {
        primaryCluster: {
          endpoint: env.s3Endpoint,
          architecture: "MinIO 4-Drive Distributed Erasure Coding (Reed-Solomon)",
          ...primaryStatus,
        },
        backupNode: {
          endpoint: env.s3BackupEndpoint,
          architecture: "MinIO Isolated Disaster Recovery Replica",
          ...backupStatus,
        },
      },
      securityAndTraffic: {
        encryption: "HLS AES-128-CBC + Envelope Encryption (AES-256-GCM Master Key)",
        uploadMechanism: "AWS S3 SigV4 Presigned PUT URL (Direct Browser-to-MinIO)",
        edgeGateway: "Nginx Reverse Proxy Cache + Least-Conn Load Balancer + Rate Limiting",
        autoFailover: "Nginx upstream backup -> Automatic failover :9000 -> :9010",
      },
      videoStats: {
        total: videoStats.total || 0,
        ready: videoStats.ready || 0,
        active: videoStats.active || 0,
        failed: videoStats.failed || 0,
        mirrored: videoStats.mirrored || 0,
      },
      counts,
      events,
    });
  }
);

/**
 * KICH HOAT SAO LUU TOAN HE THONG (Full Cloud Backup - Cau 2)
 * 1. Snapshot nong SQLite (VACUUM INTO) khong khoa DB -> day len ca Primary & Backup S3
 * 2. Dong bo toan bo cac video HLS sang Node MinIO Backup (:9010)
 */
adminRouter.post(
  "/backup/run",
  authenticate,
  requireRole("ADMIN"),
  async (req: Request, res: Response) => {
    const startMs = Date.now();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const snapDir = path.join(env.tmpTranscodeDir, "db-snapshots");
    fs.mkdirSync(snapDir, { recursive: true });
    const snapFile = path.join(snapDir, `educloud-db-${stamp}.sqlite`);

    try {
      const escapedSnap = snapFile.replace(/\\/g, "/").replace(/'/g, "''");
      db.exec(`VACUUM INTO '${escapedSnap}'`);

      const backupKey = `db-snapshots/educloud-db-${stamp}.sqlite`;
      await uploadFileToS3(primaryS3, env.backupBucket, backupKey, snapFile);
      await uploadFileToS3(backupS3, env.backupBucket, backupKey, snapFile);

      // Dong bo tat ca video READY chua duoc mirror sang Backup Node
      const readyVideos = db
        .prepare("SELECT id FROM videos WHERE status = 'READY'")
        .all() as Array<{ id: string }>;

      let syncedVideos = 0;
      let syncedObjects = 0;
      for (const v of readyVideos) {
        const count = await replicateVideoHlsToBackup(v.id);
        syncedObjects += count;
        syncedVideos++;
        db.prepare("UPDATE videos SET mirrored_to_backup = 1 WHERE id = ?").run(v.id);
      }

      const durationMs = Date.now() - startMs;
      logSystemEvent(
        "BACKUP_COMPLETED",
        "SUCCESS",
        req.user!.email,
        `Sao lưu toàn phần hoàn tất sau ${durationMs}ms: DB Snapshot (${backupKey}) + ${syncedVideos} video (${syncedObjects} HLS objects) sang MinIO Backup DR.`,
        { backupKey, syncedVideos, syncedObjects, durationMs }
      );

      res.json({
        success: true,
        backupKey,
        syncedVideos,
        syncedObjects,
        durationMs,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logSystemEvent("BACKUP_FAILED", "ERROR", req.user!.email, `Lỗi sao lưu hệ thống: ${msg}`);
      res.status(500).json({ error: `Sao lưu thất bại: ${msg}` });
    } finally {
      fs.rmSync(snapFile, { force: true });
    }
  }
);

/**
 * KICH HOAT QUY TRINH KHOI PHUC DICH VU TU BAN SAO LUU (Disaster Recovery Restore - Cau 2)
 */
adminRouter.post(
  "/dr/restore-hls",
  authenticate,
  requireRole("ADMIN"),
  async (req: Request, res: Response) => {
    const startMs = Date.now();
    try {
      const { restoredObjects } = await restoreAllHlsFromBackup();
      const rtoMs = Date.now() - startMs;

      logSystemEvent(
        "DR_RESTORE_COMPLETED",
        "SUCCESS",
        req.user!.email,
        `Khôi phục thảm họa (DR) thành công: Phục hồi ${restoredObjects} đối tượng HLS từ MinIO Backup về cụm chính. Thời gian RTO = ${rtoMs}ms.`,
        { restoredObjects, rtoMs }
      );

      res.json({
        success: true,
        restoredObjects,
        rtoMs,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logSystemEvent("DR_RESTORE_FAILED", "ERROR", req.user!.email, `Khôi phục DR lỗi: ${msg}`);
      res.status(500).json({ error: `Khôi phục thất bại: ${msg}` });
    }
  }
);

/**
 * QUAN TRI DANH SACH NGUOI DUNG & PHAN QUYEN RBAC (Danh rieng cho ADMIN)
 * Giup Admin nang quyen tai khoan Google SSO tu STUDENT len INSTRUCTOR hoac ADMIN
 */
adminRouter.get(
  "/users",
  authenticate,
  requireRole("ADMIN"),
  (_req: Request, res: Response) => {
    const users = db
      .prepare(`
        SELECT id, email, full_name, role, department, auth_provider, avatar_url, created_at
        FROM users
        ORDER BY
          CASE role WHEN 'ADMIN' THEN 1 WHEN 'INSTRUCTOR' THEN 2 ELSE 3 END,
          created_at DESC
      `)
      .all();
    res.json({ users });
  }
);

adminRouter.patch(
  "/users/:id/role",
  authenticate,
  requireRole("ADMIN"),
  (req: Request, res: Response) => {
    const targetId = String(req.params.id);
    const { role } = req.body || {};

    if (!["ADMIN", "INSTRUCTOR", "STUDENT"].includes(String(role))) {
      res.status(400).json({ error: "Vai trò không hợp lệ." });
      return;
    }

    if (targetId === req.user!.id && role !== "ADMIN") {
      res.status(400).json({ error: "Không thể tự hạ quyền tài khoản ADMIN đang đăng nhập." });
      return;
    }

    const targetUser = db
      .prepare("SELECT id, email, role FROM users WHERE id = ?")
      .get(targetId) as { id: string; email: string; role: string } | undefined;

    if (!targetUser) {
      res.status(404).json({ error: "Không tìm thấy người dùng." });
      return;
    }

    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(String(role), targetId);

    logSystemEvent(
      "RBAC_ROLE_UPDATED",
      "SUCCESS",
      req.user!.email,
      `Cập nhật phân quyền RBAC cho ${targetUser.email}: ${targetUser.role} -> ${role}.`,
      { targetId, oldRole: targetUser.role, newRole: role }
    );

    res.json({ success: true, userId: targetId, role });
  }
);

/**
 * NHAP HANG LOAT NGUOI DUNG TU FILE CSV (ADMIN - Ho tro da vai tro & tu dong ghi danh)
 */
adminRouter.post(
  "/users/import-csv",
  authenticate,
  requireRole("ADMIN"),
  (req: Request, res: Response) => {
    const { csvText, defaultCourseId, defaultPassword } = req.body || {};
    if (!csvText || typeof csvText !== "string") {
      res.status(400).json({ error: "Vui lòng gửi nội dung tệp CSV hợp lệ." });
      return;
    }

    try {
      const summary = importUsersFromCsv(csvText, {
        actorEmail: req.user!.email,
        allowPrivilegedRoles: true,
        defaultCourseId: defaultCourseId ? String(defaultCourseId) : undefined,
        defaultPassword: defaultPassword ? String(defaultPassword) : undefined,
      });
      res.status(200).json(summary);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Lỗi xử lý file CSV." });
    }
  }
);

/**
 * THONG KE TONG QUAN HE THONG LMS CHO ADMIN DASHBOARD
 */
adminRouter.get(
  "/analytics",
  authenticate,
  requireRole("ADMIN"),
  (_req: Request, res: Response) => {
    const roleCounts = db
      .prepare("SELECT role, COUNT(*) as count FROM users GROUP BY role")
      .all() as Array<{ role: string; count: number }>;

    const mapRole = (r: string) => roleCounts.find((x) => x.role === r)?.count || 0;

    const courses = db
      .prepare(`
        SELECT
          c.id,
          c.code,
          c.title,
          c.category,
          (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
          (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
          (
            SELECT COUNT(DISTINCT e.user_id)
            FROM enrollments e
            WHERE e.course_id = c.id
              AND (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) > 0
              AND (
                SELECT COUNT(*)
                FROM lessons l
                JOIN watch_progress wp ON wp.lesson_id = l.id AND wp.user_id = e.user_id
                WHERE l.course_id = c.id AND wp.completed = 1
              ) >= (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id)
          ) AS completed_students,
          (
            SELECT COALESCE(SUM(wp.watched_seconds), 0)
            FROM lessons l
            JOIN watch_progress wp ON wp.lesson_id = l.id
            WHERE l.course_id = c.id
          ) AS total_watched_sec
        FROM courses c
        ORDER BY enrolled_count DESC, c.created_at DESC
      `)
      .all() as Array<Record<string, unknown>>;

    const totalEnrollments = courses.reduce((s, c) => s + Number(c.enrolled_count || 0), 0);
    const totalCompleted = courses.reduce((s, c) => s + Number(c.completed_students || 0), 0);
    const totalWatchedSec = courses.reduce((s, c) => s + Number(c.total_watched_sec || 0), 0);

    const videoStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'READY' THEN 1 ELSE 0 END) AS ready,
          SUM(CASE WHEN mirrored_to_backup = 1 THEN 1 ELSE 0 END) AS mirrored
        FROM videos
      `)
      .get() as { total: number; ready: number; mirrored: number };

    res.json({
      kpi: {
        totalCourses: courses.length,
        totalStudents: mapRole("STUDENT"),
        totalInstructors: mapRole("INSTRUCTOR"),
        totalAdmins: mapRole("ADMIN"),
        totalEnrollments,
        completedEnrollments: totalCompleted,
        completionRatePercent:
          totalEnrollments > 0 ? Math.round((totalCompleted / totalEnrollments) * 100) : 0,
        readyVideos: videoStats.ready || 0,
        totalVideos: videoStats.total || 0,
        mirroredVideos: videoStats.mirrored || 0,
        totalWatchedMinutes: Math.round(totalWatchedSec / 60),
      },
      courseBreakdown: courses.map((c) => {
        const enr = Number(c.enrolled_count || 0);
        const comp = Number(c.completed_students || 0);
        return {
          id: c.id,
          code: c.code,
          title: c.title,
          category: c.category,
          enrolledCount: enr,
          totalLessons: Number(c.total_lessons || 0),
          completedStudents: comp,
          completionRate: enr > 0 ? Math.round((comp / enr) * 100) : 0,
        };
      }),
    });
  }
);
