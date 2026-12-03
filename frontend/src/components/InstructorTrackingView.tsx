import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Download,
  Users,
  CheckCircle2,
  Clock,
  TrendingUp,
  RefreshCw,
} from "lucide-react";
import { apiFetch, formatDuration } from "../api/client";
import { InstructorTrackingPayload } from "../types/models";
import { Badge, Button, EmptyState } from "./ui/Primitives";
import {
  ProgressBar,
  RevealSection,
  SkeletonBlock,
  useReducedMotion,
} from "./ui/Motion";

interface DonutRingProps {
  percent: number;
  size?: number;
}

export const KpiDonutRing: React.FC<DonutRingProps> = ({ percent, size = 56 }) => {
  const reducedMotion = useReducedMotion();
  const r = 22;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const targetOffset = c - (clamped / 100) * c;
  const [ready, setReady] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setReady(true);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [reducedMotion]);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={ready ? targetOffset : c}
          style={{
            transition: reducedMotion
              ? "none"
              : "stroke-dashoffset 620ms var(--ease-out-expo)",
          }}
        />
      </svg>
      <span className="absolute text-[11px] font-mono font-bold text-white">{clamped}%</span>
    </div>
  );
};

interface InstructorTrackingViewProps {
  showKpiBanner?: boolean;
}

