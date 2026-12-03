import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  LogOut,
  Search,
  Play,
  CheckCircle2,
  Clock,
  GraduationCap,
  ShieldCheck,
  Plus,
  Menu,
  X,
  Bell,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { AuthUser, apiFetch, formatDuration } from "../api/client";
import { CourseSummary, StudentDashboardPayload } from "../types/models";
import { Badge, Button, EmptyState } from "./ui/Primitives";
import {
  AnimatedChartBar,
  MagneticWrap,
  MobileDrawer,
  ProgressBar,
  RevealSection,
  SkeletonBlock,
  TabPanelTransition,
  useReducedMotion,
} from "./ui/Motion";

interface StudentDashboardProps {
  user: AuthUser;
  allCourses: CourseSummary[];
  upstreamNode: string;
  onOpenCourse: (courseId: string) => void;
  onEnrollCourse: (courseId: string) => void;
  onLogout: () => void;
}

type StudentView = "OVERVIEW" | "CATALOG" | "TRACKING";

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  allCourses,
  upstreamNode,
  onOpenCourse,
  onEnrollCourse,
  onLogout,
}) => {
  const reducedMotion = useReducedMotion();
  const [view, setView] = useState<StudentView>("OVERVIEW");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [dashboard, setDashboard] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [ringReady, setRingReady] = useState<boolean>(reducedMotion);

  const loadDashboard = async () => {
    try {
      const { data } = await apiFetch<StudentDashboardPayload>(
        "/api/courses/my/student-dashboard"
      );
      setDashboard(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [allCourses]);

  useEffect(() => {
    if (reducedMotion) {
      setRingReady(true);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setRingReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [reducedMotion]);

  const enrolledCourses = dashboard?.enrolledCourses || [];
  const summary = dashboard?.summary || {
    enrolledCoursesCount: 0,
    completedCoursesCount: 0,
    totalLessons: 0,
    completedLessons: 0,
    overallProgress: 0,
    totalWatchedSec: 0,
  };

  const categories = useMemo(() => {
    const s = new Set<string>();
    allCourses.forEach((c) => {
      if (c.category) s.add(c.category);
    });
    return Array.from(s);
  }, [allCourses]);

  const filteredAllCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCourses.filter((c) => {
      if (selectedCategory !== "ALL" && c.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.instructor_name.toLowerCase().includes(q)
      );
    });
  }, [allCourses, searchQuery, selectedCategory]);

  const filteredEnrolled = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrolledCourses.filter((c) => {
      if (selectedCategory !== "ALL" && c.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.instructorName.toLowerCase().includes(q)
      );
    });
  }, [enrolledCourses, searchQuery, selectedCategory]);

  const unenrolledCourses = useMemo(
    () => allCourses.filter((c) => !c.is_enrolled),
    [allCourses]
  );

  // SVG Ring calculation for Profile Avatar
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const targetRingOffset =
    ringCircumference - (summary.overallProgress / 100) * ringCircumference;
  const ringOffset = ringReady ? targetRingOffset : ringCircumference;

  const firstActionCourseId =
    enrolledCourses[0]?.id || allCourses[0]?.id || null;

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 h-16 flex items-center gap-2.5 border-b border-line-subtle shrink-0">
        <div className="w-8 h-8 rounded-full bg-brand text-white flex items-center justify-center shadow-sm">
          <Sparkles className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <div className="text-sm font-extrabold tracking-tight text-brand">PTIT EDUCLOUD</div>
          <div className="text-[10px] font-medium text-content-muted">Student Learning Portal</div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-content-muted">
            Tổng quan
          </div>
          <nav className="space-y-1" aria-label="Điều hướng sinh viên">
            {(
              [
                { id: "OVERVIEW", label: "Dashboard", icon: LayoutDashboard },
                { id: "CATALOG", label: "Khám phá Học phần", icon: BookOpen },
                { id: "TRACKING", label: "Tracking Tiến độ", icon: BarChart3 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={active}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setView(item.id);
                    setMobileOpen(false);
                  }}
                  className={`sidebar-nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-brand-soft text-brand"
                      : "text-content-secondary hover:bg-slate-100 hover:text-content-primary"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-brand transition-[opacity,transform] duration-component ease-out-quart ${
                      active ? "opacity-100 scale-y-100" : "opacity-0 scale-y-50"
                    }`}
                  />
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Giảng viên phụ trách */}
        {dashboard && dashboard.instructors.length > 0 && (
          <div>
            <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-content-muted">
              Giảng viên phụ trách
            </div>
            <div className="space-y-2 px-1">
              {dashboard.instructors.map((inst) => (
                <div
                  key={inst.id}
                  className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-50 transition-colors duration-micro ease-in-out-cubic"
                >
                  <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0">
                    {inst.full_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-content-primary truncate">
                      {inst.full_name}
                    </div>
                    <div className="text-[10px] text-content-muted truncate">
                      {inst.department}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Settings / Logout */}
      <div className="p-4 border-t border-line-subtle space-y-2">
        <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-line-subtle text-[10px] font-mono text-content-muted flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="truncate">MinIO • {upstreamNode}</span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 active:scale-[0.98] transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          Đăng xuất
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-line-subtle px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-brand text-white flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          </div>
          <span className="text-sm font-bold text-brand">PTIT EduCloud</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label="Mở menu sinh viên"
          className="p-2 rounded-lg border border-line text-content-secondary hover:bg-slate-50 active:scale-95 transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      <MobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ariaLabel="Menu điều hướng sinh viên"
      >
        {SidebarContent}
      </MobileDrawer>

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-60 bg-white border-r border-line-subtle shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Center Workspace */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-7 py-5 space-y-6">
        {/* Top Search & Filter Bar matching Reference Image 3 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-content-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm học phần, mã môn hoặc giảng viên..."
              className="input-field pl-10 pr-4 text-xs sm:text-sm"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Lọc chuyên ngành"
            className="input-field sm:w-auto text-xs font-medium cursor-pointer"
          >
            <option value="ALL">Tất cả chuyên ngành</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <TabPanelTransition panelKey={view} className="space-y-6">
          {/* OVERVIEW VIEW */}
          {view === "OVERVIEW" && (
            <>
              {/* Featured Violet Banner matching Reference Image 3 */}
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#5B46F6] via-[#6C56F8] to-[#7D66FA] p-6 sm:p-7 text-white shadow-sm">
                <div className="relative z-10 max-w-xl space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-indigo-100">
                    ONLINE COURSES • PTIT EDUCLOUD VOD
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold leading-snug">
                    Nâng cao kỹ năng với hệ thống Video Bài giảng Đám mây bảo mật AES-128
                  </h1>
                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    {firstActionCourseId && (
                      <MagneticWrap>
                        <button
                          type="button"
                          onClick={() => onOpenCourse(firstActionCourseId)}
                          className="group inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 hover:shadow-lg text-white text-xs font-semibold transition-[background-color,transform,box-shadow] duration-micro ease-out-quart active:scale-[0.975] cursor-pointer"
                        >
                          <span>Tiếp tục học ngay</span>
                          <span className="w-5 h-5 rounded-full bg-white text-slate-900 flex items-center justify-center transition-transform duration-micro ease-out-quart group-hover:translate-x-0.5">
                            <Play className="w-2.5 h-2.5 fill-current ml-0.5" aria-hidden="true" />
                          </span>
                        </button>
                      </MagneticWrap>
                    )}
                    <button
                      type="button"
                      onClick={() => setView("TRACKING")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-[background-color,transform] duration-micro ease-out-quart active:scale-[0.975] cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                      Xem bảng tiến độ chi tiết
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Enrolled Progress Pill Cards (matching "2/8 Watched" row) */}
              {enrolledCourses.length > 0 && (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {enrolledCourses.slice(0, 3).map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onOpenCourse(c.id)}
                      style={{ "--stagger-index": idx } as React.CSSProperties}
                      className="motion-stagger-item surface-card-interactive p-4 rounded-2xl bg-white border border-line-subtle hover:border-brand/40 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-3.5 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-content-muted">
                          {c.completedLessons}/{c.totalLessons} Bài đã hoàn thành •{" "}
                          <span className="font-mono text-brand font-semibold">
                            {c.progressPercent}%
                          </span>
                        </div>
                        <div className="text-xs font-bold text-content-primary truncate mt-0.5">
                          [{c.code}] {c.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Continue Watching Grid */}
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-content-primary">
                    Tiếp tục học ({filteredEnrolled.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView("CATALOG")}
                    className="text-xs font-semibold text-brand hover:text-brand-hover hover:underline transition-colors duration-micro cursor-pointer"
                  >
                    Xem tất cả học phần
                  </button>
                </div>

                {loading ? (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[1, 2].map((n) => (
                      <SkeletonBlock key={n} className="h-56 rounded-2xl" />
                    ))}
                  </div>
                ) : filteredEnrolled.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen className="w-5 h-5" />}
                    title="Bạn chưa ghi danh học phần nào khớp bộ lọc"
                    description="Hãy mở mục Khám phá Học phần để đăng ký khóa học và bắt đầu xem bài giảng video."
                    action={
                      <Button variant="primary" size="sm" onClick={() => setView("CATALOG")}>
                        Khám phá Học phần ngay
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredEnrolled.map((course, idx) => (
                      <article
                        key={course.id}
                        style={{ "--stagger-index": idx + 1 } as React.CSSProperties}
                        className="motion-stagger-item surface-card-interactive rounded-2xl bg-white border border-line-subtle hover:border-brand/40 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {/* Clean Academic Video Cover */}
                          <div className="h-28 bg-slate-900 p-4 flex flex-col justify-between relative">
                            <div className="flex items-center justify-between">
                              <span className="px-2 py-0.5 rounded-md bg-white/15 text-white font-mono text-[11px] font-semibold">
                                {course.code}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                AES-128
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-300">
                              <span>{course.totalLessons} bài giảng HLS</span>
                              <span className="font-mono">
                                {formatDuration(course.totalDurationSec)}
                              </span>
                            </div>
                          </div>

                          <div className="p-4 space-y-2.5">
                            <Badge variant="brand" className="text-[10px]">
                              {course.category}
                            </Badge>
                            <h3 className="text-sm font-bold text-content-primary leading-snug line-clamp-2">
                              {course.title}
                            </h3>

                            {/* Progress bar */}
                            <div className="space-y-1 pt-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-content-muted">Tiến độ hoàn thành</span>
                                <span className="font-mono font-semibold text-brand">
                                  {course.progressPercent}%
                                </span>
                              </div>
                              <ProgressBar value={course.progressPercent} />
                            </div>
                          </div>
                        </div>

                        <div className="px-4 py-3 border-t border-line-subtle flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {course.instructorName.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-[11px] font-medium text-content-secondary truncate">
                              {course.instructorName}
                            </span>
                          </div>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => onOpenCourse(course.id)}
                            leftIcon={<PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />}
                          >
                            Vào học
                          </Button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* TRACKING TABLE (Shown in BOTH Overview bottom & Dedicated Tracking view) */}
          {(view === "OVERVIEW" || view === "TRACKING") && (
            <RevealSection>
              <section className="rounded-2xl bg-white border border-line-subtle shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
                <div className="px-5 py-4 border-b border-line-subtle flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-content-primary">
                      Bảng Tracking Tiến độ Khóa học của bạn
                    </h2>
                    <p className="text-xs text-content-muted mt-0.5">
                      Cập nhật tự động theo số bài giảng đã hoàn thành và thời lượng xem video thực tế.
                    </p>
                  </div>
                  <Badge variant="brand" className="font-mono">
                    Tổng tiến độ: {summary.overallProgress}%
                  </Badge>
                </div>

                {filteredEnrolled.length === 0 ? (
                  <div className="p-8 text-center text-xs text-content-muted">
                    Chưa có khóa học nào trong danh sách theo dõi.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-content-muted uppercase text-[10px] tracking-wider border-b border-line-subtle">
                        <tr>
                          <th className="px-5 py-3 font-semibold">Học phần & Giảng viên</th>
                          <th className="px-4 py-3 font-semibold">Chuyên ngành</th>
                          <th className="px-4 py-3 font-semibold">Bài hoàn thành</th>
                          <th className="px-4 py-3 font-semibold">Thời lượng xem</th>
                          <th className="px-4 py-3 font-semibold min-w-[150px]">Tiến độ (%)</th>
                          <th className="px-4 py-3 font-semibold">Trạng thái</th>
                          <th className="px-5 py-3 font-semibold text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {filteredEnrolled.map((c) => (
                          <tr
                            key={c.id}
                            className="hover:bg-slate-50/80 transition-colors duration-micro ease-in-out-cubic"
                          >
                            <td className="px-5 py-3.5">
                              <div className="font-semibold text-content-primary">
                                <span className="font-mono text-brand mr-1.5">[{c.code}]</span>
                                {c.title}
                              </div>
                              <div className="text-[11px] text-content-muted mt-0.5">
                                GV: {c.instructorName}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant="brand">{c.category}</Badge>
                            </td>
                            <td className="px-4 py-3.5 font-mono font-semibold text-content-primary">
                              {c.completedLessons} / {c.totalLessons}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-content-secondary">
                              {formatDuration(c.totalWatchedSec)} /{" "}
                              {formatDuration(c.totalDurationSec)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <ProgressBar
                                  value={c.progressPercent}
                                  trackClassName="flex-1 h-2 rounded-full bg-slate-100"
                                  barClassName={
                                    c.status === "COMPLETED" ? "bg-emerald-500" : "bg-brand"
                                  }
                                />
                                <span className="font-mono font-semibold text-content-primary w-9 text-right">
                                  {c.progressPercent}%
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              {c.status === "COMPLETED" ? (
                                <Badge variant="success">
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                  Hoàn thành
                                </Badge>
                              ) : c.status === "IN_PROGRESS" ? (
                                <Badge variant="brand">Đang học</Badge>
                              ) : (
                                <Badge variant="neutral">Chưa bắt đầu</Badge>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onOpenCourse(c.id)}
                              >
                                Vào học
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </RevealSection>
          )}

          {/* ALL COURSES CATALOG VIEW */}
          {view === "CATALOG" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-content-primary">
                    Tất cả Học phần trên PTIT EduCloud
                  </h2>
                  <p className="text-xs text-content-muted">
                    Đăng ký ghi danh học phần để mở khóa xem luồng video HLS AES-128.
                  </p>
                </div>
                <span className="text-xs font-mono text-content-muted">
                  {filteredAllCourses.length} học phần
                </span>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {filteredAllCourses.map((course, idx) => (
                  <article
                    key={course.id}
                    style={{ "--stagger-index": idx } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-white border border-line-subtle hover:border-brand/40 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-800">
                            {course.code}
                          </span>
                          <Badge variant="brand">{course.category}</Badge>
                        </div>
                        {course.is_enrolled ? (
                          <Badge variant="success">Đã ghi danh</Badge>
                        ) : (
                          <Badge variant="neutral">Mở đăng ký</Badge>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-content-primary">{course.title}</h3>
                      <p className="text-xs text-content-secondary leading-relaxed line-clamp-2">
                        {course.description}
                      </p>
                      <div className="text-xs text-content-muted flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          GV:{" "}
                          <strong className="text-content-primary">{course.instructor_name}</strong>{" "}
                          • {course.instructor_department}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-line-subtle flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-xs text-content-muted font-mono">
                        <span>{course.lesson_count} bài</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {formatDuration(course.total_duration_sec)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {course.is_enrolled ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => onOpenCourse(course.id)}
                          >
                            Vào phòng học
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onOpenCourse(course.id)}
                            >
                              Đề cương
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onEnrollCourse(course.id)}
                            >
                              Ghi danh
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </TabPanelTransition>
      </main>

      {/* Right Profile & Analytics Sidebar matching Reference Image 3 */}
      <aside className="hidden xl:flex w-80 bg-white border-l border-line-subtle p-6 flex-col gap-6 shrink-0 sticky top-0 h-screen overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-content-primary">Hồ sơ học tập</h2>
          <Badge variant="brand">STUDENT</Badge>
        </div>

        {/* Avatar with Circular SVG Progress Ring */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="relative w-24 h-24 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#EEF0FF"
                strokeWidth="6"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#5B46F6"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{
                  transition: reducedMotion
                    ? "none"
                    : "stroke-dashoffset 620ms var(--ease-out-expo)",
                }}
              />
            </svg>
            <div className="absolute inset-2.5 rounded-full overflow-hidden bg-indigo-50 flex items-center justify-center border-2 border-white shadow-sm">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold text-brand">
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <span className="absolute -bottom-1 px-2 py-0.5 rounded-full bg-brand text-white text-[10px] font-mono font-bold shadow">
              {summary.overallProgress}%
            </span>
          </div>

          <div className="pt-1">
            <div className="text-sm font-bold text-content-primary">
              Xin chào, {user.fullName}
            </div>
            <div className="text-[11px] text-content-muted mt-0.5">
              {user.department || "Học viện CNBCVT (PTIT)"}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 w-full pt-1">
            <div className="p-2 rounded-xl bg-slate-50 border border-line-subtle">
              <div className="text-sm font-bold font-mono text-content-primary">
                {summary.enrolledCoursesCount}
              </div>
              <div className="text-[10px] text-content-muted">Khóa học</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-line-subtle">
              <div className="text-sm font-bold font-mono text-emerald-600">
                {summary.completedLessons}
              </div>
              <div className="text-[10px] text-content-muted">Bài xong</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-line-subtle">
              <div className="text-sm font-bold font-mono text-brand">
                {formatDuration(summary.totalWatchedSec)}
              </div>
              <div className="text-[10px] text-content-muted">Đã xem</div>
            </div>
          </div>
        </div>

        {/* Real Progress Bar Chart across Enrolled Courses */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-content-primary">
            <span>Biểu đồ Tiến độ Học phần</span>
            <span className="text-[11px] font-mono text-content-muted">%</span>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-line-subtle h-36 flex items-end justify-around gap-3">
            {(enrolledCourses.length > 0 ? enrolledCourses.slice(0, 5) : []).map((c, idx) => {
              const barH = Math.max(12, c.progressPercent);
              return (
                <div
                  key={c.id}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                >
                  <span className="text-[10px] font-mono font-semibold text-brand">
                    {c.progressPercent}%
                  </span>
                  <div className="w-full max-w-[30px] flex-1 bg-indigo-100/80 rounded-t-lg flex items-end overflow-hidden">
                    <AnimatedChartBar
                      heightPercent={barH}
                      barClassName="bg-gradient-to-t from-[#5B46F6] to-[#9B8AFB]"
                      delayMs={idx * 45}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-content-muted truncate max-w-full">
                    {c.code}
                  </span>
                </div>
              );
            })}
            {enrolledCourses.length === 0 && (
              <div className="text-xs text-content-muted text-center my-auto">
                Ghi danh học phần để bắt đầu ghi nhận biểu đồ tiến độ.
              </div>
            )}
          </div>
        </div>

        {/* Recommended / Unenrolled Courses */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-content-primary">Học phần đề xuất</h3>
            <button
              type="button"
              onClick={() => setView("CATALOG")}
              className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
            >
              Xem thêm
            </button>
          </div>

          {unenrolledCourses.length === 0 ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              Bạn đã ghi danh toàn bộ học phần đang mở trên hệ thống!
            </div>
          ) : (
            <div className="space-y-2.5">
              {unenrolledCourses.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-line-subtle hover:border-brand/30 transition-colors duration-micro flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-content-primary truncate">
                      {c.title}
                    </div>
                    <div className="text-[10px] font-mono text-content-muted">
                      {c.code} • {c.lesson_count} bài giảng
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnrollCourse(c.id)}
                    className="px-2.5 py-1 rounded-full bg-brand hover:bg-brand-hover active:scale-95 text-white text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 transition-[background-color,transform,box-shadow] duration-micro ease-out-quart cursor-pointer"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    Đăng ký
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
