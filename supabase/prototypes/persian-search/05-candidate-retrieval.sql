-- Candidate retrieval prototype for Persian search.
-- Disposable PostgreSQL 17 CI only. NEVER run in Supabase Production.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- One row per searchable field. Large chapter text is stored only once.
create table if not exists dibacheh_search_prototype.search_candidate_fields (
  field_id bigserial primary key,
  book_id bigint not null,
  field_order integer not null,
  field_name text not null,
  normalized_text text not null,
  compact_text text not null
);

-- One small row per token; this table is used only for fuzzy one-typo candidates.
create table if not exists dibacheh_search_prototype.search_candidate_tokens (
  term_id bigserial primary key,
  book_id bigint not null,
  field_order integer not null,
  field_name text not null,
  token text not null
);

create index if not exists search_candidate_fields_normalized_trgm
  on dibacheh_search_prototype.search_candidate_fields
  using gin (normalized_text extensions.gin_trgm_ops);

create index if not exists search_candidate_fields_compact_trgm
  on dibacheh_search_prototype.search_candidate_fields
  using gin (compact_text extensions.gin_trgm_ops);

create index if not exists search_candidate_tokens_token_trgm
  on dibacheh_search_prototype.search_candidate_tokens
  using gin (token extensions.gin_trgm_ops);

create index if not exists search_candidate_fields_book_idx
  on dibacheh_search_prototype.search_candidate_fields (book_id);

create index if not exists search_candidate_tokens_book_idx
  on dibacheh_search_prototype.search_candidate_tokens (book_id);

create or replace function dibacheh_search_prototype.refresh_candidate_terms(p_book_id bigint)
returns void
language plpgsql
volatile
set search_path = pg_catalog, dibacheh_search_prototype, extensions
as $$
begin
  delete from dibacheh_search_prototype.search_candidate_fields
  where book_id = p_book_id;
  delete from dibacheh_search_prototype.search_candidate_tokens
  where book_id = p_book_id;

  insert into dibacheh_search_prototype.search_candidate_fields
    (book_id, field_order, field_name, normalized_text, compact_text)
  select
    p_book_id,
    field.ordinality::integer,
    coalesce(field.value->>'field',''),
    normalized.normalized_text,
    replace(normalized.normalized_text, ' ', '')
  from dibacheh_search_prototype.search_documents document
  cross join lateral jsonb_array_elements(document.search_fields)
    with ordinality as field(value, ordinality)
  cross join lateral (
    select dibacheh_search_prototype.normalize_fa(field.value->>'text') as normalized_text
  ) normalized
  where document.book_id = p_book_id
    and normalized.normalized_text <> '';

  insert into dibacheh_search_prototype.search_candidate_tokens
    (book_id, field_order, field_name, token)
  select
    p_book_id,
    field.ordinality::integer,
    coalesce(field.value->>'field',''),
    tokens.token
  from dibacheh_search_prototype.search_documents document
  cross join lateral jsonb_array_elements(document.search_fields)
    with ordinality as field(value, ordinality)
  cross join lateral regexp_split_to_table(
    dibacheh_search_prototype.normalize_fa(field.value->>'text'),
    ' '
  ) as tokens(token)
  where document.book_id = p_book_id
    and tokens.token <> '';
end;
$$;

create or replace function dibacheh_search_prototype.on_search_document_candidate_change()
returns trigger
language plpgsql
set search_path = pg_catalog, dibacheh_search_prototype, extensions
as $$
begin
  if tg_op = 'DELETE' then
    delete from dibacheh_search_prototype.search_candidate_fields
    where book_id = old.book_id;
    delete from dibacheh_search_prototype.search_candidate_tokens
    where book_id = old.book_id;
    return old;
  end if;

  perform dibacheh_search_prototype.refresh_candidate_terms(new.book_id);
  return new;
end;
$$;

drop trigger if exists search_documents_candidate_sync
  on dibacheh_search_prototype.search_documents;

create trigger search_documents_candidate_sync
after insert or update of search_fields or delete
on dibacheh_search_prototype.search_documents
for each row
execute function dibacheh_search_prototype.on_search_document_candidate_change();

-- Candidate retrieval is deliberately a superset: exact scoring remains
-- search_score(), so false positives are safe and are removed after retrieval.
-- Every query word must have at least one candidate field/token for a book.
create or replace function dibacheh_search_prototype.candidate_book_ids(p_query text)
returns table(book_id bigint)
language sql
stable
set search_path = pg_catalog, dibacheh_search_prototype, extensions
set pg_trgm.similarity_threshold = '0.20'
as $$
  with query_words as (
    select distinct word
    from regexp_split_to_table(
      dibacheh_search_prototype.normalize_fa(p_query),
      ' '
    ) as words(word)
    where word <> ''
  ),
  word_count as (
    select count(*)::integer as total from query_words
  ),
  matches as (
    select query_words.word, candidate.book_id
    from query_words
    join dibacheh_search_prototype.search_candidate_fields candidate
      on candidate.normalized_text like '%' || query_words.word || '%'
      or candidate.compact_text like '%' || replace(query_words.word, ' ', '') || '%'
    join dibacheh_search_prototype.source_books source
      on source.id = candidate.book_id
     and source.status = 'published'
    group by query_words.word, candidate.book_id

    union

    select query_words.word, candidate.book_id
    from query_words
    join dibacheh_search_prototype.search_candidate_tokens candidate
      on char_length(query_words.word) >= 4
     and candidate.token OPERATOR(extensions.%) query_words.word
    join dibacheh_search_prototype.source_books source
      on source.id = candidate.book_id
     and source.status = 'published'
    group by query_words.word, candidate.book_id
  )
  select source.id as book_id
  from dibacheh_search_prototype.source_books source
  where source.status = 'published'
    and not exists (select 1 from query_words)

  union

  select matches.book_id
  from matches
  group by matches.book_id
  having count(distinct matches.word) = (select total from word_count)
  order by book_id;
$$;

revoke all on function dibacheh_search_prototype.candidate_book_ids(text) from public;

-- Existing documents are backfilled once after the candidate tables and trigger
-- are created. Subsequent document changes are maintained transactionally.
select dibacheh_search_prototype.refresh_candidate_terms(book_id)
from dibacheh_search_prototype.search_documents;
