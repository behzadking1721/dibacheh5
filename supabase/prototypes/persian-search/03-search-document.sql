-- Derived search-document prototype.
-- This file runs only against the disposable PostgreSQL 17 CI service.
-- NEVER execute it in Supabase Production.

create schema if not exists dibacheh_search_prototype;
revoke all on schema dibacheh_search_prototype from public;

create or replace function dibacheh_search_prototype.build_search_fields(p_book jsonb)
returns jsonb
language sql
immutable
parallel safe
as $$
  select coalesce(jsonb_agg(field_value order by field_order), '[]'::jsonb)
  from (
    select 1 as field_order,
      jsonb_build_object('field','title','text',coalesce(p_book->>'title',''),'weight',12) as field_value
    union all select 2, jsonb_build_object('field','author','text',coalesce(p_book->>'author',''),'weight',9)
    union all select 3, jsonb_build_object('field','category','text',coalesce(p_book->>'category',''),'weight',7)
    union all select 4, jsonb_build_object('field','summary','text',coalesce(p_book->>'summary',''),'weight',4)
    union all select 5, jsonb_build_object('field','originalTitle','text',coalesce(p_book->>'originalTitle',''),'weight',8)
    union all select 6, jsonb_build_object('field','mainIdea','text',coalesce(p_book->>'mainIdea',''),'weight',3)
    union all select 7, jsonb_build_object('field','suitableFor','text',coalesce(p_book->>'suitableFor',''),'weight',2)
    union all
    select 100 + tag.ordinality::integer,
      jsonb_build_object('field','tag','text',tag.value,'weight',7)
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_book->'tags')='array' then p_book->'tags' else '[]'::jsonb end
    ) with ordinality as tag(value, ordinality)
    union all
    select 200 + point.ordinality::integer,
      jsonb_build_object('field','keyPoint','text',point.value,'weight',3)
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_book->'keyPoints')='array' then p_book->'keyPoints' else '[]'::jsonb end
    ) with ordinality as point(value, ordinality)
    union all
    select 300 + action.ordinality::integer,
      jsonb_build_object('field','practicalAction','text',action.value,'weight',2)
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_book->'practicalActions')='array' then p_book->'practicalActions' else '[]'::jsonb end
    ) with ordinality as action(value, ordinality)
    union all
    select 400 + chapter.ordinality::integer * 2,
      jsonb_build_object('field','chapterTitle','text',coalesce(chapter.value->>'title',''),'weight',3)
    from jsonb_array_elements(
      case when jsonb_typeof(p_book->'chapters')='array' then p_book->'chapters' else '[]'::jsonb end
    ) with ordinality as chapter(value, ordinality)
    union all
    select 401 + chapter.ordinality::integer * 2,
      jsonb_build_object('field','chapterContent','text',coalesce(chapter.value->>'content',''),'weight',1)
    from jsonb_array_elements(
      case when jsonb_typeof(p_book->'chapters')='array' then p_book->'chapters' else '[]'::jsonb end
    ) with ordinality as chapter(value, ordinality)
  ) as ordered_fields;
$$;

create table if not exists dibacheh_search_prototype.search_documents (
  book_id bigint primary key,
  search_fields jsonb not null,
  field_count integer generated always as (jsonb_array_length(search_fields)) stored,
  source_fingerprint text not null,
  indexed_at timestamptz not null default clock_timestamp(),
  constraint search_documents_fields_are_array check (jsonb_typeof(search_fields) = 'array'),
  constraint search_documents_fingerprint_not_empty check (length(source_fingerprint) = 32)
);

-- Idempotent refresh primitive for the later trigger stage.
-- Returns true only when a new or changed source document was stored.
create or replace function dibacheh_search_prototype.upsert_search_document(p_book jsonb)
returns boolean
language plpgsql
volatile
as $$
declare
  v_changed boolean := false;
  v_book_id bigint;
  v_fields jsonb;
  v_fingerprint text;
begin
  v_book_id := (p_book->>'id')::bigint;
  if v_book_id is null then
    raise exception 'Search document source must contain a numeric book id';
  end if;

  v_fields := dibacheh_search_prototype.build_search_fields(p_book);
  v_fingerprint := md5(p_book::text);

  insert into dibacheh_search_prototype.search_documents
    (book_id, search_fields, source_fingerprint)
  values
    (v_book_id, v_fields, v_fingerprint)
  on conflict (book_id) do update
    set search_fields = excluded.search_fields,
        source_fingerprint = excluded.source_fingerprint,
        indexed_at = clock_timestamp()
    where dibacheh_search_prototype.search_documents.source_fingerprint
      is distinct from excluded.source_fingerprint
  returning true into v_changed;

  return coalesce(v_changed, false);
end;
$$;
