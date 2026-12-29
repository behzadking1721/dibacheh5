-- Dibacheh 6L: move the admin predicate out of the PostgREST-exposed public schema.
-- Apply only after reviewing this migration. This file is NOT applied to Production by CI.
-- Keep schema "private" excluded from Supabase Data API / PostgREST exposed schemas.
-- RLS policies and the SECURITY INVOKER save RPC still need EXECUTE on the helper.

create schema if not exists private authorization postgres;
-- Harden pre-existing schemas too; CREATE must never remain available to API roles.
alter schema private owner to postgres;
revoke all on schema private from public, anon, authenticated, service_role;
grant usage on schema private to anon, authenticated;

create or replace function private.is_dibacheh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

alter function private.is_dibacheh_admin() owner to postgres;
revoke all on function private.is_dibacheh_admin() from public, anon, authenticated, service_role;
grant execute on function private.is_dibacheh_admin() to anon, authenticated;

-- Repoint all existing admin/public catalog policies to the private helper.
drop policy if exists "dibacheh public reads published books" on public.books;
create policy "dibacheh public reads published books"
  on public.books for select
  to anon, authenticated
  using (status = 'published' or private.is_dibacheh_admin());

drop policy if exists "dibacheh admin inserts books" on public.books;
create policy "dibacheh admin inserts books"
  on public.books for insert
  to authenticated
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates books" on public.books;
create policy "dibacheh admin updates books"
  on public.books for update
  to authenticated
  using (private.is_dibacheh_admin())
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes books" on public.books;
create policy "dibacheh admin deletes books"
  on public.books for delete
  to authenticated
  using (private.is_dibacheh_admin());

drop policy if exists "dibacheh public reads published chapters" on public.book_chapters;
create policy "dibacheh public reads published chapters"
  on public.book_chapters for select
  to anon, authenticated
  using (
    private.is_dibacheh_admin()
    or exists (
      select 1 from public.books
      where books.id = book_chapters.book_id and books.status = 'published'
    )
  );

drop policy if exists "dibacheh admin inserts chapters" on public.book_chapters;
create policy "dibacheh admin inserts chapters"
  on public.book_chapters for insert
  to authenticated
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates chapters" on public.book_chapters;
create policy "dibacheh admin updates chapters"
  on public.book_chapters for update
  to authenticated
  using (private.is_dibacheh_admin())
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes chapters" on public.book_chapters;
create policy "dibacheh admin deletes chapters"
  on public.book_chapters for delete
  to authenticated
  using (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin inserts catalog meta" on public.dibacheh_catalog_meta;
create policy "dibacheh admin inserts catalog meta"
  on public.dibacheh_catalog_meta for insert
  to authenticated
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates catalog meta" on public.dibacheh_catalog_meta;
create policy "dibacheh admin updates catalog meta"
  on public.dibacheh_catalog_meta for update
  to authenticated
  using (private.is_dibacheh_admin())
  with check (private.is_dibacheh_admin());

drop policy if exists "dibacheh admin uploads book covers" on storage.objects;
create policy "dibacheh admin uploads book covers"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'book-covers' and private.is_dibacheh_admin());

drop policy if exists "dibacheh admin updates book covers" on storage.objects;
create policy "dibacheh admin updates book covers"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'book-covers' and private.is_dibacheh_admin())
  with check (bucket_id = 'book-covers' and private.is_dibacheh_admin());

drop policy if exists "dibacheh admin deletes book covers" on storage.objects;
create policy "dibacheh admin deletes book covers"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'book-covers' and private.is_dibacheh_admin());

-- Keep the existing SECURITY INVOKER save RPC, but move its explicit admin
-- check to the private helper before removing the old public helper.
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
  if not private.is_dibacheh_admin() then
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

-- Remove the public SECURITY DEFINER function only after all dependencies have
-- been repointed. If this fails, the migration aborts atomically.
drop function if exists public.is_dibacheh_admin();
