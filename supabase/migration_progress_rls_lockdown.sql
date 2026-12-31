-- ============================================================
-- 시청 진도 조작 방지: 학생 JWT로 assignments / watch_segments 직접 쓰기 차단
-- main 배포 후 SQL Editor에서 직접 실행하세요. (앱 1단계와 별도)
-- ============================================================

-- [1] assignments — 학생 UPDATE 제거 (진도는 /api/progress 등 서비스 롤만)
drop policy if exists "assignments_update_own_progress" on public.assignments;

-- SELECT assignments_select_own, 관리자 policies, insert/delete admin 은 유지

-- [2] watch_segments — 학생 INSERT 제거
drop policy if exists watch_segments_insert_own on public.watch_segments;

-- [3] watch_starts — authenticated 쓰기 차단 (API는 서비스 롤)
alter table public.watch_starts enable row level security;

drop policy if exists watch_starts_all_deny on public.watch_starts;
create policy watch_starts_all_deny on public.watch_starts for all using (false) with check (false);

-- ============================================================
-- 되돌리기(참고):
-- create policy "assignments_update_own_progress" on public.assignments
--   for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- create policy watch_segments_insert_own on public.watch_segments for insert with check (
--   exists (select 1 from public.assignments a where a.id = assignment_id and a.user_id = auth.uid())
-- );
-- drop policy if exists watch_starts_all_deny on public.watch_starts;
-- alter table public.watch_starts disable row level security;
-- ============================================================