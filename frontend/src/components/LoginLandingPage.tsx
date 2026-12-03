import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  Globe,
  Play,
  Layers,
  HardDrive,
} from "lucide-react";
import { AuthUser, apiFetch, saveAuthSession } from "../api/client";
import { OAuthStatusInfo } from "../types/models";
import { Button } from "./ui/Primitives";
import {
  CollapsiblePanel,
  MagneticWrap,
  SlidingPillTabs,
  SmoothImage,
} from "./ui/Motion";

interface LoginLandingPageProps {
  initialError?: string | null;
  oauthInfo: OAuthStatusInfo;
  onAuthSuccess: (user: AuthUser) => void;
}

const NAV_ITEMS = [
  { id: "HOME", label: "Trang chủ" },
  { id: "ABOUT", label: "Giới thiệu" },
  { id: "ARCHITECTURE", label: "Kiến trúc Cloud" },
  { id: "CONTACT", label: "Liên hệ" },
] as const;

const AUTH_MODE_ITEMS = [
  { id: "LOGIN", label: "Đăng nhập" },
  { id: "REGISTER", label: "Đăng ký Sinh viên" },
] as const;

export const LoginLandingPage: React.FC<LoginLandingPageProps> = ({
  initialError,
  oauthInfo,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [navInfo, setNavInfo] = useState<"HOME" | "ABOUT" | "ARCHITECTURE" | "CONTACT">("HOME");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [showOAuthHint, setShowOAuthHint] = useState(false);

  useEffect(() => {
    setError(initialError || null);
  }, [initialError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "REGISTER" && fullName.trim().length < 2) {
      setError("Vui lòng nhập đầy đủ họ và tên (tối thiểu 2 ký tự).");
      return;
    }
    if (password.length < 6) {
      setError("Mật khẩu cần tối thiểu 6 ký tự.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === "LOGIN" ? "/api/auth/login" : "/api/auth/register";
      const { data } = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        }),
      });
      saveAuthSession(data.token, data.user);
      onAuthSuccess(data.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    if (!oauthInfo.googleConfigured) {
      setShowOAuthHint((v) => !v);
      return;
    }
    window.location.href = `/api/auth/google/start?returnOrigin=${encodeURIComponent(
      window.location.origin
    )}`;
  };

  return (
    <div className="min-h-screen bg-[#0277BD] bg-gradient-to-br from-[#0288D1] via-[#0277BD] to-[#01579B] flex items-center justify-center p-3 sm:p-6 lg:p-10">
      {/* Main Split White Frame matching Reference Image 1 */}
      <div className="motion-hero-card w-full max-w-6xl bg-white rounded-[28px] shadow-[0_24px_70px_rgba(1,45,86,0.38)] overflow-hidden relative">
        {/* Decorative Left Outer Arc Accent */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute -left-16 top-1/2 -translate-y-1/2 w-32 h-56 rounded-full border-[18px] border-[#0A4D7A]/90"
        />

        {/* Top Bar inside Landing Card */}
        <header className="px-6 sm:px-10 lg:px-14 pt-6 pb-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100">
          <SlidingPillTabs
            items={NAV_ITEMS}
            value={navInfo}
            onChange={setNavInfo}
            ariaLabel="Điều hướng giới thiệu"
            containerClassName="sm:gap-1.5"
            pillClassName="bg-[#0A4D7A] rounded-full shadow-sm"
            activeTextClassName="text-white"
            inactiveTextClassName="text-slate-600 hover:text-[#0A4D7A] hover:bg-sky-50/70"
            buttonClassName="px-4 py-1.5 rounded-full text-xs font-semibold"
          />

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0A4D7A]/10 text-[#0A4D7A] flex items-center justify-center">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-extrabold tracking-tight text-[#0A4D7A]">
                PTIT EDUCLOUD
              </div>
              <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                VOD E-LEARNING
              </div>
            </div>
          </div>
        </header>

        {/* Main Split Content: Left = E-Learning Intro + Login Form, Right = Portrait Composition */}
        <div className="grid lg:grid-cols-12 items-center">
          {/* Left Column */}
          <div className="lg:col-span-6 px-6 sm:px-10 lg:pl-16 lg:pr-10 py-8 sm:py-10 space-y-6">
            <div
              style={{ "--stagger-index": 1 } as React.CSSProperties}
              className="motion-stagger-item space-y-1.5"
            >
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1CB5E0] leading-tight">
                E-Learning
              </h1>
              <h2 className="text-2xl sm:text-[30px] font-bold text-[#0F172A] tracking-tight leading-snug">
                Online Courses
              </h2>
              <p
                key={navInfo}
                className="motion-text-swap text-xs sm:text-sm text-slate-500 leading-relaxed pt-1 max-w-md min-h-[3.5rem]"
              >
                {navInfo === "ABOUT"
                  ? "Nền tảng học trực tuyến chính thức cho học phần Điện toán Đám mây & Kỹ thuật Dữ liệu, hỗ trợ theo dõi tiến độ học tập theo thời gian thực."
                  : navInfo === "ARCHITECTURE"
                  ? "Vận hành trên cụm lưu trữ phân tán MinIO 4-Drive Erasure Coding, nén thích ứng FFmpeg HLS (360p/720p/1080p), Nginx Edge Cache và mã hóa AES-128."
                  : navInfo === "CONTACT"
                  ? "Học viện Công nghệ Bưu chính Viễn thông (PTIT) — Đăng nhập bằng tài khoản học viện hoặc Google SSO để truy cập bài giảng."
                  : "Hệ thống phát video bài giảng theo yêu cầu trên nền tảng đám mây MinIO S3. Vui lòng đăng nhập để truy cập khóa học và bài giảng mã hóa AES-128."}
              </p>
            </div>

            {/* Embedded Authentication Form Card */}
            <div
              style={{ "--stagger-index": 2 } as React.CSSProperties}
              className="motion-stagger-item bg-slate-50/90 border border-slate-200/90 rounded-2xl p-5 space-y-4 max-w-md"
            >
              <SlidingPillTabs
                items={AUTH_MODE_ITEMS}
                value={mode}
                onChange={(nextMode) => {
                  setMode(nextMode);
                  setError(null);
                }}
                equalCols
                containerClassName="p-1 rounded-xl bg-white border border-slate-200"
                pillClassName="bg-[#0A4D7A] rounded-lg shadow-sm"
                activeTextClassName="text-white"
                inactiveTextClassName="text-slate-600 hover:text-slate-900"
                buttonClassName="py-1.5 rounded-lg text-xs font-semibold text-center"
              />

              {error && (
                <div
                  role="alert"
                  className="motion-alert-enter p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <CollapsiblePanel
                  open={mode === "REGISTER"}
                  innerClassName={mode === "REGISTER" ? "pb-0.5" : ""}
                >
                  <div className="pb-1">
                    <label htmlFor="landing-name" className="label-field">
                      Họ và tên sinh viên
                    </label>
                    <input
                      id="landing-name"
                      type="text"
                      required={mode === "REGISTER"}
                      disabled={mode !== "REGISTER"}
                      tabIndex={mode === "REGISTER" ? 0 : -1}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="input-field"
                    />
                  </div>
                </CollapsiblePanel>

                <div>
                  <label htmlFor="landing-email" className="label-field">
                    Email tài khoản
                  </label>
                  <input
                    id="landing-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sinhvien@ptit.edu.vn"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="landing-pass" className="label-field">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      id="landing-pass"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={mode === "LOGIN" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      className="input-field pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 active:scale-95 transition-[color,background-color,transform] duration-micro ease-out-quart cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <MagneticWrap className="flex-1 flex">
                    <Button
                      type="submit"
                      loading={submitting}
                      className="w-full rounded-full bg-[#0A4D7A] hover:bg-[#083D61] hover:shadow-[0_8px_20px_-6px_rgba(10,77,122,0.5)] text-white h-10 text-xs font-bold tracking-wide uppercase"
                    >
                      {mode === "LOGIN" ? "SIGN IN • ĐĂNG NHẬP" : "TẠO TÀI KHOẢN"}
                    </Button>
                  </MagneticWrap>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="h-10 px-4 rounded-full bg-white hover:bg-slate-100 hover:border-slate-400 border border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-[background-color,border-color,transform,box-shadow] duration-micro ease-out-quart active:scale-[0.975] cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.4z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-3.9 0-5.2-2.5-5.5-3.7l-3.2 2.5c1.6 3 4.8 4.9 8.7 4.9z"
                      />
                      <path
                        fill="#4285F4"
                        d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.3-1.1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 2.8-4 2.8-7.8z"
                      />
                    </svg>
                    Google
                  </button>
                </div>
              </form>

              <CollapsiblePanel open={showOAuthHint && !oauthInfo.googleConfigured} unmountOnExit>
                <div className="motion-alert-enter p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
                  Điền <code>GOOGLE_CLIENT_ID</code> & <code>GOOGLE_CLIENT_SECRET</code> vào{" "}
                  <code>backend/.env</code> (Redirect URI:{" "}
                  <code className="font-mono">{oauthInfo.redirectUri}</code>) để kích hoạt Google SSO.
                </div>
              </CollapsiblePanel>
            </div>

            {/* Footer Metadata matching Reference Image 1 */}
            <div
              style={{ "--stagger-index": 3 } as React.CSSProperties}
              className="motion-stagger-item pt-2 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0A4D7A]" aria-hidden="true" />
                  HLS AES-128 DRM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-[#0A4D7A]" aria-hidden="true" />
                  MinIO S3 Cluster
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#0A4D7A]" aria-hidden="true" />
                  ABR 360p–1080p
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cổng học liệu trực tuyến:</span>
                <strong className="text-[#0A4D7A] font-semibold">EDUCLOUD.PTIT.EDU.VN</strong>
              </div>
            </div>
          </div>

          {/* Right Column: Geometric Blue Ring Composition with Uploaded Portrait */}
          <div className="lg:col-span-6 relative px-6 sm:px-10 py-10 lg:py-12 flex items-center justify-center overflow-hidden bg-gradient-to-b from-white to-sky-50/60 lg:bg-none">
            {/* Decorative Cyan Dot Grid Pattern */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-6 left-8 grid grid-cols-5 gap-3 opacity-60"
            >
              {Array.from({ length: 20 }).map((_, idx) => (
                <span key={idx} className="w-1.5 h-1.5 rounded-full bg-[#29B6F6]" />
              ))}
            </div>

            <div
              style={{ "--stagger-index": 2 } as React.CSSProperties}
              className="motion-stagger-item relative w-full max-w-[400px] aspect-square flex items-center justify-center"
            >
              {/* Large Outer Navy Circle Ring matching Reference Image 1 */}
              <div
                aria-hidden="true"
                className="absolute inset-3 rounded-full border-[26px] sm:border-[32px] border-[#0A4D7A] shadow-inner"
              />

              {/* Circular Portrait Frame featuring User-Provided Image */}
              <SmoothImage
                src="/hero-portrait.jpg"
                alt="Đại diện Cổng học tập trực tuyến PTIT EduCloud VOD"
                wrapperClassName="relative z-10 w-[82%] h-[82%] rounded-full border-[6px] border-white shadow-xl bg-slate-100"
                className="w-full h-full object-cover object-top"
              />

              {/* Floating Sky-Blue Circular Badge matching Reference Image 1 */}
              <div
                style={{ "--stagger-index": 3 } as React.CSSProperties}
                className="motion-stagger-item absolute z-20 -top-1 right-1 sm:right-2 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#29B6F6] text-white shadow-lg flex flex-col items-center justify-center text-center p-3 border-4 border-white transition-transform duration-component ease-out-quart hover:-translate-y-1"
              >
                <span className="text-[11px] font-medium leading-tight opacity-95">
                  Cloud VOD
                </span>
                <span className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight mt-0.5">
                  HLS 1080p
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider mt-0.5 bg-white/20 px-2 py-0.5 rounded-full">
                  AES-128
                </span>
              </div>

              {/* Bottom Floating Live Status Pill */}
              <div
                style={{ "--stagger-index": 4 } as React.CSSProperties}
                className="motion-stagger-item absolute z-20 bottom-3 left-1/2 -translate-x-1/2 bg-white border border-slate-200 shadow-lg rounded-full px-4 py-2 flex items-center gap-2 whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[#0A4D7A] text-white flex items-center justify-center">
                  <Play className="w-3 h-3 fill-current ml-0.5" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-slate-800">
                  PTIT EduCloud Streaming Ready
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
