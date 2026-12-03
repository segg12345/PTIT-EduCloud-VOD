import React, { useState } from "react";
import {
  BarChart3,
  Film,
  FileSpreadsheet,
  BookOpen,
  LogOut,
  Menu,
  X,
  GraduationCap,
  PlayCircle,
  Database,
} from "lucide-react";
import { AuthUser, formatDuration } from "../api/client";
import { CourseSummary } from "../types/models";
import { InstructorTrackingView } from "./InstructorTrackingView";
import { InstructorStudio } from "./InstructorStudio";
import { CsvUserImportPanel } from "./CsvUserImportPanel";
import { Badge, Button } from "./ui/Primitives";
import {
  MagneticWrap,
  MobileDrawer,
  TabPanelTransition,
} from "./ui/Motion";

interface InstructorDashboardProps {
  user: AuthUser;
  courses: CourseSummary[];
  upstreamNode: string;
  onRefreshCourses: () => void;
  onOpenWatchRoom: (courseId: string) => void;
  onLogout: () => void;
}

type InstructorSection = "TRACKING" | "STUDIO" | "IMPORT" | "COURSES";

export const InstructorDashboard: React.FC<InstructorDashboardProps> = ({
  user,
  courses,
  upstreamNode,
  onRefreshCourses,
  onOpenWatchRoom,
  onLogout,
}) => {
  const [section, setSection] = useState<InstructorSection>("TRACKING");
  const [mobileOpen, setMobileOpen] = useState(false);

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center gap-2.5 border-b border-line-subtle shrink-0">
        <div className="w-8 h-8 rounded-xl bg-brand text-white flex items-center justify-center shadow-sm">
          <GraduationCap className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <div className="text-sm font-extrabold text-brand tracking-tight">PTIT EDUCLOUD</div>
          <div className="text-[10px] font-medium text-content-muted">Instructor Portal</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-5">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-content-muted">
            Giảng dạy & Theo dõi
          </div>
          <nav className="space-y-1" aria-label="Điều hướng giảng viên">
            {(
              [
                { id: "TRACKING", label: "Tracking Tiến độ SV", icon: BarChart3 },
                { id: "STUDIO", label: "Upload & Studio Video", icon: Film },
                { id: "IMPORT", label: "Import CSV Lớp học", icon: FileSpreadsheet },
                { id: "COURSES", label: "Học phần & Xem thử", icon: BookOpen },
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
                      ? "bg-brand text-white shadow-sm"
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
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-line-subtle shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      <MobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ariaLabel="Menu điều hướng giảng viên"
      >
        {SidebarContent}
      </MobileDrawer>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Violet Bar matching LMS Admin/Instructor Reference Image 4 */}
        <header className="sticky top-0 z-30 h-14 bg-brand text-white px-4 sm:px-6 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label="Mở menu giảng viên"
              className="lg:hidden p-1.5 rounded-lg bg-white/15 hover:bg-white/25 active:scale-95 transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div key={section} className="motion-text-swap text-sm font-bold truncate">
              {section === "TRACKING"
                ? "Instructor Dashboard — Tracking Tiến độ Sinh viên"
                : section === "STUDIO"
                ? "Instructor Studio — Quản lý Học phần & Upload MinIO"
                : section === "IMPORT"
                ? "Import Danh sách Sinh viên Lớp học phần (CSV)"
                : "Danh mục Học phần & Kiểm duyệt Video"}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block text-right leading-tight">
              <div className="text-xs font-semibold">{user.fullName}</div>
              <div className="text-[10px] text-indigo-100 font-mono">INSTRUCTOR</div>
            </div>
            <div className="w-8 h-8 rounded-full bg-white/20 border border-white/40 flex items-center justify-center text-xs font-bold">
              {user.fullName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">
          <TabPanelTransition panelKey={section} className="space-y-6">
            {section === "TRACKING" && (
              <>
                {/* Welcome Banner */}
                <div className="rounded-2xl bg-gradient-to-r from-[#5B46F6] to-[#745BF9] p-6 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-indigo-100">
                      Bảng điều khiển Giảng viên • {user.department || "PTIT"}
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold">
                      Chào mừng trở lại, {user.fullName}
                    </h1>
                    <p className="text-xs text-indigo-100 max-w-xl">
                      Theo dõi tỷ lệ hoàn thành bài giảng HLS AES-128 của toàn bộ sinh viên đã ghi danh vào các học phần bạn phụ trách.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <MagneticWrap>
                      <button
                        type="button"
                        onClick={() => setSection("STUDIO")}
                        className="px-4 py-2 rounded-xl bg-white text-brand hover:bg-indigo-50 hover:shadow-md active:scale-[0.975] text-xs font-bold transition-[background-color,transform,box-shadow] duration-micro ease-out-quart cursor-pointer"
                      >
                        + Upload bài giảng mới
                      </button>
                    </MagneticWrap>
                    <button
                      type="button"
                      onClick={() => setSection("IMPORT")}
                      className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 active:scale-[0.975] text-white text-xs font-semibold transition-[background-color,transform] duration-micro ease-out-quart cursor-pointer"
                    >
                      Import CSV Sinh viên
                    </button>
                  </div>
                </div>

                <InstructorTrackingView showKpiBanner={true} />
              </>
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
                endpoint="/api/courses/import-students"
                allowRoleColumn={false}
                courses={courses}
                onImportComplete={onRefreshCourses}
              />
            )}

            {section === "COURSES" && (
              <div className="grid md:grid-cols-2 gap-5">
                {courses.map((c, idx) => (
                  <div
                    key={c.id}
                    style={{ "--stagger-index": idx } as React.CSSProperties}
                    className="motion-stagger-item surface-card-interactive p-5 rounded-2xl bg-white border border-line-subtle hover:border-brand/40 shadow-sm flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="brand" className="font-mono">
                          {c.code}
                        </Badge>
                        <span className="text-xs text-content-muted font-mono">
                          {c.student_count} SV • {c.lesson_count} bài (
                          {formatDuration(c.total_duration_sec)})
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-content-primary">{c.title}</h3>
                      <p className="text-xs text-content-secondary line-clamp-2">{c.description}</p>
                    </div>
                    <div className="pt-3 border-t border-line-subtle flex justify-end">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onOpenWatchRoom(c.id)}
                        leftIcon={<PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />}
                      >
                        Kiểm duyệt phòng học
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabPanelTransition>
        </main>
      </div>
    </div>
  );
};
