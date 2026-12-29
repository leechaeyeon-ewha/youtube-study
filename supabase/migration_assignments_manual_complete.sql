-- 수동 완료 (관리자·강사). progress_percent·watched_intervals·is_completed는 변경하지 않음.
-- 완료 건수 RPC: 기존 DB에 없음 — 앱은 assign-summary SQL·API 집계 유지.

alter table public.assignments
  add column if not exists manual_completed_at timestamptz null;

alter table public.assignments
  add column if not exists manual_completed_by uuid null
    references public.profiles(id) on delete set null;

comment on column public.assignments.manual_completed_at is
  '관리자·강사 수동 완료 시각. NULL이면 수동 완료 아님.';
comment on column public.assignments.manual_completed_by is
  '수동 완료 처리한 profiles.id (admin 또는 teacher)';

create index if not exists idx_assignments_manual_completed_at
  on public.assignments (manual_completed_at)
  where manual_completed_at is not null;

create or replace function public.guard_assignments_manual_complete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text;
  profile_role text;
begin
  if (old.manual_completed_at is not distinct from new.manual_completed_at)
     and (old.manual_completed_by is not distinct from new.manual_completed_by) then
    return new;
  end if;

  jwt_role := coalesce(auth.jwt() ->> 'role', '');

  -- service_role 등: authenticated·anon 이 아니면 통과
  if jwt_role is distinct from 'authenticated' and jwt_role is distinct from 'anon' then
    return new;
  end if;

  profile_role := coalesce(public.get_my_profile_role(), '');
  if profile_role in ('admin', 'teacher') then
    return new;
  end if;

  new.manual_completed_at := old.manual_completed_at;
  new.manual_completed_by := old.manual_completed_by;
  return new;
end;
$$;

drop trigger if exists trg_guard_assignments_manual_complete on public.assignments;
create trigger trg_guard_assignments_manual_complete
  before update on public.assignments
  for each row
  execute function public.guard_assignments_manual_complete();