const WITHDRAWN_VISIBLE_MS = 30 * 24 * 60 * 60 * 1000;

export type StudentProfileForParent = {
  role: string;
  enrollment_status?: string | null;
  withdrawn_at?: string | null;
};

/** 학부모에게 보여 줄 수 있는 재원·퇴원(30일 이내) 학생인지 */
export function isStudentVisibleToParent(profile: StudentProfileForParent): boolean {
  if (profile.role !== "student") return false;
  const status = profile.enrollment_status ?? "enrolled";
  if (status !== "withdrawn") return true;
  const withdrawnAt = profile.withdrawn_at;
  if (!withdrawnAt) return false;
  const t = Date.parse(withdrawnAt);
  if (!Number.isFinite(t)) return false;
  return Date.now() - t <= WITHDRAWN_VISIBLE_MS;
}