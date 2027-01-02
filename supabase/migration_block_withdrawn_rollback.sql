-- migration_block_withdrawn.sql 되돌리기
begin;

drop policy if exists assignments_block_withdrawn_student on public.assignments;
drop policy if exists classes_block_withdrawn_student on public.classes;
drop policy if exists courses_block_withdrawn_student on public.courses;
drop policy if exists videos_block_withdrawn_student on public.videos;

drop function if exists public.is_withdrawn_student_session();

commit;