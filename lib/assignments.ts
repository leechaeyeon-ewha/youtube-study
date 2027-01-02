/**
 * 배정(Assignment) 조회 시 사용하는 select 문자열을 한 곳에서 관리합니다.
 * admin / student / watch 페이지가 동일한 스키마를 사용해 파편화와 오류를 줄입니다.
 * Join 시 불필요한 필드는 제외하고 필요한 컬럼만 요청합니다.
 */

/** 관리자: 배정 목록·진도·상세·우선학습·스킵방지 (assignments + videos + courses join) */
export const ASSIGNMENT_SELECT_ADMIN =
  "id, user_id, is_completed, manual_completed_at, manual_completed_by, progress_percent, last_position, last_watched_at, started_at, prevent_skip, is_visible, is_priority, created_at, videos(id, title, video_id, course_id, deleted_at, courses(id, title))";

/** 학생 목록/재생목록: 카드·진도·재생목록 그룹·배정일 정렬용 */
const STUDENT_LIST_ASSIGNMENT_FIELDS =
  "id, is_completed, manual_completed_at, progress_percent, last_position, last_watched_at, is_visible, is_weekly_assignment, is_priority, created_at";

const STUDENT_LIST_VIDEOS_WITH_DURATION =
  "videos!inner(id, title, video_id, course_id, deleted_at, duration_sec, courses(id, title))";

const STUDENT_LIST_VIDEOS_LEGACY =
  "videos!inner(id, title, video_id, course_id, deleted_at, courses(id, title))";

export const ASSIGNMENT_SELECT_STUDENT_LIST =
  `${STUDENT_LIST_ASSIGNMENT_FIELDS}, ${STUDENT_LIST_VIDEOS_WITH_DURATION}`;

/** duration_sec 칸이 없는 DB (migration 미적용) */
export const ASSIGNMENT_SELECT_STUDENT_LIST_NO_DURATION =
  `${STUDENT_LIST_ASSIGNMENT_FIELDS}, ${STUDENT_LIST_VIDEOS_LEGACY}`;

/** 시청 페이지 단일 배정: 진도 저장·플레이어용. watched_intervals 컬럼이 없으면 조회 실패 → 시청 페이지에서 FALLBACK 사용 */
export const ASSIGNMENT_SELECT_WATCH =
  "id, is_completed, manual_completed_at, progress_percent, last_position, prevent_skip, watched_intervals, videos(id, title, video_id, deleted_at, duration_sec)";

/** watched_intervals 컬럼이 없을 때 시청 페이지 조회용 (마이그레이션 미적용 DB 호환) */
export const ASSIGNMENT_SELECT_WATCH_FALLBACK =
  "id, is_completed, manual_completed_at, progress_percent, last_position, prevent_skip, videos(id, title, video_id, deleted_at, duration_sec)";
