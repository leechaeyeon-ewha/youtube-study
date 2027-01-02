-- migration_parent_foundation.sql 되돌리기 (운영 적용 전 검토용)
begin;

drop policy if exists classes_block_parent on public.classes;
drop policy if exists courses_block_parent on public.courses;
drop policy if exists videos_block_parent on public.videos;

drop table if exists public.parent_students;
drop table if exists public.parent_accounts;

drop trigger if exists set_withdrawn_at on public.profiles;
drop function if exists public.set_withdrawn_at();

alter table public.profiles
  drop column if exists withdrawn_at,
  drop column if exists parent_consent_at;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'student'));

commit;