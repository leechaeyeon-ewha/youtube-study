-- 가입 트리거: metadata의 role을 그대로 쓰지 않음. parent만 parent, 나머지는 student.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_role text;
begin
  if new.raw_user_meta_data->>'role' = 'parent' then
    v_role := 'parent';
  else
    v_role := 'student';
  end if;

  insert into public.profiles (id, role, email, full_name)
  values (
    new.id,
    v_role,
    new.email,
    new.raw_user_meta_data->>'full_name'
  );
  return new;
end;
$fn$;