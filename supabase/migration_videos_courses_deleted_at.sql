-- videos / courses soft delete (숨김). 배정·시청 기록은 유지합니다.
alter table public.videos
  add column if not exists deleted_at timestamptz null;

alter table public.courses
  add column if not exists deleted_at timestamptz null;

comment on column public.videos.deleted_at is '관리자 숨김 삭제 시각. NULL=활성.';
comment on column public.courses.deleted_at is '재생목록 숨김 삭제 시각. NULL=활성.';

create index if not exists idx_videos_active
  on public.videos (sort_order, created_at desc)
  where deleted_at is null;

create index if not exists idx_videos_course_active
  on public.videos (course_id)
  where deleted_at is null;

create index if not exists idx_courses_active
  on public.courses (sort_order, created_at desc)
  where deleted_at is null;