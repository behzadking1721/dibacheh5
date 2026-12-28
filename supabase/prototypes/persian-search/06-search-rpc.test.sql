-- Create disposable role identities for the RLS test matrix.
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='dibacheh_test_admin') then create role dibacheh_test_admin nologin; end if;
end;
$$;

-- RPC, cursor, projection and role/RLS tests. Disposable PostgreSQL 17 only.

create temporary table dibacheh_rpc_expected(data jsonb);
\copy dibacheh_rpc_expected(data) from 'supabase/prototypes/persian-search/expected-catalog-results.csv' with (format csv)

-- Add a private draft with unique searchable text. Triggers must index it,
-- but public search must never return it.
insert into dibacheh_search_prototype.source_books(id,status,book_data)
values (
  99999,
  'draft',
  jsonb_build_object(
    'title','پیش‌نویس محرمانه دیباچه',
    'author','آزمایشی',
    'category','آزمایشی',
    'summary','متن محرمانه برای آزمون کنترل دسترسی',
    'tags',jsonb_build_array('مخفی')
  )
);

do $$
declare
  v_case jsonb;
  v_query text;
  v_expected_ids bigint[];
  v_actual_ids bigint[] := '{}'::bigint[];
  v_page jsonb;
  v_cursor text := null;
  v_page_ids bigint[];
  v_seen bigint[] := '{}'::bigint[];
  v_count integer;
  v_page_no integer;
  v_bad_cursor boolean := false;
  v_mismatch_cursor boolean := false;
  v_card jsonb;
  v_secret bytea;
  v_payload_text text;
  v_signed_cursor text;
  v_tampered_cursor text;
  v_cursor_envelope jsonb;
  v_tie_ids bigint[];
