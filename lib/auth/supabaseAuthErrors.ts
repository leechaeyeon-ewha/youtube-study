import { normalizeSupabasePasswordError } from "@/lib/auth/studentPasswordPolicy";

export type LoginErrorContext = "admin" | "name" | "generic";

const INVALID_CREDENTIALS_PATTERNS = [
  "invalid login credentials",
  "invalid email or password",
  "invalid credentials",
];

/** GoTrue / Supabase Auth 영문 메시지 → 로그인 화면 한글 */
export function mapSupabaseLoginError(message: string, context: LoginErrorContext): string {
  const m = message.trim();
  const lower = m.toLowerCase();

  if (INVALID_CREDENTIALS_PATTERNS.some((p) => lower.includes(p))) {
    if (context === "admin") return "이메일 또는 비밀번호를 확인해 주세요.";
    if (context === "name") {
      return "이름이나 비밀번호를 확인해 주세요. 계속 안 되면 학원에 문의해 주세요.";
    }
    return "로그인 정보를 확인해 주세요.";
  }

  if (lower.includes("email not confirmed")) {
    return "이메일 인증이 완료되지 않았습니다. 메일함을 확인해 주세요.";
  }
  if (lower.includes("user not found")) {
    if (context === "admin") return "등록된 관리자 계정을 찾을 수 없습니다.";
    return context === "name"
      ? "등록된 이름을 찾을 수 없습니다. 이름을 확인해 주세요."
      : "계정을 찾을 수 없습니다.";
  }
  if (lower.includes("too many requests") || lower.includes("rate limit")) {
    return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (lower.includes("network") || lower.includes("fetch")) {
    return "네트워크 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  if (lower.includes("invalid email") || lower.includes("unable to validate email")) {
    return "이메일 형식을 확인해 주세요.";
  }
  if (lower.includes("signup is disabled")) {
    return "현재 새 로그인을 할 수 없습니다. 학원에 문의해 주세요.";
  }

  const passwordMapped = normalizeSupabasePasswordError(m);
  if (passwordMapped !== m) return passwordMapped;

  if (/^[a-z0-9 _.-]+$/i.test(m) && !/[가-힣]/.test(m)) {
    return "로그인에 실패했습니다. 입력 정보를 확인해 주세요.";
  }

  return m;
}

export function loginErrorFromUnknown(err: unknown, context: LoginErrorContext): string {
  if (err instanceof Error) {
    return mapSupabaseLoginError(err.message, context);
  }
  if (context === "admin") return "이메일 또는 비밀번호를 확인해 주세요.";
  if (context === "name") {
    return "이름이나 비밀번호를 확인해 주세요. 계속 안 되면 학원에 문의해 주세요.";
  }
  return "로그인에 실패했습니다.";
}

/** 비밀번호 변경 등 기타 Auth 오류 */
export function mapSupabaseAuthError(message: string): string {
  return mapSupabaseLoginError(message, "generic");
}