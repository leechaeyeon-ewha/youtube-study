"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Session, AuthChangeEvent } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  isStudentPasswordLongEnough,
  STUDENT_PASSWORD_MIN_ERROR,
} from "@/lib/auth/studentPasswordPolicy";
import { mapSupabaseAuthError } from "@/lib/auth/supabaseAuthErrors";
import { ACADEMY_DISPLAY_NAME } from "@/lib/academyBranding";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setChecked(true);
      setSessionReady(false);
      return;
    }
    supabase.auth.getSession().then((res: { data?: { session?: Session | null } }) => {
      setChecked(true);
      const session: Session | null = res?.data?.session ?? null;
      setSessionReady(!!session);
    });
    const authStateResult = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, newSession: Session | null) => {
      setSessionReady(!!newSession);
    });
    const authStateData = authStateResult?.data;
    const subscription = authStateData?.subscription;
    return () => subscription?.unsubscribe();
  }, []);

  if (!mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!isStudentPasswordLongEnough(newPassword)) {
      setMessage({ type: "error", text: STUDENT_PASSWORD_MIN_ERROR });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: "error", text: "비밀번호가 일치하지 않습니다." });
      return;
    }
    if (!supabase) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setMessage({ type: "success", text: "비밀번호가 변경되었습니다. 로그인 화면으로 이동합니다." });
      setTimeout(() => {
        router.replace("/login");
        router.refresh();
      }, 1500);
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? mapSupabaseAuthError(err.message)
            : "비밀번호 변경에 실패했습니다.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (!checked) {
    return (
      <div className="auth-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--brand)] border-t-transparent" />
      </div>
    );
  }

  if (!sessionReady) {
    return (
      <div className="auth-surface">
        <div className="login-form-card auth-form-card w-full text-center">
          <h3 className="page-title">링크가 만료되었습니다</h3>
          <p className="auth-lead">
            재설정 링크가 만료되었거나 이미 사용되었습니다. 비밀번호 재설정 페이지에서 다시 시도해
            주세요.
          </p>
          <Link href="/forgot-password" className="btn primary sm btn-full">
            비밀번호 재설정 다시 하기
          </Link>
          <Link href="/login" className="login-forgot mt-4">
            로그인으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-surface">
      <div className="login-form-card auth-form-card w-full">
        <div className="flex justify-center">
          <img src="/logo.png" alt={ACADEMY_DISPLAY_NAME} className="logo-img" />
        </div>
        <p className="auth-academy">{ACADEMY_DISPLAY_NAME}</p>
        <h3 className="page-title">새 비밀번호 설정</h3>

        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="field">
            <label htmlFor="reset-pw">새 비밀번호</label>
            <input
              id="reset-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="6자 이상"
              minLength={6}
              required
              autoComplete="new-password"
              className="control w-full"
            />
          </div>
          <div className="field">
            <label htmlFor="reset-pw2">새 비밀번호 확인</label>
            <input
              id="reset-pw2"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="다시 입력"
              minLength={6}
              required
              autoComplete="new-password"
              className="control w-full"
            />
          </div>
          {message?.type === "error" && (
            <p className="login-error" role="alert">
              {message.text}
            </p>
          )}
          {message?.type === "success" && (
            <p className="login-success" role="status">
              {message.text}
            </p>
          )}
          <button type="submit" disabled={loading} className="btn primary btn-full">
            {loading ? "변경 중…" : "비밀번호 변경"}
          </button>
        </form>

        <Link href="/login" className="login-forgot">
          로그인으로 돌아가기
        </Link>
      </div>
    </div>
  );
}