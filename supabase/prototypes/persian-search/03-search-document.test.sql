-- Backfill and validate derived search documents using only the disposable CI database.
-- Never run this script in Supabase Production.

create temporary table dibacheh_document_catalog(data jsonb);
\copy dibacheh_document_catalog(data) from 'supabase/prototypes/persian-search/catalog-snapshot.csv' with (format csv)

create temporary table dibacheh_document_expected(data jsonb);
\copy dibacheh_document_expected(data) from 'supabase/prototypes/persian-search/expected-catalog-results.csv' with (format csv)

do $$
declare
  v_book jsonb;
  v_case jsonb;
  v_query text;
  v_book_id bigint;
  v_expected numeric;
  v_actual numeric;
  v_before_fingerprint text;
  v_after_fingerprint text;
  v_before_indexed_at timestamptz;
  v_after_indexed_at timestamptz;
  v_modified jsonb;
  v_changed boolean;
  v_comparisons integer := 0;
begin
  if (select count(*) from dibacheh_document_catalog) <> 20 then
    raise exception 'Expected 20 source books for derived-document backfill';
  end if;
  if (select count(*) from dibacheh_search_prototype.search_documents) <> 0 then
    raise exception 'Search document table must be empty before backfill';
  end if;

  for v_book in select data from dibacheh_document_catalog loop
    if not dibacheh_search_prototype.upsert_search_document(v_book) then
      raise exception 'Initial backfill did not insert book %', v_book->>'id';
    end if;
  end loop;

  if (select count(*) from dibacheh_search_prototype.search_documents) <> 20 then
    raise exception 'Backfill did not create exactly 20 search documents';
  end if;

  for v_case in
    select jsonb_array_elements(data->'scores') from dibacheh_document_expected
  loop
    v_query := v_case->>'query';
    v_book_id := (v_case->>'bookId')::bigint;
    v_expected := (v_case->>'score')::numeric;
    select dibacheh_search_prototype.search_score(v_query, search_fields)
      into v_actual
    from dibacheh_search_prototype.search_documents where book_id = v_book_id;
    if v_actual is null then
      raise exception 'Missing derived search document for book %', v_book_id;
    end if;
    if abs(v_actual - v_expected) > 0.000001 then
      raise exception 'Stored document parity mismatch for query "%" book %: TypeScript %, stored document %',
        v_query, v_book_id, v_expected, v_actual;
    end if;
    v_comparisons := v_comparisons + 1;
  end loop;

  select source_fingerprint, indexed_at into v_before_fingerprint, v_before_indexed_at
  from dibacheh_search_prototype.search_documents where book_id = 1;
  select data into v_book from dibacheh_document_catalog where (data->>'id')::bigint = 1;
  v_changed := dibacheh_search_prototype.upsert_search_document(v_book);
  select source_fingerprint, indexed_at into v_after_fingerprint, v_after_indexed_at
  from dibacheh_search_prototype.search_documents where book_id = 1;
  if v_changed or v_before_fingerprint <> v_after_fingerprint
     or v_before_indexed_at <> v_after_indexed_at then
    raise exception 'Idempotent refresh unexpectedly changed an unchanged document';
  end if;

  v_modified := jsonb_set(v_book, '{title}', to_jsonb((v_book->>'title') || ' نسخه آزمایشی'));
  v_changed := dibacheh_search_prototype.upsert_search_document(v_modified);
  select source_fingerprint into v_after_fingerprint
  from dibacheh_search_prototype.search_documents where book_id = 1;
  if not v_changed or v_after_fingerprint = v_before_fingerprint then
    raise exception 'Changed source did not refresh its derived document';
  end if;
  if not exists (
    select 1 from dibacheh_search_prototype.search_documents,
      jsonb_array_elements(search_fields) as fields(field)
    where book_id = 1 and field->>'field' = 'title'
      and field->>'text' = v_modified->>'title'
  ) then
    raise exception 'Updated title is missing from the derived document';
  end if;

  delete from dibacheh_search_prototype.search_documents where book_id = 1;
  if exists (select 1 from dibacheh_search_prototype.search_documents where book_id = 1) then
    raise exception 'Deleted source document was not removed';
  end if;
  if not dibacheh_search_prototype.upsert_search_document(v_book) then
    raise exception 'Original source document was not restored after delete test';
  end if;
  if (select count(*) from dibacheh_search_prototype.search_documents) <> 20 then
    raise exception 'Final search document count is not 20';
  end if;

  raise notice 'Derived search document parity passed: % score comparisons', v_comparisons;
end;
$$;

select count(*) as document_count,
  sum(field_count) as total_field_count,
  round(avg(field_count)::numeric, 2) as average_fields_per_book,
  max(field_count) as max_fields_per_book,
  sum(pg_column_size(search_fields)) as total_search_fields_bytes
from dibacheh_search_prototype.search_documents;
