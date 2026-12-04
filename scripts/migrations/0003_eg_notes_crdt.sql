-- 0003_eg_notes_crdt.sql
-- Shared CRDT notes (Notes panel). One row per Yjs document: the registry
-- (notes:registry) and one row per note (note-<id>). The `data` column holds
-- the merged Yjs document state (JSON byte array, y-supabase format); live
-- edits also flow over a Supabase Realtime broadcast channel, so rows are
-- only the durable snapshot. Additive only: no existing table is touched.
create table if not exists public.eg_notes (
  name text primary key,
  data jsonb,
  updated_at timestamptz not null default now()
);
alter table public.eg_notes enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='eg_notes' and policyname='eg_notes_read') then
    create policy eg_notes_read on public.eg_notes for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='eg_notes' and policyname='eg_notes_insert') then
    create policy eg_notes_insert on public.eg_notes for insert to authenticated with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='eg_notes' and policyname='eg_notes_update') then
    create policy eg_notes_update on public.eg_notes for update to authenticated using (true) with check (true);
  end if;
end $$;
