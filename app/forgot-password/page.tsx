"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ACADEMY_DISPLAY_NAME } from "@/lib/academyBranding";
import { mapSupabaseAuthError } from "@/lib/auth/supabaseAuthErrors";

export default function ForgotPasswordPage() {
  const [mounted, setMounted] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!fullName.trim()) {
      setMessage({ type: "error", text: "이름을 입력해 주세요." });
      return;
    }
    if (!email.trim()) {
      setMessage({ type: "error", text: "이메일을 입력해 주세요." });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName.trim(), email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const apiMsg = typeof data?.error === "string" ? data.error : "재설정 요청에 실패했습니다.";
        throw new Error(mapSupabaseAuthError(apiMsg));
      }
      if (data?.success && data?.message) {
        setMessage({ type: "success", text: data.message });
        setFullName("");
        setEmail("");
        return;
      }
      throw new Error(mapSupabaseAuthError(data?.error || "재설정 요청에 실패했습니다."));
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? mapSupabaseAuthError(err.message)
            : "비밀번호 재설정 요청에 실패했습니다.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-surface">
      <div className="login-form-card auth-form-card w-full">
        <div className="flex justify-center">
          <img src="/logo.png" alt={ACADEMY_DISPLAY_NAME} className="logo-img" />
        </div>
        <p className="auth-academy">{ACADEMY_DISPLAY_NAME}</p>
        <h3 className="page-title">비밀번호 재설정</h3>
        <p className="auth-lead">
          등록된 이름과 이메일을 입력하면, 해당 이메일로 재설정 링크를 보냅니다. 본인 이메일에서만
          링크를 열 수 있습니다.
        </p>

        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="field">
            <label htmlFor="forgot-name">이름</label>
            <input
              id="forgot-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="등록된 이름을 입력하세요"
              required
              autoComplete="name"
              className="control w-full"
            />
          </div>
          <div className="field">
            <label htmlFor="forgot-email">이메일</label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="등록된 이메일을 입력하세요"
              required
              autoComplete="email"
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
            {loading ? "처리 중…" : "재설정 링크 받기"}
          </button>
        </form>

        <Link href="/login" className="login-forgot">
          ← 로그인으로 돌아가기
        </Link>
      </div>
    </div>
  );
}