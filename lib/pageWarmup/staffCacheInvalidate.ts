import { invalidateAdminAssignCache } from "@/lib/pageWarmup/adminAssign";
import { invalidateAdminClassesCache } from "@/lib/pageWarmup/adminClasses";
import { invalidateAdminDashboardCache } from "@/lib/pageWarmup/adminDashboard";
import { invalidateAdminVideosCache } from "@/lib/pageWarmup/adminVideos";
import { invalidateTeacherAssignCache } from "@/lib/pageWarmup/teacherAssign";
import { invalidateTeacherClassesCache } from "@/lib/pageWarmup/teacherClasses";
import { invalidateTeacherDashboardCache } from "@/lib/pageWarmup/teacherDashboard";
import { invalidateTeacherVideosCache } from "@/lib/pageWarmup/teacherVideos";

/**
 * 저장(등록·수정·삭제·배정 등) 성공 후 호출.
 * 홈·반·배정·영상 관리 메모리 목록을 모두 '오래됨'으로 표시하고 generation을 올린다.
 * (화면에 보이는 목록 데이터는 유지 — 현재 페이지에서 force 로드로 갱신)
 */
export function invalidateStaffListCachesAfterMutation(): void {
  invalidateAdminDashboardCache();
  invalidateAdminClassesCache();
  invalidateAdminAssignCache();
  invalidateAdminVideosCache();
  invalidateTeacherDashboardCache();
  invalidateTeacherClassesCache();
  invalidateTeacherAssignCache();
  invalidateTeacherVideosCache();
}