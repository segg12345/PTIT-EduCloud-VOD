import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env";

fs.mkdirSync(path.dirname(env.dbPath), { recursive: true });

export const db = new DatabaseSync(env.dbPath);

// Kich hoat che do WAL cho phep nhieu Backend Replica & Worker doc/ghi dong thoi an toan
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'INSTRUCTOR', 'STUDENT')),
      department TEXT DEFAULT 'Khoa CNTT1 - PTIT',
      auth_provider TEXT NOT NULL DEFAULT 'LOCAL',
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      code TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      level TEXT NOT NULL,
      thumbnail_gradient TEXT NOT NULL,
      instructor_id TEXT NOT NULL REFERENCES users(id),
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      raw_bucket TEXT NOT NULL,
      raw_key TEXT NOT NULL,
      hls_bucket TEXT NOT NULL,
      hls_master_key TEXT,
      thumbnail_key TEXT,
      status TEXT NOT NULL CHECK(status IN ('UPLOADING', 'QUEUED', 'PROCESSING', 'READY', 'FAILED')),
      progress_percent INTEGER NOT NULL DEFAULT 0,
      duration_sec REAL DEFAULT 0,
      file_size_bytes INTEGER DEFAULT 0,
      width INTEGER DEFAULT 0,
      height INTEGER DEFAULT 0,
      resolutions_json TEXT DEFAULT '[]',
      aes_key_wrapped TEXT,
      aes_iv_hex TEXT,
      mirrored_to_backup INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
      is_free_preview INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      enrolled_at TEXT NOT NULL,
      UNIQUE(user_id, course_id)
    );

    CREATE TABLE IF NOT EXISTS watch_progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      watched_seconds REAL NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS system_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('INFO', 'SUCCESS', 'WARN', 'ERROR')),
      actor TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  // Tu dong nang cap bang users neu CSDL cu chua co cot auth_provider / avatar_url
  const userCols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const colSet = new Set(userCols.map((c) => c.name));
  if (!colSet.has("auth_provider")) {
    db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'LOCAL'");
  }
  if (!colSet.has("avatar_url")) {
    db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT");
  }

  seedInitialData();
}

export function logSystemEvent(
  eventType: string,
  severity: "INFO" | "SUCCESS" | "WARN" | "ERROR",
  actor: string,
  message: string,
  metadata: Record<string, unknown> = {}
): void {
  try {
    const stmt = db.prepare(`
      INSERT INTO system_events (id, event_type, severity, actor, message, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      uuidv4(),
      eventType,
      severity,
      actor,
      message,
      JSON.stringify(metadata),
      new Date().toISOString()
    );
  } catch (err) {
    console.error("[EventLog Error]", err);
  }
}

function seedInitialData(): void {
  const existing = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
  if (existing.count > 0) return;

  const now = new Date().toISOString();
  const adminId = "usr-admin-ptit";
  const teacherId = "usr-teacher-ptit";
  const studentId = "usr-student-ptit";

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, role, department, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    adminId,
    "admin@ptit.edu.vn",
    bcrypt.hashSync("Admin@123", 10),
    "Quản trị Hạ tầng Cloud PTIT",
    "ADMIN",
    "Trung tâm Hạ tầng Số - PTIT",
    now
  );
  insertUser.run(
    teacherId,
    "giangvien@ptit.edu.vn",
    bcrypt.hashSync("Teacher@123", 10),
    "TS. Nguyễn Văn Minh",
    "INSTRUCTOR",
    "Ngành Kỹ thuật Dữ liệu - PTIT",
    now
  );
  insertUser.run(
    studentId,
    "sinhvien@ptit.edu.vn",
    bcrypt.hashSync("Student@123", 10),
    "Trần Hoàng Anh (B22DCKH)",
    "STUDENT",
    "Ngành Kỹ thuật Dữ liệu - PTIT",
    now
  );

  const course1Id = "crs-cloud-computing";
  const course2Id = "crs-data-engineering";

  const insertCourse = db.prepare(`
    INSERT INTO courses (id, title, code, description, category, level, thumbnail_gradient, instructor_id, is_published, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertCourse.run(
    course1Id,
    "Điện toán Đám mây & Kiến trúc Lưu trữ Phân tán",
    "INT14108",
    "Nghiên cứu chuyên sâu về kiến trúc Object Storage (AWS S3 / MinIO Erasure Coding), CDN Edge Caching, truyền phát video thích ứng HLS và mã hóa bảo mật luồng dữ liệu.",
    "Cloud Computing",
    "Chuyên ngành",
    "from-blue-600 via-indigo-600 to-violet-700",
    teacherId,
    now
  );

  insertCourse.run(
    course2Id,
    "Kỹ thuật Dữ liệu Lớn & Xử lý Luồng Thời gian thực",
    "DAT14205",
    "Thiết kế Data Lakehouse trên nền tảng S3-Compatible Object Storage, xây dựng pipeline bất đồng bộ, sao lưu đa vùng và khôi phục thảm họa (DR).",
    "Data Engineering",
    "Nâng cao",
    "from-emerald-600 via-teal-600 to-cyan-700",
    teacherId,
    now
  );

  // Tu dong ghi danh sinh vien mau vao khoa Dien toan dam may
  db.prepare(`
    INSERT INTO enrollments (id, user_id, course_id, enrolled_at)
    VALUES (?, ?, ?, ?)
  `).run(uuidv4(), studentId, course1Id, now);

  logSystemEvent(
    "SYSTEM_INIT",
    "SUCCESS",
    "system",
    "Khởi tạo CSDL EduCloud VOD và nạp dữ liệu mẫu học phần Điện toán Đám mây PTIT thành công."
  );
}
