-- Real published-catalog parity test.
-- Run only in the disposable PostgreSQL 17 CI service, never in Supabase Production.

create temporary table dibacheh_real_catalog(data jsonb);
\copy dibacheh_real_catalog(data) from 'supabase/prototypes/persian-search/catalog-snapshot.csv' with (format csv)

create temporary table dibacheh_expected_results(data jsonb);
\copy dibacheh_expected_results(data) from 'supabase/prototypes/persian-search/expected-catalog-results.csv' with (format csv)

create temporary table dibacheh_actual_scores (
  query text not null,
  book_id bigint not null,
  score numeric not null,
  primary key (query, book_id)
);

do $$
declare
  v_book jsonb;
  v_case jsonb;
  v_query text;
  v_book_id bigint;
  v_fields jsonb;
  v_score numeric;
  v_expected numeric;
  v_debug jsonb;
  v_expected_ids bigint[];
  v_ranked_ids bigint[];
  v_actual_ids bigint[];
  v_previous_score numeric;
  v_next_score numeric;
  v_index integer;
begin
  if (select count(*) from dibacheh_real_catalog) <> 20 then
    raise exception 'Expected 20 production catalog books';
  end if;

  if (select sum(jsonb_array_length(data->'chapters')) from dibacheh_real_catalog) <> 120 then
    raise exception 'Expected 120 production catalog chapters';
  end if;

  for v_case in
    select jsonb_array_elements(data->'scores')
    from dibacheh_expected_results
  loop
    v_query := v_case->>'query';
    v_book_id := (v_case->>'bookId')::bigint;

    select data into v_book
    from dibacheh_real_catalog
    where (data->>'id')::bigint = v_book_id;

    if v_book is null then
      raise exception 'Catalog snapshot is missing book id %', v_book_id;
    end if;

    select jsonb_agg(field_value) into v_fields
    from (
      select jsonb_build_object('field','title','text',coalesce(v_book->>'title',''),'weight',12) as field_value
      union all select jsonb_build_object('field','author','text',coalesce(v_book->>'author',''),'weight',9)
      union all select jsonb_build_object('field','category','text',coalesce(v_book->>'category',''),'weight',7)
      union all select jsonb_build_object('field','summary','text',coalesce(v_book->>'summary',''),'weight',4)
      union all select jsonb_build_object('field','originalTitle','text',coalesce(v_book->>'originalTitle',''),'weight',8)
      union all select jsonb_build_object('field','mainIdea','text',coalesce(v_book->>'mainIdea',''),'weight',3)
      union all select jsonb_build_object('field','suitableFor','text',coalesce(v_book->>'suitableFor',''),'weight',2)
      union all
      select jsonb_build_object('field','tag','text',value,'weight',7)
      from jsonb_array_elements_text(case when jsonb_typeof(v_book->'tags')='array' then v_book->'tags' else '[]'::jsonb end)
      union all
      select jsonb_build_object('field','keyPoint','text',value,'weight',3)
      from jsonb_array_elements_text(case when jsonb_typeof(v_book->'keyPoints')='array' then v_book->'keyPoints' else '[]'::jsonb end)
      union all
      select jsonb_build_object('field','practicalAction','text',value,'weight',2)
      from jsonb_array_elements_text(case when jsonb_typeof(v_book->'practicalActions')='array' then v_book->'practicalActions' else '[]'::jsonb end)
      union all
      select jsonb_build_object('field','chapterTitle','text',chapter->>'title','weight',3)
      from jsonb_array_elements(case when jsonb_typeof(v_book->'chapters')='array' then v_book->'chapters' else '[]'::jsonb end) as chapters(chapter)
      union all
      select jsonb_build_object('field','chapterContent','text',chapter->>'content','weight',1)
      from jsonb_array_elements(case when jsonb_typeof(v_book->'chapters')='array' then v_book->'chapters' else '[]'::jsonb end) as chapters(chapter)
    ) as fields;

    v_score := dibacheh_search_prototype.search_score(v_query, v_fields);
    v_expected := (v_case->>'score')::numeric;

    if abs(v_score - v_expected) > 0.000001 then
      select jsonb_agg(jsonb_build_object(
        'field', field->>'field',
        'weight', (field->>'weight')::numeric,
        'text_excerpt', left(field->>'text', 120),
        'score_for_کار', dibacheh_search_prototype.word_score('کار', field->>'text', (field->>'weight')::numeric),
        'score_for_عمیق', dibacheh_search_prototype.word_score('عمیق', field->>'text', (field->>'weight')::numeric)
      ) order by dibacheh_search_prototype.word_score('کار', field->>'text', (field->>'weight')::numeric) desc)
      into v_debug
      from jsonb_array_elements(v_fields) as fields(field)
      where dibacheh_search_prototype.word_score('کار', field->>'text', (field->>'weight')::numeric) > 0
         or dibacheh_search_prototype.word_score('عمیق', field->>'text', (field->>'weight')::numeric) > 0;

      raise exception 'Real catalog parity mismatch for query "%" book %: TypeScript %, PostgreSQL %. SQL field diagnostics: %',
        v_query, v_book_id, v_expected, v_score, v_debug;
    end if;

    insert into dibacheh_actual_scores(query, book_id, score)
    values (v_query, v_book_id, v_score);
  end loop;

  -- Verify that the exact matched ID set is the same as TypeScript searchBooks.
  for v_case in
    select jsonb_array_elements(data->'rankings')
    from dibacheh_expected_results
  loop
    v_query := v_case->>'query';

    select coalesce(array_agg((value #>> '{}')::bigint order by (value #>> '{}')::bigint), '{}'::bigint[])
      into v_expected_ids
    from jsonb_array_elements(v_case->'bookIds');

    select coalesce(array_agg((value #>> '{}')::bigint order by ordinality), '{}'::bigint[])
      into v_ranked_ids
    from jsonb_array_elements(v_case->'bookIds') with ordinality as ids(value, ordinality);

    select coalesce(array_agg(book_id order by book_id), '{}'::bigint[])
      into v_actual_ids
    from dibacheh_actual_scores
    where query = v_query and score > 0;

    if v_expected_ids <> v_actual_ids then
      raise exception 'Matched book IDs differ for query "%": TypeScript %, PostgreSQL %',
        v_query, v_expected_ids, v_actual_ids;
    end if;

    -- Verify descending relevance order. Locale-specific tie-breaks remain the
    -- TypeScript contract and are not yet implemented by the SQL RPC.
    for v_index in 1..greatest(coalesce(array_length(v_ranked_ids,1),0)-1,0) loop
      select score into v_previous_score
      from dibacheh_actual_scores
      where query=v_query and book_id=v_ranked_ids[v_index];

      select score into v_next_score
      from dibacheh_actual_scores
      where query=v_query and book_id=v_ranked_ids[v_index+1];

      if v_previous_score < v_next_score then
        raise exception 'Ranking order mismatch for query "%": book % scored % before book % scored %',
          v_query, v_ranked_ids[v_index], v_previous_score,
          v_ranked_ids[v_index+1], v_next_score;
      end if;
    end loop;
  end loop;
end;
$$;

select 'Real catalog TypeScript/PostgreSQL parity passed' as result;
