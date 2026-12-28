-- Search RPC + stable cursor pagination prototype.
-- Disposable PostgreSQL 17 CI only. NEVER run in Supabase Production.

-- Create disposable role identities before explicit grants below.
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='dibacheh_test_admin') then create role dibacheh_test_admin nologin; end if;
end;
$roles$;

-- HMAC signing is available only in this disposable PostgreSQL prototype.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- The signing key is never granted to API roles. A SECURITY DEFINER RPC reads it.
create table if not exists dibacheh_search_prototype.cursor_signing_secrets (
  singleton boolean primary key default true check (singleton),
  secret bytea not null
);
insert into dibacheh_search_prototype.cursor_signing_secrets(singleton, secret)
values (true, extensions.gen_random_bytes(32))
on conflict (singleton) do nothing;
revoke all on dibacheh_search_prototype.cursor_signing_secrets from public, anon, authenticated;

-- A deterministic ICU Persian collation is used for the same title tie-break
-- intent as String.localeCompare(title, 'fa') in the current TypeScript client.
create collation if not exists dibacheh_search_prototype.fa_search
  (provider = icu, locale = 'fa', deterministic = true);

-- Keep the source schema private; only the explicitly granted test roles can
-- invoke the function and read the minimum underlying rows through RLS.
revoke all on schema dibacheh_search_prototype from public;

alter table dibacheh_search_prototype.source_books enable row level security;
alter table dibacheh_search_prototype.search_documents enable row level security;
alter table dibacheh_search_prototype.search_candidate_fields enable row level security;
alter table dibacheh_search_prototype.search_candidate_tokens enable row level security;

drop policy if exists source_books_search_visibility
  on dibacheh_search_prototype.source_books;
create policy source_books_search_visibility
  on dibacheh_search_prototype.source_books
  for select
  using (status = 'published' or current_user = 'dibacheh_test_admin');

drop policy if exists search_documents_search_visibility
  on dibacheh_search_prototype.search_documents;
create policy search_documents_search_visibility
  on dibacheh_search_prototype.search_documents
  for select
  using (
    exists (
      select 1
      from dibacheh_search_prototype.source_books source
      where source.id = search_documents.book_id
        and (source.status = 'published' or current_user = 'dibacheh_test_admin')
    )
  );

drop policy if exists candidate_fields_search_visibility
  on dibacheh_search_prototype.search_candidate_fields;
create policy candidate_fields_search_visibility
  on dibacheh_search_prototype.search_candidate_fields
  for select
  using (
    exists (
      select 1
      from dibacheh_search_prototype.source_books source
      where source.id = search_candidate_fields.book_id
        and (source.status = 'published' or current_user = 'dibacheh_test_admin')
    )
  );

drop policy if exists candidate_tokens_search_visibility
  on dibacheh_search_prototype.search_candidate_tokens;
create policy candidate_tokens_search_visibility
  on dibacheh_search_prototype.search_candidate_tokens
  for select
  using (
    exists (
      select 1
      from dibacheh_search_prototype.source_books source
      where source.id = search_candidate_tokens.book_id
        and (source.status = 'published' or current_user = 'dibacheh_test_admin')
    )
  );

