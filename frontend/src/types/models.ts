export interface CourseSummary {
  id: string;
  title: string;
  code: string;
  description: string;
  category: string;
  level: string;
  thumbnail_gradient: string;
  instructor_name: string;
  instructor_department: string;
  lesson_count: number;
  student_count: number;
  total_duration_sec: number;
  is_enrolled: boolean;
  created_at?: string;
}

export interface LessonItem {
  id: string;
  courseId: string;
  title: string;
  description: string;
  sortOrder: number;
  videoId: string | null;
  isFreePreview: boolean;
  videoStatus: string | null;
  videoProgress: number;
  durationSec: number;
  resolutions: string[];
  mirroredToBackup: boolean;
  hlsUrl: string | null;
  thumbnailUrl: string | null;
  watchedSeconds: number;
  completed: boolean;
}

export interface OAuthStatusInfo {
  googleConfigured: boolean;
  redirectUri: string;
}

export interface StudentDashboardCourse {
  id: string;
  code: string;
  title: string;
  category: string;
  level: string;
  description: string;
  instructorName: string;
  instructorDepartment: string;
  enrolledAt: string;
  totalLessons: number;
  completedLessons: number;
  totalDurationSec: number;
  totalWatchedSec: number;
  progressPercent: number;
  lastActivityAt: string;
  status: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED";
}

export interface StudentDashboardPayload {
  summary: {
    enrolledCoursesCount: number;
    completedCoursesCount: number;
    totalLessons: number;
    completedLessons: number;
    overallProgress: number;
    totalWatchedSec: number;
  };
  enrolledCourses: StudentDashboardCourse[];
  instructors: Array<{
    id: string;
    full_name: string;
    email: string;
    department: string;
    avatar_url: string | null;
  }>;
}

export interface InstructorStudentRecord {
  enrollmentId: string;
  enrolledAt: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentDepartment: string;
  studentAvatar: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  totalLessons: number;
  completedLessons: number;
  watchedSeconds: number;
  courseDurationSec: number;
  progressPercent: number;
  lastActivityAt: string | null;
  status: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED";
}

export interface InstructorTrackingPayload {
  summary: {
    totalCourses: number;
    totalEnrollments: number;
    uniqueStudents: number;
    completedEnrollments: number;
    inProgressEnrollments: number;
    avgCompletionPercent: number;
  };
  courseStats: Array<{
    id: string;
    code: string;
    title: string;
    category: string;
    totalLessons: number;
    enrolledCount: number;
    completedCount: number;
    inProgressCount: number;
    avgProgress: number;
  }>;
  studentRecords: InstructorStudentRecord[];
}

export interface AdminAnalyticsPayload {
  kpi: {
    totalCourses: number;
    totalStudents: number;
    totalInstructors: number;
    totalAdmins: number;
    totalEnrollments: number;
    completedEnrollments: number;
    completionRatePercent: number;
    readyVideos: number;
    totalVideos: number;
    mirroredVideos: number;
    totalWatchedMinutes: number;
  };
  courseBreakdown: Array<{
    id: string;
    code: string;
    title: string;
    category: string;
    enrolledCount: number;
    totalLessons: number;
    completedStudents: number;
    completionRate: number;
  }>;
}
