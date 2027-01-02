-- 퇴원 학생(role=student, enrollment_status=withdrawn)이 영상·반·배정을 직접 읽지 못하게 함
begin;

create or replace function public.is_withdrawn_student_session()
returns boolean
language plpgsql
security definer
set search_path = public
set row_security = off
stable
as $$
declare
  v_role text;
  v_status text;
begin
  select p.role, p.enrollment_status
    into v_role, v_status
    from public.profiles as p
   where p.id = (select auth.uid())
   limit 1;
  return coalesce(v_role = 'student' and v_status = 'withdrawn', false);
end;
$$;

grant execute on function public.is_withdrawn_student_session() to authenticated;
grant execute on function public.is_withdrawn_student_session() to service_role;

create policy videos_block_withdrawn_student on public.videos
  as restrictive for select to authenticated
  using (not (select public.is_withdrawn_student_session()));

create policy courses_block_withdrawn_student on public.courses
  as restrictive for select to authenticated
  using (not (select public.is_withdrawn_student_session()));

create policy classes_block_withdrawn_student on public.classes
  as restrictive for select to authenticated
  using (not (select public.is_withdrawn_student_session()));

create policy assignments_block_withdrawn_student on public.assignments
  as restrictive for select to authenticated
  using (not (select public.is_withdrawn_student_session()));

commit;