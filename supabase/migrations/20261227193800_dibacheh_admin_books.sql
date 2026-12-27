-- Dibacheh admin panel + database catalog.
-- Run ONLY in the separate Dibacheh Supabase project (never the GMIB project).
-- After this migration, seed exactly one admin account with the separate SQL in
-- docs/admin-setup-fa.md. No service-role key is used by the frontend.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create sequence if not exists public.dibacheh_book_id_seq start with 1000;
create sequence if not exists public.dibacheh_chapter_id_seq start with 1000;

create table if not exists public.books (
  id bigint primary key default nextval('public.dibacheh_book_id_seq'),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,120}$'),
  title text not null check (char_length(trim(title)) between 1 and 200),
  author text not null check (char_length(trim(author)) between 1 and 200),
  original_title text check (original_title is null or char_length(original_title) <= 300),
  category text not null check (char_length(trim(category)) between 1 and 100),
  tags text[] not null default '{}',
  publish_year integer not null default 0 check (publish_year between -3000 and 2100),
  summary text not null default '' check (char_length(summary) <= 5000),
  main_idea text not null default '' check (char_length(main_idea) <= 5000),
  suitable_for text not null default '' check (char_length(suitable_for) <= 3000),
  key_points jsonb not null default '[]'::jsonb check (jsonb_typeof(key_points) = 'array'),
  practical_actions jsonb not null default '[]'::jsonb check (jsonb_typeof(practical_actions) = 'array'),
  accent_color text not null default '#2563eb' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  cover_url text check (cover_url is null or char_length(cover_url) <= 2000),
  cover_path text check (cover_path is null or char_length(cover_path) <= 500),
  status text not null default 'draft' check (status in ('draft', 'published')),
  is_editor_choice boolean not null default false,
  is_classic boolean not null default false,
  is_new boolean not null default true,
  is_book_of_day boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.book_chapters (
  id bigint primary key default nextval('public.dibacheh_chapter_id_seq'),
  book_id bigint not null references public.books (id) on delete cascade,
  chapter_number integer not null check (chapter_number between 1 and 200),
  title text not null check (char_length(trim(title)) between 1 and 300),
  content text not null default '' check (char_length(content) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, chapter_number)
);

