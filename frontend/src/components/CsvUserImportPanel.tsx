import React, { useState } from "react";
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Users,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { Badge, Button } from "./ui/Primitives";

interface CourseOption {
  id: string;
  code: string;
  title: string;
}

interface ImportErrorRow {
  line: number;
  email: string;
  reason: string;
}

interface ImportSummary {
  totalRows: number;
  createdUsers: number;
  existingUsers: number;
  enrollmentsAdded: number;
  failedRows: number;
  durationMs: number;
  errors: ImportErrorRow[];
}

interface CsvUserImportPanelProps {
  endpoint: "/api/admin/users/import-csv" | "/api/courses/import-students";
  allowRoleColumn: boolean;
  courses: CourseOption[];
  onImportComplete?: () => void;
}

export const CsvUserImportPanel: React.FC<CsvUserImportPanelProps> = ({
  endpoint,
  allowRoleColumn,
  courses,
  onImportComplete,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState<string>("");
  const [previewCount, setPreviewCount] = useState<number>(0);
  const [defaultCourseId, setDefaultCourseId] = useState<string>("");
  const [defaultPassword, setDefaultPassword] = useState<string>("Ptit@2026");
  const [importing, setImporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const handleDownloadTemplate = () => {
    const header = allowRoleColumn
      ? "email,full_name,password,department,role,course_code"
      : "email,full_name,password,department,course_code";

    const sampleRows = allowRoleColumn
      ? [
          "b22dckh001@stu.ptit.edu.vn,Nguyễn Minh Anh,Ptit@2026,Ngành Kỹ thuật Dữ liệu - PTIT,STUDENT,INT14108",
          "b22dckh002@stu.ptit.edu.vn,Trần Đức Bảo,Ptit@2026,Ngành Kỹ thuật Dữ liệu - PTIT,STUDENT,INT14108",
          "gv.thinhgiang@ptit.edu.vn,ThS. Lê Hoàng Nam,Teacher@2026,Khoa CNTT1 - PTIT,INSTRUCTOR,",
        ]
      : [
          "b22dckh001@stu.ptit.edu.vn,Nguyễn Minh Anh,Ptit@2026,Ngành Kỹ thuật Dữ liệu - PTIT,INT14108",
          "b22dckh002@stu.ptit.edu.vn,Trần Đức Bảo,Ptit@2026,Ngành Kỹ thuật Dữ liệu - PTIT,INT14108",
          "b22dckh003@stu.ptit.edu.vn,Lê Thị Thu Hà,Ptit@2026,Khoa CNTT1 - PTIT,DAT14205",
        ];

    // Them UTF-8 BOM (\uFEFF) de Microsoft Excel hien thi tieng Viet chuan khong loi font
    const content = "\uFEFF" + [header, ...sampleRows].join("\r\n") + "\r\n";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = allowRoleColumn
      ? "mau_import_users_admin.csv"
      : "mau_import_sinhvien_ptit.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileSelect = async (file: File | null) => {
    setSelectedFile(file);
    setErrorMsg(null);
    setSummary(null);
    if (!file) {
      setCsvText("");
      setPreviewCount(0);
      return;
    }

    try {
      const text = await file.text();
      setCsvText(text);
      const nonEmptyLines = text
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      setPreviewCount(Math.max(0, nonEmptyLines.length - 1));
    } catch {
      setErrorMsg("Không thể đọc nội dung tệp CSV đã chọn.");
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;

    setImporting(true);
    setErrorMsg(null);
    setSummary(null);

    try {
      const { data } = await apiFetch<ImportSummary>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          csvText,
          defaultCourseId: defaultCourseId || undefined,
          defaultPassword: defaultPassword.trim() || "Ptit@2026",
        }),
      });
      setSummary(data);
      setSelectedFile(null);
      setCsvText("");
      setPreviewCount(0);
      onImportComplete?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi import danh sách CSV.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="rounded-xl bg-surface border border-line-subtle overflow-hidden">
      <div className="px-5 py-3.5 bg-surface-muted border-b border-line-subtle flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-content-primary flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-brand-text" aria-hidden="true" />
            Nhập hàng loạt Tài khoản Sinh viên từ tệp CSV
          </h2>
          <p className="text-[11px] text-content-secondary mt-0.5">
            {allowRoleColumn
              ? "Quyền ADMIN: Hỗ trợ nhập tối đa 2.000 tài khoản/lần (đa vai trò & tự động ghi danh học phần)."
              : "Quyền Giảng viên: Tự động khởi tạo tài khoản STUDENT và ghi danh vào lớp học phần."}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleDownloadTemplate}
          leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
        >
          Tải file mẫu .csv
        </Button>
      </div>

      <form onSubmit={handleImportSubmit} className="p-5 space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
          <div className="min-w-0">
            <label htmlFor={`csv-course-${endpoint}`} className="label-field">
              Tự động ghi danh học phần (mặc định nếu CSV trống cột course_code)
            </label>
            <select
              id={`csv-course-${endpoint}`}
              value={defaultCourseId}
              onChange={(e) => setDefaultCourseId(e.target.value)}
              className="input-field cursor-pointer truncate"
            >
              <option value="">Chỉ ghi danh theo cột course_code trong CSV</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.code}] {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor={`csv-pass-${endpoint}`} className="label-field">
              Mật khẩu mặc định (nếu CSV bỏ trống cột password)
            </label>
            <input
              id={`csv-pass-${endpoint}`}
              type="text"
              minLength={6}
              value={defaultPassword}
              onChange={(e) => setDefaultPassword(e.target.value)}
              placeholder="Ptit@2026"
              className="input-field font-mono"
            />
          </div>

          <div className="min-w-0">
            <label className="label-field">Chọn tệp danh sách (.csv)</label>
            <label className="group h-10 px-3.5 rounded-xl bg-canvas hover:bg-slate-50 border border-line hover:border-brand-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15 flex items-center justify-between gap-2 text-xs cursor-pointer transition-[background-color,border-color,box-shadow] duration-micro ease-out-quart">
              <span className="truncate text-content-secondary">
                {selectedFile ? selectedFile.name : "Chọn tệp .csv từ máy tính..."}
              </span>
              <Upload
                className="w-3.5 h-3.5 text-content-muted group-hover:text-brand group-hover:-translate-y-0.5 transition-[color,transform] duration-micro ease-out-quart shrink-0"
                aria-hidden="true"
              />
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileSelect(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
            <span>Cột hỗ trợ:</span>
            <Badge variant="mono">email *</Badge>
            <Badge variant="mono">full_name</Badge>
            <Badge variant="mono">password</Badge>
            <Badge variant="mono">department</Badge>
            <Badge variant="mono">course_code</Badge>
            {allowRoleColumn && <Badge variant="brand">role</Badge>}
          </div>

          <div className="flex items-center gap-3">
            {selectedFile && (
              <span className="motion-text-swap text-xs font-mono text-content-secondary">
                Phát hiện <strong className="text-content-primary">{previewCount}</strong> dòng dữ liệu
              </span>
            )}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={importing}
              disabled={!csvText.trim() || previewCount === 0}
              leftIcon={<Users className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              {importing ? "Đang nạp vào CSDL..." : "Thực thi Import CSV"}
            </Button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="motion-alert-enter p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {summary && (
          <div className="motion-alert-enter p-4 rounded-xl bg-slate-50 border border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Hoàn tất nạp danh sách trong {summary.durationMs}ms
              </div>
              <span className="text-[11px] font-mono text-content-muted">
                Tổng xử lý: {summary.totalRows} dòng
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                {
                  label: "Tạo mới",
                  val: summary.createdUsers,
                  cls: "text-emerald-600",
                },
                {
                  label: "Đã tồn tại (bỏ qua)",
                  val: summary.existingUsers,
                  cls: "text-content-primary",
                },
                {
                  label: "Lượt ghi danh môn",
                  val: summary.enrollmentsAdded,
                  cls: "text-brand",
                },
                {
                  label: "Dòng lỗi",
                  val: summary.failedRows,
                  cls: summary.failedRows > 0 ? "text-rose-600" : "text-content-secondary",
                },
              ].map((tile, idx) => (
                <div
                  key={tile.label}
                  style={{ "--stagger-index": idx } as React.CSSProperties}
                  className="motion-stagger-item px-3 py-2 rounded-lg bg-white border border-line-subtle"
                >
                  <div className="text-content-muted text-[11px]">{tile.label}</div>
                  <div className={`font-mono font-bold text-sm ${tile.cls}`}>{tile.val}</div>
                </div>
              ))}
            </div>

            {summary.errors.length > 0 && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 space-y-1 text-[11px] font-mono text-rose-700 max-h-32 overflow-y-auto">
                {summary.errors.map((err, i) => (
                  <div key={i}>
                    Dòng {err.line} ({err.email}): {err.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
};
