-- Dibacheh account sync, slice 1.
-- Run ONLY in the separate Dibacheh Supabase project (never the GMIB project).
-- Books stay as GitHub files; this table stores only each user's personal state.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null,
  schema_version integer not null default 1 check (schema_version >= 1),
  updated_at timestamptz not null default now(),
  constraint user_state_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint user_state_payload_size check (pg_column_size(payload) <= 1048576)
);

alter table public.user_state enable row level security;

drop policy if exists "dibacheh users read own state" on public.user_state;
create policy "dibacheh users read own state"
  on public.user_state for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "dibacheh users insert own state" on public.user_state;
create policy "dibacheh users insert own state"
  on public.user_state for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "dibacheh users update own state" on public.user_state;
create policy "dibacheh users update own state"
  on public.user_state for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "dibacheh users delete own state" on public.user_state;
create policy "dibacheh users delete own state"
  on public.user_state for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_state from anon;
grant select, insert, update, delete on public.user_state to authenticated;

create or replace function public.delete_my_dibacheh_data()
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.user_state where user_id = (select auth.uid());
$$;

revoke all on function public.delete_my_dibacheh_data() from public, anon;
grant execute on function public.delete_my_dibacheh_data() to authenticated;
