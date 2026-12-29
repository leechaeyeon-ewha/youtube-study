/** Supabase Auth 최소 비밀번호 길이(6자). 학생·강사 등록·변경 공통 */
export const STUDENT_PASSWORD_MIN_LENGTH = 6;

export const STUDENT_PASSWORD_MIN_ERROR = "비밀번호는 6자 이상 입력해 주세요.";

export function isStudentPasswordLongEnough(password: string): boolean {
  return password.length >= STUDENT_PASSWORD_MIN_LENGTH;
}

/** GoTrue 영문 비밀번호 길이 오류 → 한글 안내 */
export function normalizeSupabasePasswordError(message: string): string {
  const m = message.toLowerCase();
  if (
    m.includes("password") &&
    (m.includes("at least") ||
      m.includes("characters") ||
      m.includes("character") ||
      m.includes("too short") ||
      m.includes("should be"))
  ) {
    return STUDENT_PASSWORD_MIN_ERROR;
  }
  if (/^[a-z0-9 _.-]+$/i.test(message) && !/[가-힣]/.test(message)) {
    return "비밀번호 요건을 확인해 주세요.";
  }
  return message;
}