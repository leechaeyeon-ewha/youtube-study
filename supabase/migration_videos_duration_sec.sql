-- 영상 길이(초) — YouTube Data API contentDetails에서 채움 (진도 API 서버 검증용)
alter table public.videos
  add column if not exists duration_sec integer null;

comment on column public.videos.duration_sec is
  '영상 길이(초). NULL이면 assignments 진도는 구간·위치만 저장하고 완료 승격은 보류.';