export const InstructorTrackingView: React.FC<InstructorTrackingViewProps> = ({
  showKpiBanner = true,
}) => {
  const [data, setData] = useState<InstructorTrackingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED"
  >("ALL");
  const [search, setSearch] = useState("");

  const fetchTracking = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await apiFetch<InstructorTrackingPayload>("/api/courses/instructor/tracking");
      setData(res.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchTracking(false);
  }, []);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.studentRecords.filter((rec) => {
      if (selectedCourseId !== "ALL" && rec.courseId !== selectedCourseId) return false;
      if (statusFilter !== "ALL" && rec.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.studentName.toLowerCase().includes(q) ||
        rec.studentEmail.toLowerCase().includes(q) ||
        rec.courseCode.toLowerCase().includes(q) ||
        rec.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [data, selectedCourseId, statusFilter, search]);

  const handleExportCsv = () => {
    const header =
      "Ho ten sinh vien,Email,Don vi,Ma hoc phan,Ten hoc phan,Bai hoan thanh,Tong bai,Tien do (%),Trang thai";
    const rows = filteredRecords.map((r) =>
      [
        `"${r.studentName}"`,
        r.studentEmail,
        `"${r.studentDepartment}"`,
        r.courseCode,
        `"${r.courseTitle}"`,
        r.completedLessons,
        r.totalLessons,
        r.progressPercent,
        r.status,
      ].join(",")
    );
    const content = "\uFEFF" + [header, ...rows].join("\r\n") + "\r\n";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bao_cao_tien_do_sinh_vien_ptit.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <SkeletonBlock className="h-72 rounded-2xl" />
      </div>
    );
  }

  const summary = data?.summary || {
    totalCourses: 0,
    totalEnrollments: 0,
    uniqueStudents: 0,
    completedEnrollments: 0,
    inProgressEnrollments: 0,
    avgCompletionPercent: 0,
  };

  const completedPct =
    summary.totalEnrollments > 0
      ? Math.round((summary.completedEnrollments / summary.totalEnrollments) * 100)
      : 0;
  const inProgressPct =
    summary.totalEnrollments > 0
      ? Math.round((summary.inProgressEnrollments / summary.totalEnrollments) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {showKpiBanner && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div
            style={{ "--stagger-index": 0 } as React.CSSProperties}
            className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#C84FA5] to-[#AE3D93] text-white shadow-sm flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-3xl font-extrabold font-mono">{summary.totalEnrollments}</div>
              <div className="text-xs font-medium text-white/90 mt-1">Lượt SV Ghi danh</div>
              <div className="text-[11px] text-white/75 mt-1">
                {summary.uniqueStudents} sinh viên duy nhất
              </div>
            </div>
            <KpiDonutRing percent={summary.totalEnrollments > 0 ? 100 : 0} />
          </div>

          <div
            style={{ "--stagger-index": 1 } as React.CSSProperties}
            className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#7B4CE2] to-[#5B46F6] text-white shadow-sm flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-3xl font-extrabold font-mono">
                {summary.avgCompletionPercent}%
              </div>
              <div className="text-xs font-medium text-white/90 mt-1">Tiến độ Hoàn thành TB</div>
              <div className="text-[11px] text-white/75 mt-1">
                Trên {summary.totalCourses} học phần
              </div>
            </div>
            <KpiDonutRing percent={summary.avgCompletionPercent} />
          </div>

          <div
            style={{ "--stagger-index": 2 } as React.CSSProperties}
            className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#4F8CF6] to-[#3B73DF] text-white shadow-sm flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-3xl font-extrabold font-mono">
                {summary.completedEnrollments}
              </div>
              <div className="text-xs font-medium text-white/90 mt-1">Hoàn thành 100%</div>
              <div className="text-[11px] text-white/75 mt-1">Đạt chuẩn hoàn tất môn</div>
            </div>
            <KpiDonutRing percent={completedPct} />
          </div>

          <div
            style={{ "--stagger-index": 3 } as React.CSSProperties}
            className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#12A5B6] to-[#0D8A99] text-white shadow-sm flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-3xl font-extrabold font-mono">
                {summary.inProgressEnrollments}
              </div>
              <div className="text-xs font-medium text-white/90 mt-1">Đang học bài giảng</div>
              <div className="text-[11px] text-white/75 mt-1">Có tương tác xem HLS</div>
            </div>
            <KpiDonutRing percent={inProgressPct} />
          </div>
        </div>
      )}

      {/* Course-Level Progress Overview Cards */}
      {data && data.courseStats.length > 0 && (
        <RevealSection>
          <div className="p-5 rounded-2xl bg-white border border-line-subtle shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-content-primary flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand" aria-hidden="true" />
                  Thống kê Tiến độ Hoàn thành theo từng Học phần
                </h3>
                <p className="text-xs text-content-muted">
                  Nhấn vào thẻ học phần để lọc nhanh danh sách sinh viên phía dưới.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                loading={refreshing}
                onClick={() => void fetchTracking(true)}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Cập nhật số liệu
              </Button>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.courseStats.map((cs) => {
                const active = selectedCourseId === cs.id;
                return (
                  <button
                    key={cs.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCourseId(active ? "ALL" : cs.id)}
                    className={`surface-card-interactive p-4 rounded-xl border text-left cursor-pointer space-y-2.5 ${
                      active
                        ? "bg-brand-soft/60 border-brand ring-1 ring-brand/25"
                        : "bg-slate-50/70 border-line-subtle hover:border-brand/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-white border border-line font-mono text-[11px] font-bold text-brand">
                        {cs.code}
                      </span>
                      <span className="text-xs font-mono font-bold text-content-primary">
                        {cs.avgProgress}% TB
                      </span>
                    </div>
                    <div className="text-xs font-bold text-content-primary line-clamp-1">
                      {cs.title}
                    </div>
                    <ProgressBar
                      value={cs.avgProgress}
                      trackClassName="w-full h-2 rounded-full bg-slate-200"
                      barClassName="bg-brand"
                    />
                    <div className="flex items-center justify-between text-[11px] text-content-muted">
                      <span>{cs.enrolledCount} SV đăng ký</span>
                      <span className="text-emerald-600 font-medium">
                        {cs.completedCount} hoàn thành
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </RevealSection>
      )}

      {/* Complete Per-Student Progress Tracking Table */}
      <RevealSection>
        <div className="rounded-2xl bg-white border border-line-subtle shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="p-5 border-b border-line-subtle space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-content-primary flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand" aria-hidden="true" />
                  Bảng Tracking Tiến độ Toàn bộ Sinh viên Đăng ký Khóa học ({filteredRecords.length})
                </h3>
                <p className="text-xs text-content-muted mt-0.5">
                  Theo dõi chi tiết số bài đã xem, thời lượng học tập và trạng thái hoàn thành của từng sinh viên.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={filteredRecords.length === 0}
                onClick={handleExportCsv}
                leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Xuất báo cáo (.CSV)
              </Button>
            </div>

            {/* Filters */}
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên, email sinh viên hoặc mã môn..."
                  className="input-field pl-9"
                />
              </div>

              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                aria-label="Lọc theo học phần"
                className="input-field cursor-pointer"
              >
                <option value="ALL">Tất cả học phần</option>
                {(data?.courseStats || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.code}] {c.title}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                aria-label="Lọc theo trạng thái hoàn thành"
                className="input-field cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="COMPLETED">Đã hoàn thành (100%)</option>
                <option value="IN_PROGRESS">Đang học</option>
                <option value="NOT_STARTED">Chưa bắt đầu</option>
              </select>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Users className="w-5 h-5" />}
                title="Chưa có dữ liệu sinh viên khớp bộ lọc"
                description="Hãy nhập danh sách sinh viên qua mục Import CSV hoặc yêu cầu sinh viên ghi danh vào học phần."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-content-muted uppercase text-[10px] tracking-wider border-b border-line-subtle">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Sinh viên</th>
                    <th className="px-4 py-3 font-semibold">Học phần đăng ký</th>
                    <th className="px-4 py-3 font-semibold">Bài hoàn thành</th>
                    <th className="px-4 py-3 font-semibold">Thời lượng xem</th>
                    <th className="px-4 py-3 font-semibold min-w-[160px]">Tiến độ (%)</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái</th>
                    <th className="px-5 py-3 font-semibold text-right">Hoạt động gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle">
                  {filteredRecords.map((rec) => (
                    <tr
                      key={rec.enrollmentId}
                      className="hover:bg-slate-50/80 transition-colors duration-micro ease-in-out-cubic"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          {rec.studentAvatar ? (
                            <img
                              src={rec.studentAvatar}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-indigo-100 text-brand text-[11px] font-bold flex items-center justify-center shrink-0">
                              {rec.studentName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-content-primary truncate">
                              {rec.studentName}
                            </div>
                            <div className="text-[11px] font-mono text-content-muted truncate">
                              {rec.studentEmail}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-content-primary">
                          <span className="font-mono text-brand mr-1">[{rec.courseCode}]</span>
                          <span className="line-clamp-1">{rec.courseTitle}</span>
                        </div>
                        <div className="text-[11px] text-content-muted">
                          {rec.studentDepartment}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono font-semibold text-content-primary">
                        {rec.completedLessons} / {rec.totalLessons}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-content-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-content-muted" aria-hidden="true" />
                          {formatDuration(rec.watchedSeconds)} /{" "}
                          {formatDuration(rec.courseDurationSec)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <ProgressBar
                            value={rec.progressPercent}
                            trackClassName="flex-1 h-2 rounded-full bg-slate-100"
                            barClassName={
                              rec.status === "COMPLETED"
                                ? "bg-emerald-500"
                                : rec.status === "IN_PROGRESS"
                                ? "bg-brand"
                                : "bg-slate-300"
                            }
                          />
                          <span className="font-mono font-bold text-content-primary w-9 text-right">
                            {rec.progressPercent}%
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {rec.status === "COMPLETED" ? (
                          <Badge variant="success">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Hoàn thành
                          </Badge>
                        ) : rec.status === "IN_PROGRESS" ? (
                          <Badge variant="brand">Đang học</Badge>
                        ) : (
                          <Badge variant="neutral">Chưa bắt đầu</Badge>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-right font-mono text-[11px] text-content-muted whitespace-nowrap">
                        {rec.lastActivityAt
                          ? new Date(rec.lastActivityAt).toLocaleString("vi-VN")
                          : `Ghi danh ${new Date(rec.enrolledAt).toLocaleDateString("vi-VN")}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </RevealSection>
    </div>
  );
};
