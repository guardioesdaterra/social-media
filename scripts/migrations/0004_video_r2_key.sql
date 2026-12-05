-- 0004_video_r2_key.sql
-- Videos move from base64-in-Postgres to a private Cloudflare R2 bucket (mp4 only).
-- A post keeps only the object key; bytes and name stay for display.
-- Old base64 videos keep working until they are re-uploaded. Nothing is dropped.
--
-- Apply manually (SQL editor or psql), like 0002. The calendar-save and calendar-get
-- edge functions (outside this repo) must read and write video_key.
ALTER TABLE public.calendar_posts
  ADD COLUMN IF NOT EXISTS video_key text;

ALTER TABLE public.calendar_posts
  DROP CONSTRAINT IF EXISTS calendar_posts_video_key_format;
ALTER TABLE public.calendar_posts
  ADD CONSTRAINT calendar_posts_video_key_format
  CHECK (video_key IS NULL OR video_key ~ '^posts/[0-9]{4}/[0-9a-f-]{36}\.mp4$');
