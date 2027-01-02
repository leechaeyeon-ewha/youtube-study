import { clearAdminAssignCache } from "@/lib/pageWarmup/adminAssign";
import { clearAdminClassesCache } from "@/lib/pageWarmup/adminClasses";
import { clearAdminDashboardCache } from "@/lib/pageWarmup/adminDashboard";
import { clearAdminVideosCache } from "@/lib/pageWarmup/adminVideos";
import { clearTeacherAssignCache } from "@/lib/pageWarmup/teacherAssign";
import { clearTeacherClassesCache } from "@/lib/pageWarmup/teacherClasses";
import { clearTeacherDashboardCache } from "@/lib/pageWarmup/teacherDashboard";
import { clearTeacherVideosCache } from "@/lib/pageWarmup/teacherVideos";

/** 관리자·강사 홈/반 목록 메모리 캐시 — 로그아웃·계정 전환 시 호출 */
export function clearStaffMemoryListCaches(): void {
  clearAdminDashboardCache();
  clearAdminClassesCache();
  clearAdminAssignCache();
  clearAdminVideosCache();
  clearTeacherDashboardCache();
  clearTeacherClassesCache();
  clearTeacherAssignCache();
  clearTeacherVideosCache();
}