create table if not exists public.dibacheh_catalog_meta (
  id integer primary key check (id = 1),
  initialized boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.dibacheh_catalog_meta (id, initialized)
values (1, false)
on conflict (id) do nothing;

create index if not exists dibacheh_books_status_sort_idx
  on public.books (status, sort_order, id);
create index if not exists dibacheh_books_category_idx
  on public.books (category);
create index if not exists dibacheh_chapters_book_number_idx
  on public.book_chapters (book_id, chapter_number);

create or replace function public.is_dibacheh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_dibacheh_admin() from public;
grant execute on function public.is_dibacheh_admin() to anon, authenticated;

create or replace function public.dibacheh_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists dibacheh_books_touch on public.books;
create trigger dibacheh_books_touch
before update on public.books
for each row execute function public.dibacheh_touch_updated_at();

drop trigger if exists dibacheh_chapters_touch on public.book_chapters;
create trigger dibacheh_chapters_touch
before update on public.book_chapters
for each row execute function public.dibacheh_touch_updated_at();

alter table public.admin_users enable row level security;
alter table public.books enable row level security;
alter table public.book_chapters enable row level security;
alter table public.dibacheh_catalog_meta enable row level security;

-- Admin membership is readable only by its owner. There is deliberately no
-- insert/update/delete policy for browser users; seeding is a manual SQL step.
drop policy if exists "dibacheh admin reads own membership" on public.admin_users;
create policy "dibacheh admin reads own membership"
  on public.admin_users for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "dibacheh public reads published books" on public.books;
create policy "dibacheh public reads published books"
  on public.books for select
  to anon, authenticated
  using (status = 'published' or public.is_dibacheh_admin());

drop policy if exists "dibacheh admin inserts books" on public.books;
create policy "dibacheh admin inserts books"
  on public.books for insert
  to authenticated
  with check (public.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates books" on public.books;
create policy "dibacheh admin updates books"
  on public.books for update
  to authenticated
  using (public.is_dibacheh_admin())
  with check (public.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes books" on public.books;
create policy "dibacheh admin deletes books"
  on public.books for delete
  to authenticated
  using (public.is_dibacheh_admin());

drop policy if exists "dibacheh public reads published chapters" on public.book_chapters;
create policy "dibacheh public reads published chapters"
  on public.book_chapters for select
  to anon, authenticated
  using (
    public.is_dibacheh_admin()
    or exists (
      select 1 from public.books
      where books.id = book_chapters.book_id and books.status = 'published'
    )
  );

drop policy if exists "dibacheh admin inserts chapters" on public.book_chapters;
create policy "dibacheh admin inserts chapters"
  on public.book_chapters for insert
  to authenticated
  with check (public.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates chapters" on public.book_chapters;
create policy "dibacheh admin updates chapters"
  on public.book_chapters for update
  to authenticated
  using (public.is_dibacheh_admin())
  with check (public.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes chapters" on public.book_chapters;
create policy "dibacheh admin deletes chapters"
  on public.book_chapters for delete
  to authenticated
  using (public.is_dibacheh_admin());

drop policy if exists "dibacheh public reads catalog meta" on public.dibacheh_catalog_meta;
create policy "dibacheh public reads catalog meta"
  on public.dibacheh_catalog_meta for select
  to anon, authenticated
  using (true);

drop policy if exists "dibacheh admin inserts catalog meta" on public.dibacheh_catalog_meta;
create policy "dibacheh admin inserts catalog meta"
  on public.dibacheh_catalog_meta for insert
  to authenticated
  with check (public.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates catalog meta" on public.dibacheh_catalog_meta;
create policy "dibacheh admin updates catalog meta"
  on public.dibacheh_catalog_meta for update
  to authenticated
  using (public.is_dibacheh_admin())
  with check (public.is_dibacheh_admin());

revoke all on public.admin_users from anon;
grant select on public.admin_users to authenticated;

revoke all on public.books, public.book_chapters, public.dibacheh_catalog_meta from anon, authenticated;
grant select on public.books, public.book_chapters, public.dibacheh_catalog_meta to anon, authenticated;
grant insert, update, delete on public.books, public.book_chapters to authenticated;
grant insert, update on public.dibacheh_catalog_meta to authenticated;
grant usage, select on sequence public.dibacheh_book_id_seq, public.dibacheh_chapter_id_seq to authenticated;

-- Save a book and all of its chapters in one database transaction.
-- SECURITY INVOKER is intentional: the admin RLS policies above still apply.
create or replace function public.save_dibacheh_book(p_book jsonb, p_chapters jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id bigint;
  v_chapter_count integer;
begin
  if not public.is_dibacheh_admin() then
    raise exception 'فقط مدیر دیباچه می‌تواند کتاب را ذخیره کند.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_book) <> 'object' or jsonb_typeof(p_chapters) <> 'array' then
    raise exception 'داده کتاب معتبر نیست.' using errcode = '22023';
  end if;

  v_chapter_count := jsonb_array_length(p_chapters);
  if v_chapter_count > 200 then
    raise exception 'تعداد بخش‌ها بیش از حد مجاز است.' using errcode = '22023';
  end if;

  if nullif(p_book ->> 'id', '') is null then
    insert into public.books (
      slug, title, author, original_title, category, tags, publish_year,
      summary, main_idea, suitable_for, key_points, practical_actions,
      accent_color, cover_url, cover_path, status, is_editor_choice,
      is_classic, is_new, is_book_of_day, sort_order, created_by, updated_by
    ) values (
      p_book ->> 'slug', trim(p_book ->> 'title'), trim(p_book ->> 'author'),
      nullif(p_book ->> 'original_title', ''), trim(p_book ->> 'category'),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_book -> 'tags', '[]'::jsonb))), '{}'),
      coalesce((p_book ->> 'publish_year')::integer, 0),
      coalesce(p_book ->> 'summary', ''), coalesce(p_book ->> 'main_idea', ''),
      coalesce(p_book ->> 'suitable_for', ''),
      coalesce(p_book -> 'key_points', '[]'::jsonb),
      coalesce(p_book -> 'practical_actions', '[]'::jsonb),
      coalesce(nullif(p_book ->> 'accent_color', ''), '#2563eb'),
      nullif(p_book ->> 'cover_url', ''), nullif(p_book ->> 'cover_path', ''),
      coalesce(nullif(p_book ->> 'status', ''), 'draft'),
      coalesce((p_book ->> 'is_editor_choice')::boolean, false),
      coalesce((p_book ->> 'is_classic')::boolean, false),
      coalesce((p_book ->> 'is_new')::boolean, true),
      coalesce((p_book ->> 'is_book_of_day')::boolean, false),
      coalesce((p_book ->> 'sort_order')::integer, 0),
      (select auth.uid()), (select auth.uid())
    )
    returning id into v_id;
  else
    v_id := (p_book ->> 'id')::bigint;
    insert into public.books (
      id, slug, title, author, original_title, category, tags, publish_year,
      summary, main_idea, suitable_for, key_points, practical_actions,
      accent_color, cover_url, cover_path, status, is_editor_choice,
      is_classic, is_new, is_book_of_day, sort_order, created_by, updated_by
    ) values (
      v_id,
      p_book ->> 'slug', trim(p_book ->> 'title'), trim(p_book ->> 'author'),
      nullif(p_book ->> 'original_title', ''), trim(p_book ->> 'category'),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_book -> 'tags', '[]'::jsonb))), '{}'),
      coalesce((p_book ->> 'publish_year')::integer, 0),
      coalesce(p_book ->> 'summary', ''), coalesce(p_book ->> 'main_idea', ''),
      coalesce(p_book ->> 'suitable_for', ''),
      coalesce(p_book -> 'key_points', '[]'::jsonb),
      coalesce(p_book -> 'practical_actions', '[]'::jsonb),
      coalesce(nullif(p_book ->> 'accent_color', ''), '#2563eb'),
      nullif(p_book ->> 'cover_url', ''), nullif(p_book ->> 'cover_path', ''),
      coalesce(nullif(p_book ->> 'status', ''), 'draft'),
      coalesce((p_book ->> 'is_editor_choice')::boolean, false),
      coalesce((p_book ->> 'is_classic')::boolean, false),
      coalesce((p_book ->> 'is_new')::boolean, true),
      coalesce((p_book ->> 'is_book_of_day')::boolean, false),
      coalesce((p_book ->> 'sort_order')::integer, 0),
      (select auth.uid()), (select auth.uid())
    )
    on conflict (id) do update set
      slug = excluded.slug,
      title = excluded.title,
      author = excluded.author,
      original_title = excluded.original_title,
      category = excluded.category,
      tags = excluded.tags,
      publish_year = excluded.publish_year,
      summary = excluded.summary,
      main_idea = excluded.main_idea,
      suitable_for = excluded.suitable_for,
      key_points = excluded.key_points,
      practical_actions = excluded.practical_actions,
      accent_color = excluded.accent_color,
      cover_url = excluded.cover_url,
      cover_path = excluded.cover_path,
      status = excluded.status,
      is_editor_choice = excluded.is_editor_choice,
      is_classic = excluded.is_classic,
      is_new = excluded.is_new,
      is_book_of_day = excluded.is_book_of_day,
      sort_order = excluded.sort_order,
      updated_by = (select auth.uid());
  end if;

  delete from public.book_chapters
  where book_id = v_id and chapter_number > v_chapter_count;

  insert into public.book_chapters (book_id, chapter_number, title, content)
  select
    v_id,
    ordinality::integer,
    trim(chapter ->> 'title'),
    coalesce(chapter ->> 'content', '')
  from jsonb_array_elements(p_chapters) with ordinality as item(chapter, ordinality)
  on conflict (book_id, chapter_number) do update set
    title = excluded.title,
    content = excluded.content;

  return v_id;
end;
$$;

revoke all on function public.save_dibacheh_book(jsonb, jsonb) from public, anon;
grant execute on function public.save_dibacheh_book(jsonb, jsonb) to authenticated;

-- Public cover images; only an admin can write to the bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-covers', 'book-covers', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "dibacheh public reads book covers" on storage.objects;
create policy "dibacheh public reads book covers"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'book-covers');

drop policy if exists "dibacheh admin uploads book covers" on storage.objects;
create policy "dibacheh admin uploads book covers"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'book-covers' and public.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates book covers" on storage.objects;
create policy "dibacheh admin updates book covers"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'book-covers' and public.is_dibacheh_admin())
  with check (bucket_id = 'book-covers' and public.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes book covers" on storage.objects;
create policy "dibacheh admin deletes book covers"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'book-covers' and public.is_dibacheh_admin());