begin
  -- Compare the RPC's complete ordering with the TypeScript reference corpus.
  for v_case in
    select jsonb_array_elements(data->'rankings')
    from dibacheh_rpc_expected
  loop
    v_query := v_case->>'query';
    select coalesce(array_agg((value #>> '{}')::bigint order by ordinality), '{}'::bigint[])
      into v_expected_ids
    from jsonb_array_elements(v_case->'bookIds') with ordinality as ids(value, ordinality);

    v_actual_ids := '{}'::bigint[];
    v_cursor := null;
    v_page_no := 0;

    loop
      v_page := dibacheh_search_prototype.search_books(v_query, 4, v_cursor);
      select coalesce(array_agg((value->>'id')::bigint order by ordinality), '{}'::bigint[])
        into v_page_ids
      from jsonb_array_elements(v_page->'items') with ordinality as rows(value, ordinality);

      if cardinality(v_page_ids) <> cardinality(array(select distinct unnest(v_page_ids))) then
        raise exception 'Duplicate IDs inside page for query "%"', v_query;
      end if;
      if exists (select 1 from unnest(v_page_ids) id where id = any(v_seen)) then
        raise exception 'Duplicate ID across pages for query "%"', v_query;
      end if;

      v_seen := v_seen || v_page_ids;
      v_actual_ids := v_actual_ids || v_page_ids;
      v_cursor := v_page->>'next_cursor';
      v_page_no := v_page_no + 1;

      if coalesce((v_page->>'has_more')::boolean,false) then
        if v_cursor is null then raise exception 'Missing next_cursor for query "%"',v_query; end if;
      else
        exit;
      end if;
      if v_page_no > 20 then raise exception 'Pagination did not terminate for query "%"',v_query; end if;
    end loop;

    if v_actual_ids is distinct from v_expected_ids then
      raise exception 'RPC ranking mismatch for query "%". expected %, got %',
        v_query, v_expected_ids, v_actual_ids;
    end if;
    v_seen := '{}'::bigint[];
  end loop;

  -- Empty query must preserve the snapshot catalog order and still paginate.
  v_page := dibacheh_search_prototype.search_books('', 5, null);
  if jsonb_array_length(v_page->'items') <> 5 or not (v_page->>'has_more')::boolean then
    raise exception 'Empty-query first page is incorrect';
  end if;

  -- Cursor is query-bound and malformed/tampered input must fail closed.
  v_page := dibacheh_search_prototype.search_books('', 1, null);
  begin
    perform dibacheh_search_prototype.search_books('فلسفه', 2, v_page->>'next_cursor');
  exception when invalid_parameter_value then
    v_mismatch_cursor := true;
  end;
  if not v_mismatch_cursor then raise exception 'Cursor query mismatch was not rejected'; end if;

  begin
    perform dibacheh_search_prototype.search_books('عادات', 2, 'not-a-valid-cursor');
  exception when invalid_parameter_value then
    v_bad_cursor := true;
  end;
  if not v_bad_cursor then raise exception 'Malformed cursor was not rejected'; end if;

  -- A signed but incomplete payload must fail closed (including omitted version/hash).
  select secret into strict v_secret
  from dibacheh_search_prototype.cursor_signing_secrets
  where singleton = true;
  v_payload_text := jsonb_build_object('id','1')::text;
  v_signed_cursor := encode(convert_to(jsonb_build_object(
    'p', encode(convert_to(v_payload_text, 'UTF8'), 'base64'),
    's', encode(extensions.hmac(convert_to(v_payload_text, 'UTF8'), v_secret, 'sha256'), 'hex')
  )::text, 'UTF8'), 'base64');
  v_bad_cursor := false;
  begin
    perform dibacheh_search_prototype.search_books('', 2, v_signed_cursor);
  exception when invalid_parameter_value then
    v_bad_cursor := true;
  end;
  if not v_bad_cursor then raise exception 'Signed cursor with missing required fields was accepted'; end if;

  -- Altering a byte in the signature must invalidate the cursor.
  v_page := dibacheh_search_prototype.search_books('', 1, null);
  v_cursor_envelope := convert_from(decode(v_page->>'next_cursor', 'base64'), 'UTF8')::jsonb;
  v_cursor_envelope := jsonb_set(v_cursor_envelope, '{s}', to_jsonb(repeat('0', 64)), true);
  v_tampered_cursor := encode(convert_to(v_cursor_envelope::text, 'UTF8'), 'base64');
  v_bad_cursor := false;
  begin
    perform dibacheh_search_prototype.search_books('', 2, v_tampered_cursor);
  exception when invalid_parameter_value then
    v_bad_cursor := true;
  end;
  if not v_bad_cursor then raise exception 'Tampered cursor signature was accepted'; end if;

  -- Enforce the documented query boundary: 200 accepted, 201 rejected.
  perform dibacheh_search_prototype.search_books(repeat('ا', 200), 1, null);
  v_bad_cursor := false;
  begin
    perform dibacheh_search_prototype.search_books(repeat('ا', 201), 1, null);
  exception when invalid_parameter_value then
    v_bad_cursor := true;
  end;
  if not v_bad_cursor then raise exception '201-character query was accepted'; end if;

  -- Crafted equal-score fixtures make the Persian title tie-break observable.
  insert into dibacheh_search_prototype.source_books(id,status,book_data)
  values
    (90001,'published',jsonb_build_object('title','آزمون الف','author','','category','برابری','summary','','tags','[]'::jsonb)),
    (90002,'published',jsonb_build_object('title','آزمون ب','author','','category','برابری','summary','','tags','[]'::jsonb)),
    (90003,'published',jsonb_build_object('title','آزمون پ','author','','category','برابری','summary','','tags','[]'::jsonb));
  select array_agg((item->>'id')::bigint order by ordinality)
    into v_tie_ids
  from jsonb_array_elements(dibacheh_search_prototype.search_books('برابری', 10, null)->'items')
    with ordinality as rows(item, ordinality)
  where (item->>'id')::bigint between 90001 and 90003;
  if v_tie_ids is distinct from array[90001,90002,90003]::bigint[] then
    raise exception 'Persian equal-score title tie-break mismatch: %', v_tie_ids;
  end if;

  -- Enforce limit bounds.
  begin
    perform dibacheh_search_prototype.search_books('', 100, null);
    raise exception 'Oversized page limit was accepted';
  exception when invalid_parameter_value then
    null;
  end;

  -- The public card projection must not contain chapter body/full summary.
  v_page := dibacheh_search_prototype.search_books('عادات', 1, null);
  v_card := v_page->'items'->0;
  if v_card ? 'chapters' or v_card ? 'content' or v_card ? 'search_fields' then
    raise exception 'RPC leaked full chapter/search content';
  end if;
  if not (v_card ? 'summary_excerpt') then
    raise exception 'RPC card is missing summary excerpt';
  end if;
end;
$$;

-- Role tests: public and signed-in users see only published books; the admin
-- can inspect drafts through RLS, but the public search RPC remains published-only.
set role anon;
do $$
begin
  if (select count(*) from dibacheh_search_prototype.source_books where id=99999) <> 0 then
    raise exception 'anon can read a draft source row';
  end if;
  if (dibacheh_search_prototype.search_books('پیش‌نویس محرمانه', 10, null)->'items')::text
      like '%99999%' then
    raise exception 'anon search returned a draft';
  end if;
end;
$$;
reset role;

set role authenticated;
do $$
begin
  if (select count(*) from dibacheh_search_prototype.source_books where id=99999) <> 0 then
    raise exception 'authenticated can read a draft source row';
  end if;
  if (dibacheh_search_prototype.search_books('پیش‌نویس محرمانه', 10, null)->'items')::text
      like '%99999%' then
    raise exception 'authenticated search returned a draft';
  end if;
end;
$$;
reset role;

set role dibacheh_test_admin;
do $$
begin
  if (select count(*) from dibacheh_search_prototype.source_books where id=99999) <> 1 then
    raise exception 'admin cannot inspect a draft source row';
  end if;
  if (dibacheh_search_prototype.search_books('پیش‌نویس محرمانه', 10, null)->'items')::text
      like '%99999%' then
    raise exception 'admin public-search RPC unexpectedly returned a draft';
  end if;
end;
$$;
reset role;

select
  jsonb_array_length(dibacheh_search_prototype.search_books('', 24, null)->'items')
    as first_page_items,
  (dibacheh_search_prototype.search_books('', 24, null)->>'has_more')::boolean
    as has_more,
  (select count(*) from dibacheh_search_prototype.source_books where status='published')
    as published_books;
