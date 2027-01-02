"use client";

import { useState, useEffect, Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import InAppBrowserGuard from "@/components/InAppBrowserGuard";
import { formatKstDateLine } from "@/lib/kstDateDisplay";
import { usePwaInstall } from "@/lib/usePwaInstall";
import { ACADEMY_DISPLAY_NAME } from "@/lib/academyBranding";
import { loginErrorFromUnknown, mapSupabaseLoginError } from "@/lib/auth/supabaseAuthErrors";

type FormMode = "student" | "teacher" | "admin";

const AUTH_ME_CACHE_KEY = "youtube_study_auth_me_cache";

interface AuthMeProfile {
  id?: string;
  role?: string;
  full_name?: string | null;
  email?: string | null;
}

const ROLE_META: Record<
  FormMode,
  { label: string; placeholder: string; submit: string; inputType: "text" | "email" }
> = {
  student: {
    label: "이름",
    placeholder: "학원에 등록된 이름",
    submit: "학생으로 로그인",
    inputType: "text",
  },
  teacher: {
    label: "이름",
    placeholder: "강사 이름",
    submit: "강사로 로그인",
    inputType: "text",
  },
  admin: {
    label: "이메일",
    placeholder: "관리자 이메일",
    submit: "관리자로 로그인",
    inputType: "email",
  },
};

function LoginPosterContent({ weekLong }: { weekLong: string }) {
  return (
    <>
      <img
        src="/logo.png"
        alt={ACADEMY_DISPLAY_NAME}
        className="logo-img"
      />
      <span className="login-sticker">{weekLong}</span>
      <h2>
        이번 주도
        <br />
        한 강씩,
        <br />
        <mark>꾸준히</mark>
      </h2>
      <p>
        선생님이 배정한 강의를 순서대로 보고,
        <br />
        이번 주 과제를 하나씩 지워 나가요.
        <br />
        공부한 만큼 학부모님 리포트에도 남아요.
      </p>
      <div className="login-poster-art" aria-hidden>
        <span className="login-sticker login-sticker-float">
          오늘 할 일<b>배정된 강의 한 강!</b>
        </span>
        <div className="login-poster-cover">
          <span className="tag">독해</span>
          <span className="t">배정된 강의를 순서대로</span>
          <span className="play">
            <span aria-hidden>
              <svg className="login-poster-play-icon" viewBox="0 0 24 24" aria-hidden>
                <path d="M9 7.5v9l7.5-4.5L9 7.5Z" fill="currentColor" />
              </svg>
            </span>
          </span>
        </div>
      </div>
    </>
  );
}

function LoginPosterMobile({ weekShort }: { weekShort: string }) {
  return (
    <>
      <img src="/logo.png" alt={ACADEMY_DISPLAY_NAME} className="logo-img" />
      <span className="login-sticker">{weekShort}</span>
      <h2>
        이번 주도 한 강씩, <mark>꾸준히</mark>
      </h2>
      <p>
        선생님이 배정한 강의를 순서대로 보고,
        <br />
        이번 주 과제를 하나씩 지워 나가요.
        <br />
        공부한 만큼 학부모님 리포트에도 남아요.
      </p>
    </>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<FormMode>("student");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [pwaHintOpen, setPwaHintOpen] = useState(false);

  const dateSticker = useMemo(() => {
    if (!mounted) return { short: "", long: "" };
    const short = formatKstDateLine();
    return { short, long: `${short} · 온라인 학습관` };
  }, [mounted]);

  const { showBanner, installPrompt, platform, installing, runInstall } = usePwaInstall();
  const showPwaStrip = mounted && showBanner && !installPrompt;
  const showPwaInstallBtn = mounted && !!installPrompt;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const err = searchParams.get("error");
    if (err === "no_profile") {
      setMessage({
        type: "error",
        text: "이 계정에는 프로필이 없습니다. Supabase 대시보드 → profiles 테이블에 이 사용자와 role=admin을 추가해 주세요.",
      });
      window.history.replaceState({}, "", "/login");
    }
  }, [searchParams]);

  if (!mounted) {
    return <LoginFallback />;
  }

  const meta = ROLE_META[mode];

  async function navigateWithFade(path: string, profileForCache?: AuthMeProfile): Promise<boolean> {
    if (
      profileForCache &&
      (path === "/admin" || path === "/teacher" || path === "/student")
    ) {
      sessionStorage.setItem(
        AUTH_ME_CACHE_KEY,
        JSON.stringify({ ...profileForCache, at: Date.now() })
      );
    }
    setExiting(true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    router.replace(path);
    return true;
  }

  const redirectByRole = async (): Promise<boolean> => {
    const { data: { session } } = await supabase!.auth.getSession();
    if (!session?.access_token) return false;
    const res = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (!res.ok) return false;
    const profile = (await res.json()) as AuthMeProfile;
    const role = profile?.role;
    if (role === "admin") {
      return navigateWithFade("/admin", profile);
    }
    if (role === "teacher") {
      return navigateWithFade("/teacher", profile);
    }
    if (role === "student") {
      return navigateWithFade("/student", profile);
    }
    return navigateWithFade("/admin", profile);
  };

  const handleAdminSubmit = async () => {
    if (!supabase) {
      setMessage({ type: "error", text: "Supabase 설정이 없습니다." });
      return;
    }
    setMessage(null);
    setLoading(true);
    let navigated = false;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data?.session) {
        navigated = await redirectByRole();
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text: loginErrorFromUnknown(err, "admin"),
      });
    } finally {
      if (!navigated) setLoading(false);
    }
  };

  const handleTeacherSubmit = async () => {
    if (!supabase) {
      setMessage({ type: "error", text: "Supabase 설정이 없습니다." });
      return;
    }
    setMessage(null);
    setLoading(true);
    let navigated = false;
    try {
      const name = fullName.trim();
      if (!name) {
        setMessage({ type: "error", text: "이름을 입력해 주세요." });
        setLoading(false);
        return;
      }
      const res = await fetch("/api/auth/teacher-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: name }),
      });
      const data = await res.json();
      if (!res.ok) {
        const apiMsg = typeof data.error === "string" ? data.error : "강사 정보를 찾을 수 없습니다.";
        throw new Error(mapSupabaseLoginError(apiMsg, "name"));
      }

      const { data: signInData, error } = await supabase.auth.signInWithPassword({
        email: data?.email ?? "",
        password,
      });
      if (error) throw error;
      if (signInData?.session) {
        navigated = await redirectByRole();
        return;
      }
      router.replace("/teacher");
      router.refresh();
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text: loginErrorFromUnknown(err, "name"),
      });
    } finally {
      if (!navigated) setLoading(false);
    }
  };

  const handleStudentSubmit = async () => {
    if (!supabase) {
      setMessage({ type: "error", text: "Supabase 설정이 없습니다." });
      return;
    }
    setMessage(null);
    setLoading(true);
    let navigated = false;
    try {
      const res = await fetch("/api/auth/student-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const apiMsg = typeof data.error === "string" ? data.error : "학생 정보를 찾을 수 없습니다.";
        throw new Error(mapSupabaseLoginError(apiMsg, "name"));
      }

      const { data: signInData, error } = await supabase.auth.signInWithPassword({
        email: data?.email ?? "",
        password,
      });
      if (error) throw error;
      if (signInData?.session) {
        const meRes = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${signInData.session.access_token}` },
        });
        if (meRes.ok) {
          const profile = (await meRes.json()) as AuthMeProfile;
          if (profile?.role === "teacher") {
            navigated = await navigateWithFade("/teacher", profile);
            return;
          }
          if (profile?.role === "admin") {
            navigated = await navigateWithFade("/admin", profile);
            return;
          }
          navigated = await navigateWithFade("/student", profile);
          return;
        }
        navigated = await navigateWithFade("/student");
        return;
      }
      router.replace("/student");
      router.refresh();
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text: loginErrorFromUnknown(err, "name"),
      });
    } finally {
      if (!navigated) setLoading(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "admin") await handleAdminSubmit();
    else if (mode === "teacher") await handleTeacherSubmit();
    else await handleStudentSubmit();
  };

  const setRole = (next: FormMode) => {
    setMode(next);
    setMessage(null);
  };

  if (!supabase) {
    return (
      <div className="login-shell">
        <LoginFadeOverlay exiting={exiting} />
        <div className="login-side">
          <div className="login-form-card">
            <h3>설정이 필요합니다</h3>
            <p className="text-sm text-[var(--muted)]">
              .env.local에 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY를 설정해 주세요.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <LoginFadeOverlay exiting={exiting} />
      <div className="login-shell">
        <div className="login-poster">
          <LoginPosterContent weekLong={dateSticker.long} />
        </div>
        <div className="login-poster-mobile">
          <LoginPosterMobile weekShort={dateSticker.short} />
        </div>
        <div className="login-side">
          <InAppBrowserGuard className="login-inapp" />
          <form className="login-form-card" onSubmit={onSubmit}>
            <h3>로그인</h3>
            <div className="seg full" role="group" aria-label="역할">
              <button
                type="button"
                aria-pressed={mode === "student"}
                onClick={() => setRole("student")}
              >
                학생
              </button>
              <button
                type="button"
                aria-pressed={mode === "teacher"}
                onClick={() => setRole("teacher")}
              >
                강사
              </button>
              <button
                type="button"
                aria-pressed={mode === "admin"}
                onClick={() => setRole("admin")}
              >
                관리자
              </button>
            </div>
            <div className="field">
              <label htmlFor="login-id">{meta.label}</label>
              {mode === "admin" ? (
                <input
                  id="login-id"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={meta.placeholder}
                  required
                  autoComplete="email"
                  className="control w-full"
                />
              ) : (
                <input
                  id="login-id"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={meta.placeholder}
                  required
                  autoComplete="name"
                  className="control w-full"
                />
              )}
            </div>
            <div className="field">
              <label htmlFor="login-pw">비밀번호</label>
              <input
                id="login-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                required
                autoComplete="current-password"
                className="control w-full"
              />
            </div>
            {message?.type === "error" && (
              <p className="login-error" role="alert">
                {message.text}
              </p>
            )}
            <button type="submit" disabled={loading} className="btn primary lg btn-full">
              {loading ? "로그인 중…" : meta.submit}
            </button>
            {mode === "student" && (
              <a href="/forgot-password" className="login-forgot">
                비밀번호를 잊었어요
              </a>
            )}
          </form>
          {showPwaInstallBtn && (
            <button
              type="button"
              className="login-pwa"
              disabled={installing}
              onClick={() => void runInstall()}
            >
              {installing ? "설치 중…" : "홈 화면에 추가하면 앱처럼 열려요"}
              <b>{installing ? "" : "설치하기"}</b>
            </button>
          )}
          {showPwaStrip && (
            <button
              type="button"
              className="login-pwa"
              onClick={() => setPwaHintOpen((o) => !o)}
              aria-expanded={pwaHintOpen}
            >
              홈 화면에 추가하면 앱처럼 열려요 <b>{pwaHintOpen ? "닫기" : "방법 보기"}</b>
            </button>
          )}
          {showPwaStrip && pwaHintOpen && (
            <div className="login-pwa-hint" style={{ maxWidth: 390, width: "100%" }}>
              {platform === "ios" && (
                <p>
                  Safari에서 <strong>공유(□↑)</strong> → <strong>홈 화면에 추가</strong>를 눌러 주세요.
                </p>
              )}
              {platform === "android" && (
                <p>
                  Chrome 메뉴(⋮) → <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>를 선택해
                  주세요.
                </p>
              )}
              {platform === "other" && (
                <p>브라우저 메뉴에서 홈 화면에 추가 또는 앱 설치를 선택해 주세요.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function LoginFadeOverlay({ exiting }: { exiting: boolean }) {
  if (!exiting) return null;
  return (
    <div className="login-fade-out-overlay fixed inset-0 z-50 bg-[var(--bg)]" aria-hidden />
  );
}

function LoginFallback() {
  return (
    <div className="login-shell">
      <div className="login-side">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}