-- Transactional source-to-search-document synchronization prototype.
-- This file is executed only by the disposable PostgreSQL 17 CI service.
-- NEVER run this file in Supabase Production.

create table dibacheh_search_prototype.source_books (
  id bigint primary key,
  status text not null default 'draft' check (status in ('draft','published')),
  book_data jsonb not null check (jsonb_typeof(book_data)='object')
);

create table dibacheh_search_prototype.source_book_chapters (
  id bigint primary key,
  book_id bigint not null references dibacheh_search_prototype.source_books(id) on delete cascade,
  chapter_number integer not null,
  title text not null,
  content text not null default ''
);

-- Rebuild exactly one derived document from its current source rows.
-- Documents are retained for drafts too; the future search RPC must filter
-- source_books.status='published'. This keeps indexing independent of visibility.
create or replace function dibacheh_search_prototype.refresh_source_book(p_book_id bigint)
returns boolean
language plpgsql
volatile
as $$
declare
  v_book_data jsonb;
  v_chapters jsonb;
  v_document jsonb;
begin
  select book_data into v_book_data
  from dibacheh_search_prototype.source_books
  where id = p_book_id;

  if not found then
    delete from dibacheh_search_prototype.search_documents where book_id = p_book_id;
    return false;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('title', title, 'content', content)
      order by chapter_number, id
    ),
    '[]'::jsonb
  )
  into v_chapters
  from dibacheh_search_prototype.source_book_chapters
  where book_id = p_book_id;

  v_document := v_book_data || jsonb_build_object(
    'id', p_book_id,
    'chapters', v_chapters
  );

  return dibacheh_search_prototype.upsert_search_document(v_document);
end;
$$;

create or replace function dibacheh_search_prototype.on_source_book_insert()
returns trigger
language plpgsql
as $$
begin
  perform dibacheh_search_prototype.refresh_source_book(new.id);
  return new;
end;
$$;

create or replace function dibacheh_search_prototype.on_source_book_update()
returns trigger
language plpgsql
as $$
begin
  perform dibacheh_search_prototype.refresh_source_book(new.id);
  return new;
end;
$$;

create or replace function dibacheh_search_prototype.on_source_book_delete()
returns trigger
language plpgsql
as $$
begin
  delete from dibacheh_search_prototype.search_documents where book_id = old.id;
  return old;
end;
$$;

create or replace function dibacheh_search_prototype.on_source_chapter_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    perform dibacheh_search_prototype.refresh_source_book(new.book_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform dibacheh_search_prototype.refresh_source_book(old.book_id);
    return old;
  else
    if old.book_id is distinct from new.book_id then
      perform dibacheh_search_prototype.refresh_source_book(old.book_id);
      perform dibacheh_search_prototype.refresh_source_book(new.book_id);
    else
      perform dibacheh_search_prototype.refresh_source_book(new.book_id);
    end if;
    return new;
  end if;
end;
$$;

create trigger source_books_search_insert
after insert on dibacheh_search_prototype.source_books
for each row execute function dibacheh_search_prototype.on_source_book_insert();

create trigger source_books_search_update
after update of book_data on dibacheh_search_prototype.source_books
for each row
when (old.book_data is distinct from new.book_data)
execute function dibacheh_search_prototype.on_source_book_update();

create trigger source_books_search_delete
after delete on dibacheh_search_prototype.source_books
for each row execute function dibacheh_search_prototype.on_source_book_delete();

create trigger source_book_chapters_search_change
after insert or update or delete on dibacheh_search_prototype.source_book_chapters
for each row execute function dibacheh_search_prototype.on_source_chapter_change();
