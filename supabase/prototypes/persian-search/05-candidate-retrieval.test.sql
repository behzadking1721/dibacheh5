-- Candidate recall tests against the fixed production-derived catalog snapshot.
-- Disposable PostgreSQL 17 CI only. NEVER run in Supabase Production.

create temporary table dibacheh_real_catalog(data jsonb);
\copy dibacheh_real_catalog(data) from 'supabase/prototypes/persian-search/catalog-snapshot.csv' with (format csv)

create temporary table dibacheh_expected_results(data jsonb);
\copy dibacheh_expected_results(data) from 'supabase/prototypes/persian-search/expected-catalog-results.csv' with (format csv)

-- Reset the prior trigger-stage fixtures, then load the real catalog snapshot.
truncate table
  dibacheh_search_prototype.search_candidate_terms,
  dibacheh_search_prototype.search_documents,
  dibacheh_search_prototype.source_book_chapters,
  dibacheh_search_prototype.source_books;

insert into dibacheh_search_prototype.source_books(id,status,book_data)
select
  (data->>'id')::bigint,
  'published',
  data - 'chapters'
from dibacheh_real_catalog;

insert into dibacheh_search_prototype.source_book_chapters
  (id,book_id,chapter_number,title,content)
select
  ((book.data->>'id')::bigint * 1000 + chapter.ordinality)::bigint,
  (book.data->>'id')::bigint,
  chapter.ordinality::integer,
  coalesce(chapter.value->>'title',''),
  coalesce(chapter.value->>'content','')
from dibacheh_real_catalog book
cross join lateral jsonb_array_elements(book.data->'chapters')
  with ordinality as chapter(value, ordinality);

do $$
declare
  v_case jsonb;
  v_query text;
  v_expected_ids bigint[];
  v_candidate_ids bigint[];
  v_missing_ids bigint[];
  v_candidate_count integer;
  v_expected_count integer;
  v_total_candidates bigint := 0;
  v_total_expected bigint := 0;
begin
  if (select count(*) from dibacheh_search_prototype.search_documents) <> 20 then
    raise exception 'Expected 20 search documents after snapshot backfill';
  end if;

  if (select count(*) from dibacheh_search_prototype.search_candidate_terms) = 0 then
    raise exception 'Candidate term index table was not populated';
  end if;

  for v_case in
    select jsonb_array_elements(data->'rankings')
    from dibacheh_expected_results
  loop
    v_query := v_case->>'query';

    select coalesce(array_agg((value #>> '{}')::bigint order by (value #>> '{}')::bigint), '{}'::bigint[])
      into v_expected_ids
    from jsonb_array_elements(v_case->'bookIds');

    select coalesce(array_agg(book_id order by book_id), '{}'::bigint[])
      into v_candidate_ids
    from dibacheh_search_prototype.candidate_book_ids(v_query);

    select coalesce(array_agg(expected_id order by expected_id), '{}'::bigint[])
      into v_missing_ids
    from unnest(v_expected_ids) as expected(expected_id)
    where not (expected_id = any(v_candidate_ids));

    if cardinality(v_missing_ids) > 0 then
      raise exception 'Candidate recall false negative for query "%": missing book IDs %',
        v_query, v_missing_ids;
    end if;

    v_candidate_count := cardinality(v_candidate_ids);
    v_expected_count := cardinality(v_expected_ids);
    v_total_candidates := v_total_candidates + v_candidate_count;
    v_total_expected := v_total_expected + v_expected_count;
  end loop;

  raise notice 'Candidate recall passed: expected matches %, candidate hits %, candidate inflation %',
    v_total_expected,
    v_total_candidates,
    case when v_total_expected = 0 then 0
      else round(v_total_candidates::numeric / v_total_expected, 3) end;
end;
$$;

-- Verify candidate index definitions and operator-class availability.
do $$
begin
  if not exists (
    select 1 from pg_indexes
    where schemaname='dibacheh_search_prototype'
      and indexname='search_candidate_terms_token_trgm'
  ) then
    raise exception 'Token trigram GIN index is missing';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname='dibacheh_search_prototype'
      and indexname='search_candidate_terms_normalized_trgm'
  ) then
    raise exception 'Normalized-field trigram GIN index is missing';
  end if;
end;
$$;

-- The test dataset is small, so disable sequential scans only to verify that
-- PostgreSQL can plan the trigram operator through the intended GIN index.
set enable_seqscan = off;
explain (analyze, buffers, costs off)
select book_id
from dibacheh_search_prototype.search_candidate_terms
where token OPERATOR(extensions.%) 'اتمیی';
reset enable_seqscan;

select
  (select count(*) from dibacheh_search_prototype.source_books where status='published') as published_books,
  (select count(*) from dibacheh_search_prototype.search_candidate_terms) as indexed_term_rows,
  (select count(distinct book_id) from dibacheh_search_prototype.search_candidate_terms) as indexed_books;