create or replace function dibacheh_search_prototype.search_books(
  p_query text default '',
  p_limit integer default 24,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, dibacheh_search_prototype, extensions, pg_temp
as $search_rpc$
declare
  v_query text := dibacheh_search_prototype.normalize_fa(coalesce(p_query, ''));
  v_query_hash text;
  v_cursor jsonb;
  v_cursor_envelope jsonb;
  v_cursor_payload_text text;
  v_cursor_payload_b64 text;
  v_cursor_signature text;
  v_cursor_secret bytea;
  v_cursor_id bigint;
  v_cursor_score numeric;
  v_cursor_title text;
  v_items jsonb := '[]'::jsonb;
  v_next_cursor text := null;
  v_has_more boolean := false;
  v_last record;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'p_limit must be between 1 and 50'
      using errcode = '22023';
  end if;
  if char_length(coalesce(p_query, '')) > 200 then
    raise exception 'p_query must not exceed 200 characters'
      using errcode = '22023';
  end if;

  v_query_hash := md5(v_query);

  if p_cursor is not null then
    begin
      v_cursor_envelope := convert_from(decode(p_cursor, 'base64'), 'UTF8')::jsonb;
      v_cursor_payload_b64 := v_cursor_envelope->>'p';
      v_cursor_signature := v_cursor_envelope->>'s';

      if coalesce(v_cursor_payload_b64, '') = ''
         or coalesce(v_cursor_signature, '') !~ '^[0-9a-f]{64}$'
      then
        raise exception 'Cursor envelope is incomplete';
      end if;

      v_cursor_payload_text := convert_from(decode(v_cursor_payload_b64, 'base64'), 'UTF8');
      select secret into strict v_cursor_secret
      from dibacheh_search_prototype.cursor_signing_secrets
      where singleton = true;

      if encode(extensions.hmac(convert_to(v_cursor_payload_text, 'UTF8'), v_cursor_secret, 'sha256'), 'hex')
           <> v_cursor_signature
      then
        raise exception 'Cursor signature is invalid';
      end if;

      v_cursor := v_cursor_payload_text::jsonb;
      -- Explicitly require every field. Avoid SQL three-valued NULL logic.
      if coalesce(v_cursor->>'v', '') <> '1'
         or coalesce(v_cursor->>'query_hash', '') <> v_query_hash
         or coalesce(v_cursor->>'id', '') !~ '^[0-9]+$'
      then
        raise exception 'Cursor payload is incomplete or belongs to another query';
      end if;
      v_cursor_id := (v_cursor->>'id')::bigint;

      if v_query <> '' then
        if coalesce(v_cursor->>'score','') !~ '^-?[0-9]+(\.[0-9]+)?$'
           or not (v_cursor ? 'title')
           or jsonb_typeof(v_cursor->'title') <> 'string'
        then
          raise exception 'Cursor ranking position is incomplete';
        end if;
        v_cursor_score := (v_cursor->>'score')::numeric;
        v_cursor_title := v_cursor->>'title';
      end if;
    exception when others then
      raise exception 'Invalid search cursor'
        using errcode = '22023';
    end;
  end if;

  with candidate_ids as (
    select candidate.book_id
    from dibacheh_search_prototype.candidate_book_ids(v_query) candidate
  ),
  ranked as (
    select
      source.id as book_id,
      source.book_data,
      case
        when v_query = '' then 1::numeric
        else dibacheh_search_prototype.search_score(v_query, document.search_fields)
      end as score,
      coalesce(source.book_data->>'title','') as title
    from candidate_ids candidate
    join dibacheh_search_prototype.source_books source
      on source.id = candidate.book_id
     and source.status = 'published'
    left join dibacheh_search_prototype.search_documents document
      on document.book_id = source.id
    where v_query = '' or (
      document.book_id is not null
      and dibacheh_search_prototype.search_score(v_query, document.search_fields) > 0
    )
  ),
  after_cursor as (
    select *
    from ranked
    where p_cursor is null
      or (
        v_query = ''
        and book_id > v_cursor_id
      )
      or (
        v_query <> ''
        and (
          score < v_cursor_score
          or (
            score = v_cursor_score
            and (
              title collate dibacheh_search_prototype.fa_search
                > v_cursor_title collate dibacheh_search_prototype.fa_search
              or (
                title collate dibacheh_search_prototype.fa_search
                  = v_cursor_title collate dibacheh_search_prototype.fa_search
                and book_id > v_cursor_id
              )
            )
          )
        )
      )
  ),
  ordered as (
    select
      *,
      row_number() over (
        order by
          case when v_query = '' then null else score end desc nulls last,
          case when v_query = '' then null else title end
            collate dibacheh_search_prototype.fa_search asc nulls last,
          book_id asc
      ) as page_order
    from after_cursor
  ),
  page as (
    select *
    from ordered
    order by page_order
    limit p_limit + 1
  ),
  page_stats as (
    select count(*) > p_limit as has_more from page
  ),
  visible_page as (
    select *
    from page
    where page_order <= p_limit
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', book_id,
          'title', title,
          'author', coalesce(book_data->>'author',''),
          'category', coalesce(book_data->>'category',''),
          'tags', case
            when jsonb_typeof(book_data->'tags') = 'array'
              then book_data->'tags'
            else '[]'::jsonb
          end,
          'summary_excerpt', left(coalesce(book_data->>'summary',''), 220),
          'original_title', nullif(book_data->>'originalTitle','')
        )
        order by page_order
      ),
      '[]'::jsonb
    ),
    (select has_more from page_stats),
    (
      select jsonb_build_object(
        'v', 1,
        'query_hash', v_query_hash,
        'id', book_id::text,
        'score', score::text,
        'title', title
      )
      from visible_page
      order by page_order desc
      limit 1
    )
  into v_items, v_has_more, v_cursor
  from visible_page;

  if v_has_more and v_cursor is not null then
    v_cursor_payload_text := v_cursor::text;
    select secret into strict v_cursor_secret
    from dibacheh_search_prototype.cursor_signing_secrets
    where singleton = true;
    v_next_cursor := encode(
      convert_to(
        jsonb_build_object(
          'p', encode(convert_to(v_cursor_payload_text, 'UTF8'), 'base64'),
          's', encode(extensions.hmac(convert_to(v_cursor_payload_text, 'UTF8'), v_cursor_secret, 'sha256'), 'hex')
        )::text,
        'UTF8'
      ),
      'base64'
    );
  end if;

  return jsonb_build_object(
    'items', v_items,
    'next_cursor', v_next_cursor,
    'has_more', v_has_more,
    'query', v_query
  );
end;
$search_rpc$;

revoke all on function dibacheh_search_prototype.search_books(text, integer, text) from public;
revoke all on dibacheh_search_prototype.cursor_signing_secrets from anon, authenticated, public;
grant usage on schema dibacheh_search_prototype to anon, authenticated, dibacheh_test_admin;
grant usage on schema extensions to anon, authenticated, dibacheh_test_admin;
grant select on
  dibacheh_search_prototype.source_books,
  dibacheh_search_prototype.search_documents,
  dibacheh_search_prototype.search_candidate_fields,
  dibacheh_search_prototype.search_candidate_tokens
to anon, authenticated, dibacheh_test_admin;
grant execute on function dibacheh_search_prototype.normalize_fa(text)
  to anon, authenticated, dibacheh_test_admin;
grant execute on function dibacheh_search_prototype.search_score(text, jsonb)
  to anon, authenticated, dibacheh_test_admin;
grant execute on function dibacheh_search_prototype.candidate_book_ids(text)
  to anon, authenticated, dibacheh_test_admin;
grant execute on function dibacheh_search_prototype.search_books(text, integer, text)
  to anon, authenticated, dibacheh_test_admin;
