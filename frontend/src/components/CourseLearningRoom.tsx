import React, { useMemo } from "react";
import {
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  Lock,
  PlayCircle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  User,
  Building2,
  Loader2,
} from "lucide-react";
import { AuthUser, formatDuration } from "../api/client";
import { CourseSummary, LessonItem } from "../types/models";
import { HlsEncryptedPlayer } from "./HlsEncryptedPlayer";
import { Badge, Button } from "./ui/Primitives";
import { ProgressBar } from "./ui/Motion";

interface CourseLearningRoomProps {
  course: CourseSummary;
  lessons: LessonItem[];
  activeLesson: LessonItem | null;
  user: AuthUser;
  onSelectLesson: (lesson: LessonItem) => void;
  onBack: () => void;
  onEnroll: (courseId: string) => void;
  onSaveProgress: (lesson: LessonItem, watchedSec: number, completed: boolean) => void;
}

export const CourseLearningRoom: React.FC<CourseLearningRoomProps> = ({
  course,
  lessons,
  activeLesson,
  user,
  onSelectLesson,
  onBack,
  onEnroll,
  onSaveProgress,
}) => {
  const { completedCount, progressPct, activeIndex, totalDurationSec } = useMemo(() => {
    const done = lessons.filter((l) => l.completed).length;
    const pct = lessons.length > 0 ? Math.round((done / lessons.length) * 100) : 0;
    const idx = activeLesson ? lessons.findIndex((l) => l.id === activeLesson.id) : -1;
    const totalSec = lessons.reduce((sum, l) => sum + Number(l.durationSec || 0), 0);
    return {
      completedCount: done,
      progressPct: pct,
      activeIndex: idx,
      totalDurationSec: totalSec || course.total_duration_sec || 0,
    };
  }, [lessons, activeLesson, course.total_duration_sec]);

  const prevLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < lessons.length - 1 ? lessons[activeIndex + 1] : null;

  return (
    <div className="min-h-screen bg-canvas">
      {/* Top Learning Room Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-line-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="outline"
              size="sm"
              onClick={onBack}
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Quay lại Dashboard
            </Button>
            <div className="h-4 w-px bg-line hidden sm:block" />
            <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 font-mono text-xs font-bold text-brand shrink-0">
              {course.code}
            </span>
            <h1 className="text-sm font-bold text-content-primary truncate hidden sm:block">
              {course.title}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {course.is_enrolled && lessons.length > 0 && (
              <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-line-subtle">
                <span className="text-xs text-content-secondary">Tiến độ:</span>
                <ProgressBar
                  value={progressPct}
                  trackClassName="w-24 h-1.5 rounded-full bg-slate-200"
                  barClassName="bg-emerald-500"
                />
                <span className="text-xs font-mono font-bold text-content-primary">
                  {completedCount}/{lessons.length} ({progressPct}%)
                </span>
              </div>
            )}

            {!course.is_enrolled && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onEnroll(course.id)}
                leftIcon={<ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                Ghi danh học phần
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Player + Navigation + Description */}
          <div className="lg:col-span-8 space-y-4">
            {activeLesson && activeLesson.hlsUrl && activeLesson.videoStatus === "READY" ? (
              <div key={activeLesson.id} className="motion-panel-enter">
                <HlsEncryptedPlayer
                  hlsUrl={activeLesson.hlsUrl}
                  posterUrl={activeLesson.thumbnailUrl}
                  initialTimeSec={activeLesson.watchedSeconds}
                  title={activeLesson.title}
                  onProgress={(sec, done) => onSaveProgress(activeLesson, sec, done)}
                />
              </div>
            ) : (
              <div className="motion-panel-enter aspect-video rounded-2xl bg-white border border-line flex flex-col items-center justify-center p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-brand mb-3">
                  {activeLesson &&
                  activeLesson.videoStatus &&
                  activeLesson.videoStatus !== "READY" ? (
                    <Loader2 className="w-5 h-5 animate-spin text-amber-500" aria-hidden="true" />
                  ) : (
                    <Lock className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>

                {lessons.length === 0 ? (
                  <div className="space-y-1.5 max-w-md">
                    <h2 className="text-base font-bold text-content-primary">
                      Học phần chưa có bài giảng video
                    </h2>
                    <p className="text-xs text-content-secondary">
                      Giảng viên phụ trách chưa tải video bài giảng lên cho môn học này.
                    </p>
                  </div>
                ) : !course.is_enrolled && !activeLesson?.isFreePreview ? (
                  <div className="space-y-2.5 max-w-md">
                    <h2 className="text-base font-bold text-content-primary">
                      Bài giảng bảo vệ bằng mã hóa HLS AES-128
                    </h2>
                    <p className="text-xs text-content-secondary">
                      Vui lòng ghi danh vào học phần để máy chủ cấp khóa giải mã 16-byte cho tài khoản {user.email}.
                    </p>
                    <Button variant="primary" size="md" onClick={() => onEnroll(course.id)}>
                      Ghi danh học phần ngay
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-content-primary">
                      Đang xử lý video bài giảng
                    </h2>
                    <p className="text-xs text-content-secondary">
                      Trạng thái FFmpeg Worker: {activeLesson?.videoStatus} ({activeLesson?.videoProgress}%).
                    </p>
                  </div>
                )}
              </div>
            )}

            {activeLesson && (
              <div className="rounded-2xl bg-white border border-line-subtle shadow-sm divide-y divide-line-subtle">
                <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!prevLesson}
                      onClick={() => prevLesson && onSelectLesson(prevLesson)}
                      leftIcon={<ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                    >
                      Bài trước
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!nextLesson}
                      onClick={() => nextLesson && onSelectLesson(nextLesson)}
                    >
                      Bài tiếp theo
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  {course.is_enrolled && activeLesson.videoId && (
                    <Button
                      variant={activeLesson.completed ? "secondary" : "primary"}
                      size="sm"
                      onClick={() =>
                        onSaveProgress(
                          activeLesson,
                          activeLesson.durationSec || activeLesson.watchedSeconds,
                          true
                        )
                      }
                      leftIcon={
                        <CheckCircle2
                          className={`w-3.5 h-3.5 transition-colors duration-micro ${
                            activeLesson.completed ? "text-emerald-600" : ""
                          }`}
                          aria-hidden="true"
                        />
                      }
                    >
                      {activeLesson.completed ? "Đã hoàn thành bài này" : "Đánh dấu hoàn thành"}
                    </Button>
                  )}
                </div>

                <div key={activeLesson.id} className="motion-text-swap p-5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono font-semibold text-brand">
                        BÀI {String(activeIndex + 1).padStart(2, "0")} /{" "}
                        {String(lessons.length).padStart(2, "0")}
                      </div>
                      <h2 className="text-base sm:text-lg font-bold text-content-primary mt-0.5">
                        {activeLesson.title}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeLesson.resolutions.map((r) => (
                        <Badge key={r} variant="mono">
                          {r}
                        </Badge>
                      ))}
                      {activeLesson.mirroredToBackup && <Badge variant="brand">DR Synced</Badge>}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                    {activeLesson.description}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-content-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" aria-hidden="true" />
                      GV: {course.instructor_name}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {course.instructor_department}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Syllabus */}
          <aside className="lg:col-span-4 rounded-2xl bg-white border border-line-subtle shadow-sm overflow-hidden lg:sticky lg:top-20">
            <div className="px-5 py-4 bg-slate-50 border-b border-line-subtle flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-content-primary">Danh sách bài giảng</h2>
                <p className="text-[11px] text-content-muted mt-0.5">
                  {lessons.length} bài học • Tổng {formatDuration(totalDurationSec)}
                </p>
              </div>
              <Badge variant="brand">AES-128</Badge>
            </div>

            <div className="divide-y divide-line-subtle max-h-[540px] overflow-y-auto">
              {lessons.length === 0 ? (
                <div className="p-6 text-xs text-content-muted text-center">
                  Chưa có bài giảng nào.
                </div>
              ) : (
                lessons.map((lesson, idx) => {
                  const isCurrent = activeLesson?.id === lesson.id;
                  const isLocked = !course.is_enrolled && !lesson.isFreePreview;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={() => onSelectLesson(lesson)}
                      className={`w-full text-left px-4 py-3.5 transition-[background-color,border-color,color] duration-micro ease-out-quart flex items-start gap-3 cursor-pointer border-l-[3px] ${
                        isCurrent
                          ? "bg-indigo-50/75 border-l-brand"
                          : "border-l-transparent hover:bg-slate-50 active:bg-slate-100/70"
                      }`}
                    >
                      <div className="mt-0.5 shrink-0 transition-transform duration-micro ease-out-quart">
                        {lesson.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                        ) : isLocked ? (
                          <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                        ) : (
                          <PlayCircle
                            className={`w-4 h-4 transition-colors duration-micro ${
                              isCurrent ? "text-brand" : "text-slate-400"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div
                          className={`text-xs font-semibold leading-snug line-clamp-2 transition-colors duration-micro ${
                            isCurrent ? "text-brand" : "text-content-primary"
                          }`}
                        >
                          <span className="font-mono text-content-muted mr-1">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          {lesson.title}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-content-muted">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            {formatDuration(lesson.durationSec)}
                          </span>
                          {lesson.videoStatus && lesson.videoStatus !== "READY" && (
                            <span className="text-amber-600">
                              {lesson.videoStatus} {lesson.videoProgress}%
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
