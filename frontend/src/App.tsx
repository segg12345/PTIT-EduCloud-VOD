import React, { useCallback, useEffect, useState } from "react";
import {
  AuthUser,
  apiFetch,
  clearAuthSession,
  getSavedUser,
  onUpstreamChange,
  saveAuthSession,
} from "./api/client";
import { CourseSummary, LessonItem, OAuthStatusInfo } from "./types/models";
import { LoginLandingPage } from "./components/LoginLandingPage";
import { StudentDashboard } from "./components/StudentDashboard";
import { InstructorDashboard } from "./components/InstructorDashboard";
import { AdminDashboard } from "./components/AdminDashboard";
import { CourseLearningRoom } from "./components/CourseLearningRoom";
import { PageTransition } from "./components/ui/Motion";

export const App: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(() => getSavedUser());
  const [upstreamNode, setUpstreamNode] = useState<string>("gateway");
  const [courses, setCourses] = useState<CourseSummary[]>([]);

  // Active Watch Room state (shared across Student / Instructor / Admin)
  const [watchingCourse, setWatchingCourse] = useState<CourseSummary | null>(null);
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);

  const [oauthError, setOauthError] = useState<string | null>(null);
  const [oauthInfo, setOauthInfo] = useState<OAuthStatusInfo>({
    googleConfigured: false,
    redirectUri: "http://localhost:8080/api/auth/google/callback",
  });

  useEffect(() => {
    return onUpstreamChange((node) => setUpstreamNode(node));
  }, []);

  // Handle Google OAuth 2.0 callback
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthToken = params.get("oauth_token");
    const oauthErr = params.get("oauth_error");

    if (oauthToken || oauthErr) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    if (oauthErr) {
      setOauthError(oauthErr);
    } else if (oauthToken) {
      fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${oauthToken}` },
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("Không thể xác thực phiên Google OAuth.");
          return res.json() as Promise<{ user: AuthUser }>;
        })
        .then((body) => {
          saveAuthSession(oauthToken, body.user);
          setUser(body.user);
        })
        .catch((err: unknown) => {
          setOauthError(err instanceof Error ? err.message : "Lỗi đăng nhập Google");
        });
    }

    fetch("/api/auth/oauth-status")
      .then((r) => r.json())
      .then((info: OAuthStatusInfo) => setOauthInfo(info))
      .catch(() => {});
  }, []);

  const loadCourses = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await apiFetch<{ courses: CourseSummary[] }>("/api/courses");
      setCourses(data.courses);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    void loadCourses();
  }, [user, loadCourses]);

  const openCourseRoom = useCallback(async (courseId: string) => {
    try {
      const { data } = await apiFetch<{
        course: CourseSummary;
        lessons: LessonItem[];
      }>(`/api/courses/${courseId}`);
      setWatchingCourse(data.course);
      setLessons(data.lessons);
      const firstPlayable =
        data.lessons.find((l) => l.videoStatus === "READY" && !l.completed) ||
        data.lessons.find((l) => l.videoStatus === "READY") ||
        data.lessons[0] ||
        null;
      setActiveLesson(firstPlayable);
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Không thể tải nội dung học phần");
    }
  }, []);

  const handleEnroll = async (courseId: string) => {
    if (!user) return;
    try {
      await apiFetch(`/api/courses/${courseId}/enroll`, { method: "POST" });
      await loadCourses();
      await openCourseRoom(courseId);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Lỗi ghi danh học phần");
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setWatchingCourse(null);
    setLessons([]);
    setActiveLesson(null);
    setCourses([]);
  };

  const handleSaveWatchProgress = async (
    lesson: LessonItem,
    watchedSec: number,
    completed: boolean
  ) => {
    if (!user || !lesson.videoId) return;
    try {
      await apiFetch(`/api/videos/${lesson.videoId}/progress`, {
        method: "POST",
        body: JSON.stringify({
          lessonId: lesson.id,
          watchedSeconds: watchedSec,
          completed,
        }),
      });
      setLessons((prev) =>
        prev.map((item) =>
          item.id === lesson.id
            ? {
                ...item,
                watchedSeconds: watchedSec,
                completed: item.completed || completed,
              }
            : item
        )
      );
      if (activeLesson?.id === lesson.id && completed && !activeLesson.completed) {
        setActiveLesson((prev) => (prev ? { ...prev, completed: true } : prev));
      }
    } catch {
      // ignore
    }
  };

  // 1. CHUA DANG NHAP -> CHI HIEN DUY NHAT TRANG DANG NHAP SPLIT-SCREEN
  if (!user) {
    return (
      <PageTransition transitionKey="auth-landing">
        <LoginLandingPage
          initialError={oauthError}
          oauthInfo={oauthInfo}
          onAuthSuccess={(loggedInUser) => {
            setOauthError(null);
            setUser(loggedInUser);
          }}
        />
      </PageTransition>
    );
  }

  // 2. DANG MO PHONG HOC VIDEO HLS AES-128
  if (watchingCourse) {
    return (
      <PageTransition transitionKey={`watch-room-${watchingCourse.id}`}>
        <CourseLearningRoom
          course={watchingCourse}
          lessons={lessons}
          activeLesson={activeLesson}
          user={user}
          onSelectLesson={setActiveLesson}
          onBack={() => {
            setWatchingCourse(null);
            void loadCourses();
          }}
          onEnroll={handleEnroll}
          onSaveProgress={handleSaveWatchProgress}
        />
      </PageTransition>
    );
  }

  // 3. GIAO DIEN THEO VAI TRO (ADMIN / INSTRUCTOR / STUDENT)
  if (user.role === "ADMIN") {
    return (
      <PageTransition transitionKey={`portal-admin-${user.id}`}>
        <AdminDashboard
          user={user}
          courses={courses}
          upstreamNode={upstreamNode}
          onRefreshCourses={loadCourses}
          onOpenWatchRoom={openCourseRoom}
          onLogout={handleLogout}
        />
      </PageTransition>
    );
  }

  if (user.role === "INSTRUCTOR") {
    return (
      <PageTransition transitionKey={`portal-instructor-${user.id}`}>
        <InstructorDashboard
          user={user}
          courses={courses}
          upstreamNode={upstreamNode}
          onRefreshCourses={loadCourses}
          onOpenWatchRoom={openCourseRoom}
          onLogout={handleLogout}
        />
      </PageTransition>
    );
  }

  return (
    <PageTransition transitionKey={`portal-student-${user.id}`}>
      <StudentDashboard
        user={user}
        allCourses={courses}
        upstreamNode={upstreamNode}
        onOpenCourse={openCourseRoom}
        onEnrollCourse={handleEnroll}
        onLogout={handleLogout}
      />
    </PageTransition>
  );
};

export default App;
