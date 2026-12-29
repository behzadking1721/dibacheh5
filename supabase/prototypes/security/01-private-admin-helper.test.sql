-- Security acceptance tests for the actual Dibacheh admin-helper migration.
-- Run after the original admin-books migration and 20261228130000 migration.
-- All assertions execute only in a disposable PostgreSQL 17 CI database.

do $security$
declare
  v_count integer;
  v_definer boolean;
  v_config text[];
  v_owner text;
  v_public_execute boolean;
  v_save_definer boolean;
begin
  if to_regprocedure('public.is_dibacheh_admin()') is not null then
    raise exception 'Old public admin helper must be removed';
  end if;
  if to_regprocedure('private.is_dibacheh_admin()') is null then
    raise exception 'Private admin helper is missing';
  end if;
  select p.prosecdef, p.proconfig into v_definer, v_config
  from pg_proc p where p.oid = 'private.is_dibacheh_admin()'::regprocedure;
  if not v_definer then raise exception 'Private helper must be SECURITY DEFINER'; end if;
  if not ('search_path=""' = any(coalesce(v_config, '{}'::text[]))) then
    raise exception 'Private helper must use an empty search_path: %', v_config;
  end if;
  if not has_schema_privilege('anon', 'private', 'USAGE')
     or not has_schema_privilege('authenticated', 'private', 'USAGE') then
    raise exception 'RLS caller roles need private schema USAGE';
  end if;
  if not has_function_privilege('anon', 'private.is_dibacheh_admin()', 'EXECUTE')
     or not has_function_privilege('authenticated', 'private.is_dibacheh_admin()', 'EXECUTE') then
    raise exception 'RLS caller roles need helper EXECUTE';
  end if;

  select pg_get_userbyid(n.nspowner) into v_owner
  from pg_namespace n where n.nspname = 'private';
  if v_owner <> 'postgres' then
    raise exception 'Private schema owner must be postgres, found %', v_owner;
  end if;
  if has_schema_privilege('anon', 'private', 'CREATE')
     or has_schema_privilege('authenticated', 'private', 'CREATE')
     or has_schema_privilege('service_role', 'private', 'CREATE') then
    raise exception 'API roles must not have CREATE on private schema';
  end if;

  select pg_get_userbyid(p.proowner) into v_owner
  from pg_proc p where p.oid = 'private.is_dibacheh_admin()'::regprocedure;
  if v_owner <> 'postgres' then
    raise exception 'Private helper owner must be postgres, found %', v_owner;
  end if;
  select exists (
    select 1
    from pg_proc p,
         lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid = 'private.is_dibacheh_admin()'::regprocedure
      and a.grantee = 0 and a.privilege_type = 'EXECUTE'
  ) into v_public_execute;
  if v_public_execute then
    raise exception 'PUBLIC must not have EXECUTE on private helper';
  end if;

  select p.prosecdef into v_save_definer
  from pg_proc p where p.oid = 'public.save_dibacheh_book(jsonb,jsonb)'::regprocedure;
  if v_save_definer then
    raise exception 'save_dibacheh_book must remain SECURITY INVOKER';
  end if;
  if not has_function_privilege('authenticated', 'public.save_dibacheh_book(jsonb,jsonb)', 'EXECUTE')
     or has_function_privilege('anon', 'public.save_dibacheh_book(jsonb,jsonb)', 'EXECUTE') then
    raise exception 'save RPC grants must remain authenticated-only for browser roles';
  end if;
  select exists (
    select 1
    from pg_proc p,
         lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid = 'public.save_dibacheh_book(jsonb,jsonb)'::regprocedure
      and a.grantee = 0 and a.privilege_type = 'EXECUTE'
  ) into v_public_execute;
  if v_public_execute then
    raise exception 'PUBLIC must not have EXECUTE on save RPC';
  end if;

  select count(*) into v_count
  from pg_policies
  where (schemaname, tablename, policyname) in (
    ('public','books','dibacheh public reads published books'),
    ('public','books','dibacheh admin inserts books'),
    ('public','books','dibacheh admin updates books'),
    ('public','books','dibacheh admin deletes books'),
    ('public','book_chapters','dibacheh public reads published chapters'),
    ('public','book_chapters','dibacheh admin inserts chapters'),
    ('public','book_chapters','dibacheh admin updates chapters'),
    ('public','book_chapters','dibacheh admin deletes chapters'),
    ('public','dibacheh_catalog_meta','dibacheh admin inserts catalog meta'),
    ('public','dibacheh_catalog_meta','dibacheh admin updates catalog meta'),
    ('storage','objects','dibacheh admin uploads book covers'),
    ('storage','objects','dibacheh admin updates book covers'),
    ('storage','objects','dibacheh admin deletes book covers')
  )
  and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ilike '%private.is_dibacheh_admin%';
  if v_count <> 13 then raise exception 'Expected all 13 named policies to use private helper, found %', v_count; end if;
  if exists (
    select 1 from pg_policies
    where coalesce(qual, '') ilike '%public.is_dibacheh_admin%'
       or coalesce(with_check, '') ilike '%public.is_dibacheh_admin%'
  ) then raise exception 'At least one policy still references public helper'; end if;
