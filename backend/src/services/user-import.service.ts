import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { db, logSystemEvent } from "../db/database";

export interface CsvImportErrorRow {
  line: number;
  email: string;
  reason: string;
}

export interface CsvImportSummary {
  totalRows: number;
  createdUsers: number;
  existingUsers: number;
  enrollmentsAdded: number;
  failedRows: number;
  durationMs: number;
  errors: CsvImportErrorRow[];
}

export interface CsvImportOptions {
  actorEmail: string;
  allowPrivilegedRoles: boolean; // Chi ADMIN moi duoc phep gan role INSTRUCTOR/ADMIN tu CSV
  defaultCourseId?: string;
  defaultPassword?: string;
  maxRows?: number;
}

/**
 * Bo phan tich CSV tuong thich RFC-4180 va Excel tieng Viet:
 * - Tu dong loai bo ky tu UTF-8 BOM (\uFEFF)
 * - Tu dong nhan dien dau phan tach ',' hoac ';' (Excel locale chau Au/Viet Nam)
 * - Ho tro chuoi nam trong ngoac kep ("Khoa CNTT1, PTIT")
 */
function parseCsvLines(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = cleaned.split("\n").filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ";" : ",";

  const rows: string[][] = [];
  for (const line of lines) {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    rows.push(cells);
  }
  return rows;
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function importUsersFromCsv(
  csvText: string,
  options: CsvImportOptions
): CsvImportSummary {
  const startMs = Date.now();
  const parsedRows = parseCsvLines(csvText);

  if (parsedRows.length < 2) {
    throw new Error("File CSV trống hoặc chỉ có dòng tiêu đề, chưa có dữ liệu sinh viên.");
  }

  const headers = parsedRows[0].map(normalizeHeader);
  const idxEmail = headers.findIndex((h) => ["email", "mail", "email_sv"].includes(h));
  const idxName = headers.findIndex((h) =>
    ["full_name", "fullname", "ho_ten", "hoten", "name"].includes(h)
  );
  const idxPass = headers.findIndex((h) =>
    ["password", "mat_khau", "matkhau", "pass"].includes(h)
  );
  const idxDept = headers.findIndex((h) =>
    ["department", "khoa", "nganh", "lop", "don_vi"].includes(h)
  );
  const idxRole = headers.findIndex((h) => ["role", "vai_tro"].includes(h));
  const idxCourse = headers.findIndex((h) =>
    ["course_code", "ma_hoc_phan", "ma_mon", "course"].includes(h)
  );

  if (idxEmail === -1) {
    throw new Error(
      "Thiếu cột bắt buộc 'email' ở dòng tiêu đề CSV. Mẫu chuẩn: email,full_name,password,department,course_code"
    );
  }

  const dataRows = parsedRows.slice(1);
  const limit = options.maxRows ?? 2000;
  if (dataRows.length > limit) {
    throw new Error(
      `Giới hạn import qua trình duyệt là ${limit.toLocaleString("vi-VN")} dòng/lần. Với danh sách lớn hơn, hãy dùng lệnh CLI: npm run import:users -- <file.csv>`
    );
  }

  // Tai truoc map ma hoc phan -> course.id de tu dong ghi danh nhanh
  const courseRows = db.prepare("SELECT id, UPPER(code) as code FROM courses").all() as Array<{
    id: string;
    code: string;
  }>;
  const courseByCode = new Map<string, string>();
  const validCourseIds = new Set<string>();
  for (const c of courseRows) {
    courseByCode.set(c.code, c.id);
    validCourseIds.add(c.id);
  }

  const fallbackCourseId =
    options.defaultCourseId && validCourseIds.has(options.defaultCourseId)
      ? options.defaultCourseId
      : null;

  // Giam salt rounds xuong 8 khi import hang loat >50 user de tranh timeout nhung van giu salt rieng tung user
  const bcryptRounds = dataRows.length > 50 ? 8 : 10;
  const fallbackPassword = (options.defaultPassword || "Ptit@2026").trim();

  const preparedRecords: Array<{
    line: number;
    email: string;
    fullName: string;
    passwordHash: string;
    department: string;
    role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
    targetCourseId: string | null;
  }> = [];

  const errors: CsvImportErrorRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const lineNum = i + 2;
    const rawEmail = (row[idxEmail] || "").trim().toLowerCase();

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      errors.push({ line: lineNum, email: rawEmail || "(trống)", reason: "Email không hợp lệ" });
      continue;
    }

    const rawName = idxName !== -1 ? (row[idxName] || "").trim() : "";
    const fullName = rawName || rawEmail.split("@")[0];

    const rawPass = idxPass !== -1 ? (row[idxPass] || "").trim() : "";
    const effectivePass = rawPass || fallbackPassword;
    if (effectivePass.length < 6) {
      errors.push({
        line: lineNum,
        email: rawEmail,
        reason: "Mật khẩu phải từ 6 ký tự trở lên",
      });
      continue;
    }

    const department =
      (idxDept !== -1 ? (row[idxDept] || "").trim() : "") || "Ngành Kỹ thuật Dữ liệu - PTIT";

    // Kiem soat phan quyen nghiem ngat: Giang vien chi duoc tao STUDENT
    let role: "ADMIN" | "INSTRUCTOR" | "STUDENT" = "STUDENT";
    if (options.allowPrivilegedRoles && idxRole !== -1) {
      const candidate = (row[idxRole] || "").trim().toUpperCase();
      if (candidate === "ADMIN" || candidate === "INSTRUCTOR" || candidate === "STUDENT") {
        role = candidate;
      }
    }

    let targetCourseId = fallbackCourseId;
    if (idxCourse !== -1) {
      const codeCell = (row[idxCourse] || "").trim().toUpperCase();
      if (codeCell) {
        if (courseByCode.has(codeCell)) {
          targetCourseId = courseByCode.get(codeCell)!;
        } else if (validCourseIds.has(codeCell)) {
          targetCourseId = codeCell;
        }
      }
    }

    preparedRecords.push({
      line: lineNum,
      email: rawEmail,
      fullName,
      passwordHash: bcrypt.hashSync(effectivePass, bcryptRounds),
      department,
      role,
      targetCourseId,
    });
  }

  let createdUsers = 0;
  let existingUsers = 0;
  let enrollmentsAdded = 0;
  const now = new Date().toISOString();

  const findUserStmt = db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)");
  const insertUserStmt = db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, role, department, auth_provider, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'LOCAL', ?)
  `);
  const insertEnrollStmt = db.prepare(`
    INSERT OR IGNORE INTO enrollments (id, user_id, course_id, enrolled_at)
    VALUES (?, ?, ?, ?)
  `);

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const rec of preparedRecords) {
      const existing = findUserStmt.get(rec.email) as { id: string } | undefined;
      let userId: string;

      if (existing) {
        userId = existing.id;
        existingUsers++;
      } else {
        userId = uuidv4();
        insertUserStmt.run(
          userId,
          rec.email,
          rec.passwordHash,
          rec.fullName,
          rec.role,
          rec.department,
          now
        );
        createdUsers++;
      }

      if (rec.targetCourseId) {
        const res = insertEnrollStmt.run(uuidv4(), userId, rec.targetCourseId, now);
        if (Number(res.changes || 0) > 0) {
          enrollmentsAdded++;
        }
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const durationMs = Date.now() - startMs;

  logSystemEvent(
    "BULK_IMPORT_USERS",
    errors.length > 0 && createdUsers === 0 ? "WARN" : "SUCCESS",
    options.actorEmail,
    `Import CSV hoàn tất (${durationMs}ms): Tạo mới ${createdUsers} user, bỏ qua ${existingUsers} đã tồn tại, tự động ghi danh ${enrollmentsAdded} lượt học phần (${errors.length} dòng lỗi).`,
    {
      totalRows: dataRows.length,
      createdUsers,
      existingUsers,
      enrollmentsAdded,
      failedRows: errors.length,
    }
  );

  return {
    totalRows: dataRows.length,
    createdUsers,
    existingUsers,
    enrollmentsAdded,
    failedRows: errors.length,
    durationMs,
    errors: errors.slice(0, 30),
  };
}
