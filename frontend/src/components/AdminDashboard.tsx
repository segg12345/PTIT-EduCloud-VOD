import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Server,
  FileSpreadsheet,
  Film,
  BarChart3,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  BookOpen,
  Video,
  GraduationCap,
  Search,
  Database,
} from "lucide-react";
import { AuthUser, apiFetch } from "../api/client";
import { AdminAnalyticsPayload, CourseSummary } from "../types/models";
import { KpiDonutRing, InstructorTrackingView } from "./InstructorTrackingView";
import { CloudOpsPanel } from "./CloudOpsPanel";
import { InstructorStudio } from "./InstructorStudio";
import { CsvUserImportPanel } from "./CsvUserImportPanel";
import { Badge } from "./ui/Primitives";
import {
  AnimatedChartBar,
  MobileDrawer,
  ProgressBar,
  RevealSection,
  TabPanelTransition,
} from "./ui/Motion";

interface AdminDashboardProps {
  user: AuthUser;
  courses: CourseSummary[];
  upstreamNode: string;
  onRefreshCourses: () => void;
  onOpenWatchRoom: (courseId: string) => void;
  onLogout: () => void;
}

type AdminSection =
  | "OVERVIEW"
  | "CLOUD_OPS"
  | "TRACKING"
  | "STUDIO"
  | "IMPORT";

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  courses,
  upstreamNode,
  onRefreshCourses,
  onOpenWatchRoom,
  onLogout,
}) => {
  const [section, setSection] = useState<AdminSection>("OVERVIEW");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [searchText, setSearchText] = useState("");

  const loadAnalytics = async () => {
    try {
      const { data } = await apiFetch<AdminAnalyticsPayload>("/api/admin/analytics");
      setAnalytics(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [courses, section]);

  const kpi = analytics?.kpi || {
    totalCourses: courses.length,
    totalStudents: 0,
    totalInstructors: 0,
    totalAdmins: 1,
    totalEnrollments: 0,
    completedEnrollments: 0,
    completionRatePercent: 0,
    readyVideos: 0,
    totalVideos: 0,
    mirroredVideos: 0,
    totalWatchedMinutes: 0,
  };

  const mirroredPct =
    kpi.readyVideos > 0 ? Math.round((kpi.mirroredVideos / kpi.readyVideos) * 100) : 0;
  const studentPct =
    kpi.totalStudents > 0
      ? Math.min(100, Math.round((kpi.totalEnrollments / Math.max(1, kpi.totalStudents)) * 100))
      : 0;

  const breakdown = analytics?.courseBreakdown || [];
  const maxEnrolled = Math.max(5, ...breakdown.map((c) => c.enrolledCount));

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-14 flex items-center gap-2.5 border-b border-line-subtle shrink-0">
        <div className="w-8 h-8 rounded-xl bg-brand text-white flex items-center justify-center shadow-sm">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <div className="text-sm font-extrabold text-brand tracking-tight">PTIT EDUCLOUD</div>
          <div className="text-[10px] font-medium text-content-muted">Admin Cloud Console</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-brand">
            Bảng điều khiển
          </div>
          <nav className="space-y-1" aria-label="Điều hướng quản trị">
            {(
              [
                { id: "OVERVIEW", label: "Admin Dashboard", icon: LayoutDashboard },
                { id: "TRACKING", label: "Tracking Tiến độ SV", icon: BarChart3 },
                { id: "CLOUD_OPS", label: "Cụm MinIO, DR & RBAC", icon: Server },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={active}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setSection(item.id);
                    setMobileOpen(false);
                  }}
                  className={`sidebar-nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-gradient-to-r from-[#5B46F6] to-[#7D66FA] text-white shadow-sm"
                      : "text-content-secondary hover:bg-slate-100 hover:text-content-primary"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-brand">
            Quản trị Học liệu & User
          </div>
          <nav className="space-y-1" aria-label="Quản trị học liệu và người dùng">
            {(
              [
                { id: "STUDIO", label: "Instructor Studio (Upload)", icon: Film },
                { id: "IMPORT", label: "Import CSV Người dùng", icon: FileSpreadsheet },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={active}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setSection(item.id);
                    setMobileOpen(false);
                  }}
                  className={`sidebar-nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-gradient-to-r from-[#5B46F6] to-[#7D66FA] text-white shadow-sm"
                      : "text-content-secondary hover:bg-slate-100 hover:text-content-primary"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-4 border-t border-line-subtle space-y-2">
        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-line-subtle text-[10px] font-mono text-content-muted flex items-center gap-1.5">
          <Database className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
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
      {/* Left Sidebar matching Reference Image 4 */}
      <aside className="hidden lg:block w-64 bg-white border-r border-line-subtle shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      <MobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ariaLabel="Menu điều hướng quản trị"
      >
        {SidebarContent}
      </MobileDrawer>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Violet Navigation Bar matching Reference Image 4 */}
        <header className="sticky top-0 z-30 h-14 bg-[#5B46F6] text-white px-4 sm:px-6 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label="Mở menu quản trị"
              className="lg:hidden p-1.5 rounded-lg bg-white/15 hover:bg-white/25 active:scale-95 transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <span className="text-sm font-bold hidden sm:inline">
              PTIT EduCloud — Admin Management Console
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden md:block w-64">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm nhanh học phần..."
                className="w-full h-8 pl-8 pr-3 rounded-full bg-white text-slate-800 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/45 transition-shadow duration-micro ease-out-quart"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right leading-tight">
                <div className="text-xs font-semibold">{user.fullName}</div>
                <div className="text-[10px] text-indigo-100 font-mono">ADMIN</div>
              </div>
              <div className="w-8 h-8 rounded-full bg-white text-brand font-bold text-xs flex items-center justify-center shadow">
                {user.fullName.charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">
          <TabPanelTransition panelKey={section} className="space-y-6">
            {/* OVERVIEW VIEW matching Reference Image 4 */}
            {section === "OVERVIEW" && (
              <>
                {/* Breadcrumb + Dark Ticker Status Bar matching Reference Image 4 */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h1 className="text-lg font-bold text-content-primary">Admin Dashboard</h1>
                      <p className="text-xs text-content-muted">
                        Trang chủ &gt; Quản trị hệ thống PTIT EduCloud VOD
                      </p>
                    </div>
                    <Badge variant="success" className="font-mono">
                      LB Active: {upstreamNode}
                    </Badge>
                  </div>

                  <div className="px-4 py-2.5 rounded-xl bg-slate-900 text-slate-100 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Hệ thống lưu trữ phân tán MinIO 4-Drive Erasure Coding & Nginx Edge Cache đang vận hành ổn định.
                    </span>
                    <span className="font-mono text-emerald-400 text-[11px]">
                      HLS AES-128 • DR Ready ({kpi.mirroredVideos}/{kpi.readyVideos})
                    </span>
                  </div>
                </div>

                {/* Violet Welcome Banner Card matching Reference Image 4 */}
                <div className="rounded-2xl bg-gradient-to-r from-[#5B46F6] via-[#664CF8] to-[#745BF9] p-6 text-white shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/50 flex items-center justify-center text-xl font-extrabold shrink-0">
                      {user.fullName.charAt(0).toUpperCase()}
                    </div>
                    <div className="space-y-2">
                      <div>
                        <h2 className="text-lg sm:text-xl font-bold">
                          Chào mừng trở lại, {user.fullName}
                        </h2>
                        <p className="text-xs text-indigo-100 mt-0.5">
                          Tổng quan tỷ lệ ghi danh, phân phối luồng video HLS và tiến độ sinh viên theo thời gian thực.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {breakdown.slice(0, 3).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onOpenWatchRoom(c.id)}
                            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 active:scale-[0.975] text-left transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
                          >
                            <div className="text-[10px] font-mono text-indigo-100">{c.code}</div>
                            <div className="text-xs font-bold">
                              {c.enrolledCount} SV • {c.completionRate}% xong
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Mini Stat Badges matching Reference Image 4 */}
                  <div className="flex flex-wrap items-center gap-5 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-white text-amber-500 flex items-center justify-center shadow-sm">
                        <Video className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-[11px] text-indigo-100">Video HLS</div>
                        <div className="text-base font-extrabold font-mono">{kpi.readyVideos}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-white text-sky-600 flex items-center justify-center shadow-sm">
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-[11px] text-indigo-100">Học phần</div>
                        <div className="text-base font-extrabold font-mono">{kpi.totalCourses}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-sm">
                        <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-[11px] text-indigo-100">Sinh viên</div>
                        <div className="text-base font-extrabold font-mono">
                          {kpi.totalStudents}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4 Vivid KPI Donut Cards matching Reference Image 4 */}
                <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div
                    style={{ "--stagger-index": 0 } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#C84FA5] to-[#AE3D93] text-white shadow-sm flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-3xl font-extrabold font-mono">
                        {kpi.totalEnrollments}
                      </div>
                      <div className="text-xs font-medium text-white/90 mt-1">Lượt Ghi danh</div>
                      <ProgressBar
                        value={studentPct}
                        trackClassName="w-24 h-1 rounded-full bg-white/30 mt-3"
                        barClassName="bg-white"
                      />
                    </div>
                    <KpiDonutRing percent={studentPct} />
                  </div>

                  <div
                    style={{ "--stagger-index": 1 } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#7B4CE2] to-[#5B46F6] text-white shadow-sm flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-3xl font-extrabold font-mono">
                        {kpi.completedEnrollments}
                      </div>
                      <div className="text-xs font-medium text-white/90 mt-1">
                        Hoàn thành Khóa học
                      </div>
                      <ProgressBar
                        value={kpi.completionRatePercent}
                        trackClassName="w-24 h-1 rounded-full bg-white/30 mt-3"
                        barClassName="bg-white"
                      />
                    </div>
                    <KpiDonutRing percent={kpi.completionRatePercent} />
                  </div>

                  <div
                    style={{ "--stagger-index": 2 } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#4F8CF6] to-[#3B73DF] text-white shadow-sm flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-3xl font-extrabold font-mono">{kpi.readyVideos}</div>
                      <div className="text-xs font-medium text-white/90 mt-1">Video DR Synced</div>
                      <ProgressBar
                        value={mirroredPct}
                        trackClassName="w-24 h-1 rounded-full bg-white/30 mt-3"
                        barClassName="bg-white"
                      />
                    </div>
                    <KpiDonutRing percent={mirroredPct} />
                  </div>

                  <div
                    style={{ "--stagger-index": 3 } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-gradient-to-br from-[#12A5B6] to-[#0D8A99] text-white shadow-sm flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-3xl font-extrabold font-mono">
                        {kpi.totalStudents}
                      </div>
                      <div className="text-xs font-medium text-white/90 mt-1">
                        Tài khoản Sinh viên
                      </div>
                      <div className="text-[11px] text-white/80 mt-2 font-mono">
                        {kpi.totalInstructors} GV • {kpi.totalAdmins} Admin
                      </div>
                    </div>
                    <KpiDonutRing percent={kpi.totalStudents > 0 ? 100 : 0} />
                  </div>
                </div>

                {/* Course Enrollment & Completion Chart Card matching Reference Image 4 */}
                <RevealSection>
                  <div className="p-6 rounded-2xl bg-white border border-line-subtle shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-content-primary">
                          Biểu đồ Ghi danh & Hoàn thành theo Học phần (Course Enrollment)
                        </h2>
                        <p className="text-xs text-content-muted">
                          So sánh số lượng sinh viên đã ghi danh và số sinh viên hoàn thành 100% bài giảng.
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-content-secondary">
                          <span className="w-3 h-3 rounded bg-[#7B4CE2]" />
                          Đã ghi danh
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-content-secondary">
                          <span className="w-3 h-3 rounded bg-[#22C55E]" />
                          Hoàn thành 100%
                        </span>
                      </div>
                    </div>

                    <div className="h-60 pt-4 px-2 flex items-end justify-around gap-6 border-b border-line-subtle bg-gradient-to-t from-indigo-50/40 to-transparent rounded-xl">
                      {breakdown
                        .filter(
                          (c) =>
                            !searchText.trim() ||
                            c.code.toLowerCase().includes(searchText.toLowerCase()) ||
                            c.title.toLowerCase().includes(searchText.toLowerCase())
                        )
                        .map((c, idx) => {
                          const enrH = Math.max(
                            10,
                            Math.round((c.enrolledCount / maxEnrolled) * 100)
                          );
                          const compH = Math.max(
                            c.completedStudents > 0 ? 10 : 3,
                            Math.round((c.completedStudents / maxEnrolled) * 100)
                          );
                          return (
                            <div
                              key={c.id}
                              className="flex-1 max-w-[160px] h-full flex flex-col items-center justify-end gap-2"
                            >
                              <div className="w-full flex-1 flex items-end justify-center gap-2.5 pb-1">
                                <div className="flex flex-col items-center justify-end h-full w-8">
                                  <span className="text-[11px] font-mono font-bold text-[#7B4CE2] mb-1">
                                    {c.enrolledCount}
                                  </span>
                                  <AnimatedChartBar
                                    heightPercent={enrH}
                                    barClassName="bg-[#7B4CE2]"
                                    delayMs={idx * 55}
                                  />
                                </div>
                                <div className="flex flex-col items-center justify-end h-full w-8">
                                  <span className="text-[11px] font-mono font-bold text-emerald-600 mb-1">
                                    {c.completedStudents}
                                  </span>
                                  <AnimatedChartBar
                                    heightPercent={compH}
                                    barClassName="bg-[#22C55E]"
                                    delayMs={idx * 55 + 40}
                                  />
                                </div>
                              </div>
                              <div className="text-center pb-2">
                                <div className="text-xs font-mono font-bold text-content-primary">
                                  {c.code}
                                </div>
                                <div className="text-[10px] text-content-muted truncate max-w-[130px]">
                                  {c.title}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </RevealSection>

                {/* Quick Embedded Student Tracking Overview */}
                <InstructorTrackingView showKpiBanner={false} />
              </>
            )}

            {section === "TRACKING" && <InstructorTrackingView showKpiBanner={true} />}

            {section === "CLOUD_OPS" && (
              <CloudOpsPanel courses={courses} onRefreshCourses={onRefreshCourses} />
            )}

            {section === "STUDIO" && (
              <InstructorStudio
                courses={courses}
                onRefreshCourses={onRefreshCourses}
                onOpenWatchRoom={onOpenWatchRoom}
              />
            )}

            {section === "IMPORT" && (
              <CsvUserImportPanel
                endpoint="/api/admin/users/import-csv"
                allowRoleColumn={true}
                courses={courses}
                onImportComplete={() => {
                  void loadAnalytics();
                  onRefreshCourses();
                }}
              />
            )}
          </TabPanelTransition>
        </main>
      </div>
    </div>
  );
};
