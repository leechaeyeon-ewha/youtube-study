"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/useAuth";
import { usePwaInstall } from "@/lib/usePwaInstall";
import { useIsInAppBrowser } from "@/components/KakaoBrowserBanner";
import {
  isStudentPasswordLongEnough,
  normalizeSupabasePasswordError,
  STUDENT_PASSWORD_MIN_ERROR,
} from "@/lib/auth/studentPasswordPolicy";
import StudentReportPanel from "@/components/student/StudentReportPanel";
import StudentTabScreen from "@/components/student/StudentTabScreen";
import { StudentTabHeroProfile } from "@/components/student/StudentTabHero";
import LoadingSpinner from "@/components/LoadingSpinner";

function avatarInitial(name: string | null): string {
  const t = (name ?? "학").trim();
  return t.slice(0, 1);
}

function profileSubtitle(grade?: string | null, classTitle?: string | null): string | null {
  const g = grade?.trim();
  const c = classTitle?.trim();
  if (g && c) return `${g} · ${c}`;
  if (g) return g;
  if (c) return c;
  return null;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`stu-me-chev ${open ? "open" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      aria-hidden
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export default function StudentMePage() {
  const { accessToken, profile, signOut } = useAuth();
  const fullName = profile?.full_name ?? "학생";
  const [mounted, setMounted] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [pwaOpen, setPwaOpen] = useState(false);

  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [emailMessage, setEmailMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [passwordChangeMessage, setPasswordChangeMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);

  const { showBanner, installPrompt, platform, installing, runInstall } = usePwaInstall();
  const isInAppBrowser = useIsInAppBrowser();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const email = profile?.email ?? null;
    setProfileEmail(email);
    setEmailInput(email && !email.endsWith("@academy.local") ? email : "");
  }, [profile?.email]);

  if (!mounted) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <StudentTabScreen
      hero={
        <StudentTabHeroProfile
          initial={avatarInitial(fullName)}
          name={fullName}
          subtitle={profileSubtitle(profile?.grade, profile?.class_title)}
        />
      }
    >
      <div className="stu-me-page">
        <div className="stu-me-list">
          <div className="stu-me-group">
            <button
              type="button"
              className="stu-me-row-btn"
              aria-expanded={reportOpen}
              onClick={() => setReportOpen((v) => !v)}
            >
              <span className="stu-me-row-label">학습 리포트</span>
              <Chevron open={reportOpen} />
            </button>
            {reportOpen ? (
              <div className="stu-me-expand">
                <StudentReportPanel />
              </div>
            ) : null}
          </div>

          <p className="stu-me-section-label" role="presentation">
            계정
          </p>
          <div className="stu-me-group">
            <button
              type="button"
              className="stu-me-row-btn"
              aria-expanded={emailOpen}
              onClick={() => setEmailOpen((v) => !v)}
            >
              <span className="stu-me-row-label">이메일 바꾸기</span>
              <Chevron open={emailOpen} />
            </button>
            {emailOpen ? (
              <div className="stu-me-expand">
                <p className="stu-me-hint text-sm text-muted">
                  {profileEmail && !profileEmail.endsWith("@academy.local")
                    ? `등록됨: ${profileEmail}`
                    : "이메일을 등록하면 비밀번호 재설정·이메일 로그인을 사용할 수 있습니다."}
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setEmailMessage(null);
                    const email = emailInput.trim();
                    if (!email || !email.includes("@")) {
                      setEmailMessage({ type: "error", text: "올바른 이메일을 입력해 주세요." });
                      return;
                    }
                    if (!supabase) return;
                    setEmailLoading(true);
                    try {
                      const res = await fetch("/api/student/email", {
                        method: "PATCH",
                        headers: {
                          "Content-Type": "application/json",
                          Authorization: accessToken ? `Bearer ${accessToken}` : "",
                        },
                        body: JSON.stringify({ email }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || "이메일 등록에 실패했습니다.");
                      setProfileEmail(email);
                      setEmailMessage({
                        type: "success",
                        text: "이메일이 등록되었습니다. 비밀번호 재설정 시 이 이메일을 사용할 수 있습니다.",
                      });
                    } catch (err: unknown) {
                      setEmailMessage({
                        type: "error",
                        text: err instanceof Error ? err.message : "이메일 등록에 실패했습니다.",
                      });
                    } finally {
                      setEmailLoading(false);
                    }
                  }}
                  className="mt-3 flex flex-wrap items-end gap-2"
                >
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="example@email.com"
                    className="control sm min-w-[200px] flex-1"
                  />
                  <button type="submit" disabled={emailLoading} className="btn primary sm">
                    {emailLoading ? "저장 중…" : "저장"}
                  </button>
                </form>
                {emailMessage ? (
                  <p
                    className={`mt-2 text-sm ${
                      emailMessage.type === "error"
                        ? "text-red-600 dark:text-red-400"
                        : "text-green-600 dark:text-green-400"
                    }`}
                  >
                    {emailMessage.text}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="stu-me-group">
            <button
              type="button"
              className="stu-me-row-btn"
              aria-expanded={passwordOpen}
              onClick={() => {
                setPasswordOpen((v) => !v);
                setPasswordChangeMessage(null);
                setNewPassword("");
                setNewPasswordConfirm("");
              }}
            >
              <span className="stu-me-row-label">비밀번호 바꾸기</span>
              <Chevron open={passwordOpen} />
            </button>
            {passwordOpen ? (
              <div className="stu-me-expand">
                <p className="stu-me-hint text-sm text-muted">
                  새 비밀번호를 설정하면 다음 로그인부터 새 비밀번호를 사용합니다.
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPasswordChangeMessage(null);
                    if (!newPassword || !isStudentPasswordLongEnough(newPassword)) {
                      setPasswordChangeMessage({ type: "error", text: STUDENT_PASSWORD_MIN_ERROR });
                      return;
                    }
                    if (newPassword !== newPasswordConfirm) {
                      setPasswordChangeMessage({
                        type: "error",
                        text: "새 비밀번호가 일치하지 않습니다.",
                      });
                      return;
                    }
                    if (!supabase) return;
                    setPasswordChangeLoading(true);
                    try {
                      const { error } = await supabase.auth.updateUser({ password: newPassword });
                      if (error) throw error;
                      setPasswordChangeMessage({
                        type: "success",
                        text: "비밀번호가 변경되었습니다. 다음 로그인부터 새 비밀번호를 사용하세요.",
                      });
                      setNewPassword("");
                      setNewPasswordConfirm("");
                    } catch (err: unknown) {
                      setPasswordChangeMessage({
                        type: "error",
                        text:
                          err instanceof Error
                            ? normalizeSupabasePasswordError(err.message)
                            : "비밀번호 변경에 실패했습니다.",
                      });
                    } finally {
                      setPasswordChangeLoading(false);
                    }
                  }}
                  className="mt-3 space-y-3"
                >
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted">새 비밀번호</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="6자 이상"
                      minLength={6}
                      autoComplete="new-password"
                      className="control sm w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted">새 비밀번호 확인</label>
                    <input
                      type="password"
                      value={newPasswordConfirm}
                      onChange={(e) => setNewPasswordConfirm(e.target.value)}
                      placeholder="다시 입력"
                      minLength={6}
                      autoComplete="new-password"
                      className="control sm w-full"
                    />
                  </div>
                  {passwordChangeMessage ? (
                    <p
                      className={`text-sm ${
                        passwordChangeMessage.type === "error"
                          ? "text-red-600 dark:text-red-400"
                          : "text-green-600 dark:text-green-400"
                      }`}
                    >
                      {passwordChangeMessage.text}
                    </p>
                  ) : null}
                  <button type="submit" disabled={passwordChangeLoading} className="btn primary sm">
                    {passwordChangeLoading ? "변경 중…" : "비밀번호 변경"}
                  </button>
                </form>
              </div>
            ) : null}
          </div>

          <div className="stu-me-group">
            <button
              type="button"
              className="stu-me-row-btn"
              aria-expanded={pwaOpen}
              onClick={() => setPwaOpen((v) => !v)}
            >
              <span className="stu-me-row-label">홈 화면에 추가하기</span>
              <Chevron open={pwaOpen} />
            </button>
            {pwaOpen ? (
              <div className="stu-me-expand stu-me-pwa">
                <p className="text-sm font-semibold text-[var(--fg)]">앱처럼 사용하기</p>
                <p className="mt-1 text-sm text-muted">
                  홈 화면에 추가하면 주소창 없이 편하게 이용할 수 있어요.
                </p>
                {isInAppBrowser ? (
                  <p className="mt-2 text-xs text-muted">카카오·인스타 등 인앱 브라우저에서는 설치가 제한될 수 있어요.</p>
                ) : null}
                {platform === "ios" ? (
                  <p className="mt-2 text-xs text-muted">
                    Safari에서 <strong>공유(□↑)</strong> → <strong>홈 화면에 추가</strong>
                  </p>
                ) : null}
                {platform === "android" && !installPrompt ? (
                  <p className="mt-2 text-xs text-muted">
                    Chrome 메뉴(⋮) → <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>
                  </p>
                ) : null}
                {showBanner && installPrompt ? (
                  <button
                    type="button"
                    onClick={runInstall}
                    disabled={installing}
                    className="btn primary sm mt-3"
                  >
                    {installing ? "설치 중…" : "앱 설치"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="stu-me-logout"
            onClick={() => {
              void signOut();
            }}
          >
            로그아웃
          </button>
        </div>
      </div>
    </StudentTabScreen>
  );
}