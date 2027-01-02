import { clearAdminClassesCache } from "@/lib/pageWarmup/adminClasses";
import { clearAdminDashboardCache } from "@/lib/pageWarmup/adminDashboard";
import { clearTeacherClassesCache } from "@/lib/pageWarmup/teacherClasses";
import { clearTeacherDashboardCache } from "@/lib/pageWarmup/teacherDashboard";

/** 관리자·강사 홈/반 목록 메모리 캐시 — 로그아웃·계정 전환 시 호출 */
export function clearStaffMemoryListCaches(): void {
  clearAdminDashboardCache();
  clearAdminClassesCache();
  clearTeacherDashboardCache();
  clearTeacherClassesCache();
}