end $security$;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002')
on conflict do nothing;
insert into public.admin_users (user_id, email)
values ('00000000-0000-0000-0000-000000000002', 'admin@dibacheh.test')
on conflict (user_id) do nothing;

insert into public.books (slug,title,author,category,status) values
  ('published-security-fixture','Published fixture','Author','Test','published'),
  ('draft-security-fixture','Draft fixture','Author','Test','draft')
on conflict (slug) do nothing;
insert into public.book_chapters (book_id,chapter_number,title,content)
select id,1,'Fixture chapter','Test content'
from public.books where slug in ('published-security-fixture','draft-security-fixture')
on conflict (book_id,chapter_number) do nothing;

set role anon;
set request.jwt.claim.sub = '';
do $$
declare v_count integer;
begin
  if private.is_dibacheh_admin() then raise exception 'anon unexpectedly passed admin check'; end if;
  select count(*) into v_count from public.books;
  if v_count <> 1 then raise exception 'anon should see one published book, saw %', v_count; end if;
  select count(*) into v_count from public.book_chapters;
  if v_count <> 1 then raise exception 'anon should see one published chapter, saw %', v_count; end if;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
declare v_count integer; v_denied boolean := false;
begin
  if private.is_dibacheh_admin() then raise exception 'non-admin unexpectedly passed admin check'; end if;
  select count(*) into v_count from public.books;
  if v_count <> 1 then raise exception 'non-admin should see one published book, saw %', v_count; end if;
  begin
    insert into public.books (slug,title,author,category,status)
    values ('blocked-non-admin','Blocked','Author','Test','draft');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'non-admin book insert was not denied'; end if;
  v_denied := false;
  begin
    insert into storage.objects (bucket_id,name) values ('book-covers','blocked.png');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'non-admin cover upload was not denied'; end if;

  v_denied := false;
  begin
    perform public.save_dibacheh_book(
      jsonb_build_object('slug','blocked-save-non-admin','title','Blocked','author','User','category','Test'),
      '[]'::jsonb
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'non-admin save RPC was not denied'; end if;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
declare v_count integer; v_id bigint;
begin
  if not private.is_dibacheh_admin() then raise exception 'admin failed admin check'; end if;
  select count(*) into v_count from public.books;
  if v_count <> 2 then raise exception 'admin should see both books, saw %', v_count; end if;
  v_id := public.save_dibacheh_book(
    jsonb_build_object('slug','admin-saved-security-fixture','title','Admin saved fixture',
      'author','Admin','category','Test','status','draft'),
    jsonb_build_array(jsonb_build_object('title','Admin chapter','content','Saved safely'))
  );
  if not exists (select 1 from public.book_chapters
    where book_id = v_id and chapter_number = 1 and content = 'Saved safely') then
    raise exception 'admin save RPC did not persist its chapter';
  end if;
  insert into storage.objects (bucket_id,name) values ('book-covers','admin-cover.png');
end $$;
reset role;

select 'Dibacheh private admin-helper security tests passed' as result;
