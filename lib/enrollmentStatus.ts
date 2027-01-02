/** enrollment_status null 은 재원생과 동일 */
export function isStudentEnrolledStatus(status: string | null | undefined): boolean {
  return (status ?? "enrolled") !== "withdrawn";
}

/** Supabase `.or(...)` — withdrawn 만 제외 (null·enrolled 포함) */
export const PROFILE_ENROLLED_OR_NULL_OR = "enrollment_status.eq.enrolled,enrollment_status.is.null";