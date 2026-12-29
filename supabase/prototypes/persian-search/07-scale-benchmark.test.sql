-- Synthetic 10k-book scale and pagination benchmark.
-- Disposable PostgreSQL 17 CI only. NEVER run in Supabase Production.
-- This measures correctness and records timings; it deliberately avoids
-- brittle wall-clock pass/fail thresholds on shared GitHub runners.

\timing on

-- Capture the real published-catalog baseline; do not assume a fixed fixture count.
create temporary table scale_baseline_counts as
select count(*)::integer as published_book_count
from dibacheh_search_prototype.source_books
where status = 'published';

-- Bulk seed 10,000 published books with two chapter bodies each. Disable
-- row triggers during fixture creation, then rebuild derived documents/indexes.
alter table dibacheh_search_prototype.source_books
  disable trigger source_books_search_insert;
alter table dibacheh_search_prototype.source_book_chapters
  disable trigger source_book_chapters_search_change;
alter table dibacheh_search_prototype.search_documents
  disable trigger search_documents_candidate_sync;

insert into dibacheh_search_prototype.source_books(id,status,book_data)
select
  200000 + n,
  'published',
  jsonb_build_object(
    'title','dibachehscaleprobe پروژه شماره ' || n,
    'author','نویسنده مقیاس آزمایشی',
    'category','فناوری',
    'tags',jsonb_build_array('مقیاس‌پذیری','پروژه','آزمایش'),
    'summary',case when n = 10000 then 'نشانگر qzxvuniquetarget987654321 برای آزمون انتخابی.' else 'مفهوم ویژه scaleprobe' || n || ' برای آزمون جست‌وجوی ده هزار کتاب.' end || ' این متن نماینده خلاصه کتاب است.',
    'originalTitle','Scale Probe ' || n,
    'mainIdea','آزمون بار کاتالوگ',
    'suitableFor','آزمون خودکار',
    'keyPoints',jsonb_build_array('نکته مقیاس ' || n,'جست‌وجوی فارسی'),
    'practicalActions',jsonb_build_array('اندازه‌گیری زمان پاسخ')
  )
from generate_series(1,10000) as series(n);

insert into dibacheh_search_prototype.source_book_chapters
  (id,book_id,chapter_number,title,content)
select
  3000000 + n * 10 + chapter_number,
  200000 + n,
  chapter_number,
  'فصل ' || chapter_number || ' scaleprobe' || n,
  'محتوای آزمایشی فصل برای کتاب شماره ' || n || ' شامل داده‌های قابل جست‌وجو و شبیه‌سازی بار کاتالوگ.'
from generate_series(1,10000) as books(n)
cross join generate_series(1,2) as chapters(chapter_number);

-- Rebuild the search document once per synthetic book, then build candidate
-- rows after the bulk insert to avoid repeated delete/reinsert trigger work.
select dibacheh_search_prototype.refresh_source_book(id)
from dibacheh_search_prototype.source_books
where id between 200001 and 210000;

alter table dibacheh_search_prototype.search_documents
  enable trigger search_documents_candidate_sync;
select dibacheh_search_prototype.refresh_candidate_terms(book_id)
from dibacheh_search_prototype.search_documents
where book_id between 200001 and 210000;

alter table dibacheh_search_prototype.source_books
  enable trigger source_books_search_insert;
alter table dibacheh_search_prototype.source_book_chapters
  enable trigger source_book_chapters_search_change;

analyze dibacheh_search_prototype.source_books;
analyze dibacheh_search_prototype.source_book_chapters;
analyze dibacheh_search_prototype.search_documents;
analyze dibacheh_search_prototype.search_candidate_fields;
analyze dibacheh_search_prototype.search_candidate_tokens;

-- Verify the synthetic population and derived index coverage.
do $$
begin
  if (select count(*) from dibacheh_search_prototype.source_books
      where id between 200001 and 210000 and status='published') <> 10000 then
    raise exception 'Scale fixture must contain exactly 10,000 published books';
  end if;
  if (select count(*) from dibacheh_search_prototype.source_book_chapters
      where book_id between 200001 and 210000) <> 20000 then
    raise exception 'Scale fixture must contain exactly 20,000 chapters';
  end if;
  if (select count(*) from dibacheh_search_prototype.search_documents
      where book_id between 200001 and 210000) <> 10000 then
    raise exception 'Scale fixture is missing derived search documents';
  end if;
  if (select count(distinct book_id) from dibacheh_search_prototype.search_candidate_fields
      where book_id between 200001 and 210000) <> 10000 then
    raise exception 'Scale fixture is missing candidate field rows';
  end if;
