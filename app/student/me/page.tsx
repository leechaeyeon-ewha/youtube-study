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
import LoadingSpinner from "@/components/LoadingSpinner";

type MeSection = "account" | "report";

function avatarInitial(name: string | null): string {
  const t = (name ?? "학").trim();
  return t.slice(0, 1);
}

export default function StudentMePage() {
  const { accessToken, profile, signOut } = useAuth();
  const fullName = profile?.full_name ?? "학생";
  const [mounted, setMounted] = useState(false);
  const [section, setSection] = useState<MeSection>("account");

  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [emailMessage, setEmailMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);

  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [passwordChangeMessage, setPasswordChangeMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);

  const { showBanner, installPrompt, platform, installing, runInstall } = usePwaInstall();
  const [pwaDismissed, setPwaDismissed] = useState(false);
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
    <div className="student-route-page">
      <div className="st-top mb-4 px-1">
        <div className="flex items-center gap-3">
          <span className="av" aria-hidden>
            {avatarInitial(fullName)}
          </span>
          <div>
            <h1 className="page-title text-xl">{fullName}</h1>
            <p className="text-sm font-semibold text-[var(--muted)]">학생 계정</p>
          </div>
        </div>
      </div>

      <div className="seg two mb-4" role="tablist" aria-label="내 정보">
        <button type="button" role="tab" aria-pressed={section === "account"} onClick={() => setSection("account")}>
          계정
        </button>
        <button type="button" role="tab" aria-pressed={section === "report"} onClick={() => setSection("report")}>
          리포트(학부모 보기)
        </button>
      </div>

      {section === "account" ? (
        <div className="space-y-4">
          {showBanner && !pwaDismissed && !isInAppBrowser ? (
            <div className="panel overflow-hidden p-4 bg-[var(--ok-tint)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--ok-text)]">📱 앱처럼 사용하기</p>
                  <p className="mt-1 text-sm text-[var(--ok-text)]">
                    홈 화면에 추가하면 앱처럼 쓸 수 있어요. 주소창 없이 편하게 이용할 수 있습니다.
                  </p>
                  {platform === "ios" ? (
                    <p className="mt-2 text-xs text-[var(--ok-text)]">
                      Safari에서 <strong>공유(□↑)</strong> → <strong>홈 화면에 추가</strong>
                    </p>
                  ) : null}
                  {platform === "android" && !installPrompt ? (
                    <p className="mt-2 text-xs text-[var(--ok-text)]">
                      Chrome 메뉴(⋮) → <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {installPrompt ? (
                      <button type="button" onClick={runInstall} disabled={installing} className="btn primary sm">
                        {installing ? "설치 중…" : "앱 설치"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setPwaDismissed(true)}
                      className="text-sm text-[var(--brand-text)] underline"
                    >
                      오늘은 안 할게요
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPwaDismissed(true)}
                  className="shrink-0 rounded p-1 text-subtle hover:bg-[var(--surface-2)]"
                  aria-label="닫기"
                >
                  ×
                </button>
              </div>
            </div>
          ) : null}

          <div className="panel p-4">
            <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">내 이메일</p>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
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
              className="flex flex-wrap items-end gap-2"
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
                  emailMessage.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400"
                }`}
              >
                {emailMessage.text}
              </p>
            ) : null}
          </div>

          <div className="panel p-4">
            <button
              type="button"
              onClick={() => {
                setShowPasswordChange((v) => !v);
                setPasswordChangeMessage(null);
                setNewPassword("");
                setNewPasswordConfirm("");
              }}
              className="text-sm font-semibold text-slate-600 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              {showPasswordChange ? "비밀번호 변경 닫기" : "비밀번호 변경"}
            </button>
            {showPasswordChange ? (
              <div className="mt-3">
                <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">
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
                      setPasswordChangeMessage({ type: "error", text: "새 비밀번호가 일치하지 않습니다." });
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
                  className="space-y-3"
                >
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      새 비밀번호
                    </label>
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
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                      새 비밀번호 확인
                    </label>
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

          <button type="button" onClick={() => { void signOut(); }} className="btn ghost full">
            로그아웃
          </button>
        </div>
      ) : (
        <StudentReportPanel />
      )}
    </div>
  );
}