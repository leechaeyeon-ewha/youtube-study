-- 학부모 계정의 바탕 (2027-01-02)
-- 중간에 오류가 나면 전부 취소되고 아무것도 바뀌지 않아요.
begin;

-- 1. 역할에 학부모(parent) 더하기
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'student', 'parent'));

-- 2. 학부모 앱 동의를 받은 날, 퇴원한 날
alter table public.profiles
  add column parent_consent_at timestamptz,
  add column withdrawn_at timestamptz;

create function public.set_withdrawn_at()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.enrollment_status is distinct from old.enrollment_status then
    new.withdrawn_at := case
      when new.enrollment_status = 'withdrawn' then now()
      else null
    end;
  end if;
  return new;
end;
$fn$;

create trigger set_withdrawn_at
  before update on public.profiles
  for each row execute function public.set_withdrawn_at();

-- 3. 학부모 계정 표
create table public.parent_accounts (
  id uuid primary key references public.profiles (id) on delete cascade,
  login_id text not null unique check (login_id ~ '^[a-z][a-z0-9]{3,19}$'),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  temp_password_expires_at timestamptz,
  guided_at timestamptz,
  last_login_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. 학부모와 자녀를 잇는 표
create table public.parent_students (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parent_accounts (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  relation text,
  linked_by uuid references public.profiles (id) on delete set null,
  linked_at timestamptz not null default now(),
  ended_at timestamptz
);

create unique index parent_students_active_key
  on public.parent_students (parent_id, student_id) where ended_at is null;
create index parent_students_student_idx
  on public.parent_students (student_id) where ended_at is null;

-- 5. 두 표는 서버만 읽고 쓰기
alter table public.parent_accounts enable row level security;
alter table public.parent_students enable row level security;
revoke all on table public.parent_accounts, public.parent_students from anon, authenticated;
grant select, insert, update, delete
  on table public.parent_accounts, public.parent_students to service_role;

-- 6. 학부모는 영상, 재생목록, 반을 직접 읽지 못하게 하기
create policy videos_block_parent on public.videos
  as restrictive for select to authenticated
  using ((select public.get_my_profile_role()) is distinct from 'parent');
create policy courses_block_parent on public.courses
  as restrictive for select to authenticated
  using ((select public.get_my_profile_role()) is distinct from 'parent');
create policy classes_block_parent on public.classes
  as restrictive for select to authenticated
  using ((select public.get_my_profile_role()) is distinct from 'parent');

-- 7. 시험. 여기서 만드는 시험용 학부모는 바로 취소되어 남지 않아요.
do $check$
declare
  v_me text := current_user;
  v_student uuid;
  v_parent uuid := gen_random_uuid();
  v_all bigint;
  v_seen bigint;
  v_blocked boolean := false;
begin
  select count(*) into v_all from public.videos;
  select p.id into v_student from public.profiles p where p.role = 'student' limit 1;

  -- 학생에게는 영상이 전과 똑같이 보여야 해요.
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  execute 'select count(*) from public.videos' into v_seen;
  perform set_config('role', v_me, true);
  perform set_config('request.jwt.claims', '', true);
  if v_seen <> v_all then
    raise exception '시험 실패: 학생에게 보이는 영상이 %개, 전체는 %개', v_seen, v_all;
  end if;

  -- 학부모에게는 아무 기록도 직접 보이지 않아야 해요.
  begin
    insert into auth.users (id, email, raw_user_meta_data)
      values (v_parent, 'parent-check@example.com', '{"full_name":"시험용 학부모"}'::jsonb);
    update public.profiles set role = 'parent' where id = v_parent;
    insert into public.parent_accounts (id, login_id) values (v_parent, 'parentcheck');
    insert into public.parent_students (parent_id, student_id) values (v_parent, v_student);

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_parent, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
    execute $q$
      select (select count(*) from public.videos)
           + (select count(*) from public.courses)
           + (select count(*) from public.classes)
           + (select count(*) from public.assignments)
           + (select count(*) from public.profiles where id <> auth.uid())
    $q$ into v_seen;
    begin
      execute 'select 1 from public.parent_students limit 1';
    exception when insufficient_privilege then
      v_blocked := true;
    end;
    raise exception using errcode = 'ZZ001', message = '시험용 학부모 취소';
  exception when sqlstate 'ZZ001' then
    null;
  end;
  if v_seen <> 0 or not v_blocked then
    raise exception '시험 실패: 학부모에게 보이는 줄 %개, 연결 표 막힘 %', v_seen, v_blocked;
  end if;
end;
$check$;

commit;

select
  '적용됨, 시험 통과' as "결과",
  (select count(*) from public.profiles
    where role = 'student' and enrollment_status = 'withdrawn') as "퇴원 학생 수",
  (select count(*) from (
    select 1 from public.profiles
    where role = 'student'
    group by btrim(full_name)
    having count(*) > 1) d) as "이름이 겹치는 경우";