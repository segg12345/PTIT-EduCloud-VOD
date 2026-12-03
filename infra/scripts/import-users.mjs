/**
 * ============================================================================
 * SCRIPT CLI IMPORT HANG LOAT SINH VIEN TU FILE CSV (HO TRO 10.000+ DONG)
 * Cach dung:
 *   npm run import:users -- docs/sample_students_ptit.csv
 *   npm run import:users -- D:/danh_sach_sv.csv --course=INT14108 --allow-roles
 * ============================================================================
 */
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../..");
const backendDist = path.join(rootDir, "backend", "dist");

const { initDatabase } = require(path.join(backendDist, "db", "database.js"));
const { importUsersFromCsv } = require(path.join(backendDist, "services", "user-import.service.js"));

const args = process.argv.slice(2);
const csvArg = args.find((a) => !a.startsWith("--"));
const courseFlag = args.find((a) => a.startsWith("--course="))?.split("=")[1];
const allowRoles = args.includes("--allow-roles");

if (!csvArg) {
  console.log("Cach su dung: npm run import:users -- <duong-dan-file.csv> [--course=INT14108] [--allow-roles]");
  process.exit(1);
}

const fullCsvPath = path.resolve(process.cwd(), csvArg);
if (!fs.existsSync(fullCsvPath)) {
  console.error(`[ERROR] Khong tim thay file CSV: ${fullCsvPath}`);
  process.exit(1);
}

initDatabase();
const csvText = fs.readFileSync(fullCsvPath, "utf8");

let defaultCourseId;
if (courseFlag) {
  const { db } = require(path.join(backendDist, "db", "database.js"));
  const row = db
    .prepare("SELECT id FROM courses WHERE UPPER(code) = UPPER(?) OR id = ?")
    .get(courseFlag, courseFlag);
  if (row) defaultCourseId = row.id;
}

const result = importUsersFromCsv(csvText, {
  actorEmail: "cli-bulk-importer",
  allowPrivilegedRoles: allowRoles,
  defaultCourseId,
  maxRows: 100000,
});

console.log("\n=== KET QUA IMPORT HANG LOAT SINH VIEN (CSV CLI) ===");
console.log(`- Tong so dong xu ly   : ${result.totalRows}`);
console.log(`- Tao tai khoan moi    : ${result.createdUsers}`);
console.log(`- Da ton tai (bo qua)  : ${result.existingUsers}`);
console.log(`- Tu dong ghi danh mon : ${result.enrollmentsAdded}`);
console.log(`- Dong loi dinh dang   : ${result.failedRows}`);
console.log(`- Thoi gian thuc thi   : ${result.durationMs}ms`);
if (result.errors.length > 0) {
  console.log("\nChi tiet dong loi:");
  result.errors.forEach((e) => console.log(`  Dong ${e.line} (${e.email}): ${e.reason}`));
}