end;
$$;

-- A rare exact token must retrieve exactly its owning synthetic book.
do $$
declare
  v_ids bigint[];
  v_page jsonb;
begin
  select coalesce(array_agg(book_id order by book_id), '{}'::bigint[])
    into v_ids
  from dibacheh_search_prototype.candidate_book_ids('qzxvuniquetarget987654321');

  -- Candidate retrieval is a superset by design; require recall, not exactness.
  if not (210000 = any(v_ids)) then
    raise exception 'Selective candidate lookup missed expected book 210000';
  end if;

  v_page := dibacheh_search_prototype.search_books('qzxvuniquetarget987654321', 10, null);
  if jsonb_array_length(v_page->'items') <> 1
     or (v_page->'items'->0->>'id')::bigint <> 210000 then
    raise exception 'Selective RPC lookup did not return the expected single book';
  end if;
end;
$$;

-- Ranking at 10k scale: verify the first relevance page is returned.
-- The RPC contract intentionally caps page size at 50.
do $$
declare
  v_page jsonb;
begin
  v_page := dibacheh_search_prototype.search_books(
    'dibachehscaleprobe پروژه',
    50,
    null
  );
  if jsonb_array_length(v_page->'items') <> 50
     or not coalesce((v_page->>'has_more')::boolean,false)
     or v_page->>'next_cursor' is null then
    raise exception '10k relevance search did not return a valid first 50-item page';
  end if;
end;
$$;

-- Traverse the complete published catalog using the maximum supported
-- page size and the cheap empty-query keyset path. Verify strict monotonic IDs
-- and total counts without storing all IDs in a large PL/pgSQL array.
do $$
declare
  v_page jsonb;
  v_cursor text := null;
  v_page_ids bigint[];
  v_page_id bigint;
  v_last_id bigint := null;
  v_page_count integer := 0;
  v_total integer := 0;
  v_synthetic integer := 0;
  v_baseline integer;
begin
  select published_book_count into v_baseline from pg_temp.scale_baseline_counts;

  loop
    v_page := dibacheh_search_prototype.search_books('', 50, v_cursor);

    select coalesce(array_agg((item->>'id')::bigint order by ordinality), '{}'::bigint[])
      into v_page_ids
    from jsonb_array_elements(v_page->'items') with ordinality as rows(item, ordinality);

    foreach v_page_id in array v_page_ids loop
      if v_last_id is not null and v_page_id <= v_last_id then
        raise exception 'Cursor pagination returned duplicate or out-of-order book ID %',v_page_id;
      end if;
      v_last_id := v_page_id;
      v_total := v_total + 1;
      if v_page_id between 200001 and 210000 then
        v_synthetic := v_synthetic + 1;
      end if;
    end loop;

    v_page_count := v_page_count + 1;
    v_cursor := v_page->>'next_cursor';

    if not coalesce((v_page->>'has_more')::boolean,false) then
      exit;
    end if;
    if v_cursor is null or v_page_count > 205 then
      raise exception 'Scale-test cursor pagination did not terminate safely';
    end if;
  end loop;

  if v_total <> v_baseline + 10000 or v_synthetic <> 10000 then
    raise exception 'Expected % published IDs including 10,000 synthetic; got total %, synthetic %',
      v_baseline + 10000, v_total, v_synthetic;
  end if;

  raise notice 'Scale pagination passed: % ordered published books across % pages (% synthetic; % baseline)',v_total,v_page_count,v_synthetic,v_baseline;
end;
$$;

-- Verify the selective token query can use the intended trigram GIN index.
set pg_trgm.similarity_threshold = '0.20';
explain (analyze, buffers, costs off)
select book_id
from dibacheh_search_prototype.search_candidate_tokens
where token OPERATOR(extensions.%) 'qzxvuniquetarget987654321';

-- Record row counts for the CI log; wall-clock timings above are informational.
select
  (select count(*) from dibacheh_search_prototype.source_books
    where id between 200001 and 210000) as synthetic_books,
  (select count(*) from dibacheh_search_prototype.source_book_chapters
    where book_id between 200001 and 210000) as synthetic_chapters,
  (select count(*) from dibacheh_search_prototype.search_candidate_fields
    where book_id between 200001 and 210000) as candidate_field_rows,
  (select count(*) from dibacheh_search_prototype.search_candidate_tokens
    where book_id between 200001 and 210000) as candidate_token_rows;
