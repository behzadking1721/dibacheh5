-- Trigger synchronization tests. Disposable PostgreSQL 17 only.
-- Never execute against Supabase Production.

truncate table dibacheh_search_prototype.search_documents;
truncate table dibacheh_search_prototype.source_book_chapters;
truncate table dibacheh_search_prototype.source_books;

do $$
declare
  v_doc jsonb;
  v_before_fingerprint text;
  v_after_fingerprint text;
  v_source_title text;
begin
  -- Book INSERT creates a document even when it is a draft.
  insert into dibacheh_search_prototype.source_books(id,status,book_data)
  values
    (901,'draft',jsonb_build_object(
      'title','کتاب آزمایشی یک','author','نویسنده یک','category','فناوری',
      'tags',jsonb_build_array('آزمایش'),'summary','خلاصه اولیه',
      'originalTitle','Prototype One','mainIdea','ایده اولیه',
      'suitableFor','همه','keyPoints',jsonb_build_array('نکته اول'),
      'practicalActions',jsonb_build_array('اقدام اول')
    )),
    (902,'published',jsonb_build_object(
      'title','کتاب آزمایشی دو','author','نویسنده دو','category','علم',
      'tags',jsonb_build_array(),'summary','خلاصه دوم',
      'originalTitle','Prototype Two','mainIdea','ایده دوم',
      'suitableFor','همه','keyPoints',jsonb_build_array(),
      'practicalActions',jsonb_build_array()
    ));

  if (select count(*) from dibacheh_search_prototype.search_documents
      where book_id in (901,902)) <> 2 then
    raise exception 'Book INSERT did not create both search documents';
  end if;

  -- Chapter INSERT contributes both title and content to its parent document.
  insert into dibacheh_search_prototype.source_book_chapters
    (id,book_id,chapter_number,title,content)
  values
    (9901,901,1,'عنوان فصل اول','متن فصل اول'),
    (9902,901,2,'عنوان فصل دوم','متن فصل دوم');

  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=901;
  if not exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='chapterContent' and field->>'text'='متن فصل اول'
  ) then
    raise exception 'Chapter INSERT did not refresh chapter content';
  end if;

  -- Repeated unchanged refresh must preserve fingerprint and timestamp.
  select source_fingerprint into v_before_fingerprint
  from dibacheh_search_prototype.search_documents where book_id=901;
  perform dibacheh_search_prototype.refresh_source_book(901);
  select source_fingerprint into v_after_fingerprint
  from dibacheh_search_prototype.search_documents where book_id=901;
  if v_before_fingerprint <> v_after_fingerprint then
    raise exception 'Unchanged refresh was not idempotent';
  end if;

  -- Book searchable-field UPDATE refreshes its document.
  update dibacheh_search_prototype.source_books
  set book_data=jsonb_set(book_data,'{title}',to_jsonb('کتاب آزمایشی یک ویرایش‌شده'::text))
  where id=901;
  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=901;
  if not exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='title' and field->>'text'='کتاب آزمایشی یک ویرایش‌شده'
  ) then
    raise exception 'Book UPDATE did not refresh title';
  end if;

  -- Chapter UPDATE refreshes its parent's document.
  update dibacheh_search_prototype.source_book_chapters
  set content='متن فصل ویرایش‌شده'
  where id=9901;
  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=901;
  if not exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='chapterContent' and field->>'text'='متن فصل ویرایش‌شده'
  ) then
    raise exception 'Chapter UPDATE did not refresh content';
  end if;

  -- Moving a chapter must refresh both its old and new parents.
  update dibacheh_search_prototype.source_book_chapters
  set book_id=902
  where id=9901;
  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=901;
  if exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='chapterContent' and field->>'text'='متن فصل ویرایش‌شده'
  ) then
    raise exception 'Old parent retained a moved chapter';
  end if;
  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=902;
  if not exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='chapterContent' and field->>'text'='متن فصل ویرایش‌شده'
  ) then
    raise exception 'New parent did not receive moved chapter';
  end if;

  -- Chapter DELETE refreshes the former parent.
  delete from dibacheh_search_prototype.source_book_chapters where id=9901;
  select search_fields into v_doc
  from dibacheh_search_prototype.search_documents where book_id=902;
  if exists (
    select 1 from jsonb_array_elements(v_doc) as fields(field)
    where field->>'field'='chapterContent' and field->>'text'='متن فصل ویرایش‌شده'
  ) then
    raise exception 'Chapter DELETE left stale content in its parent';
  end if;

  -- Publication status does not destroy indexing; visibility is enforced by
  -- the future search query joining/filtering source_books.status.
  select source_fingerprint into v_before_fingerprint
  from dibacheh_search_prototype.search_documents where book_id=901;
  update dibacheh_search_prototype.source_books set status='published' where id=901;
  update dibacheh_search_prototype.source_books set status='draft' where id=901;
  select source_fingerprint into v_after_fingerprint
  from dibacheh_search_prototype.search_documents where book_id=901;
  if v_before_fingerprint <> v_after_fingerprint then
    raise exception 'Status-only change unexpectedly altered the search document';
  end if;

  -- If document refresh fails, the source mutation must roll back atomically.
  select book_data->>'title' into v_source_title
  from dibacheh_search_prototype.source_books where id=901;
  begin
    begin
      execute 'drop table dibacheh_search_prototype.search_documents';
      update dibacheh_search_prototype.source_books
      set book_data=jsonb_set(book_data,'{title}',to_jsonb('نباید ذخیره شود'::text))
      where id=901;
      raise exception 'Expected trigger failure did not occur';
    exception when undefined_table then
      null;
    end;
    select book_data->>'title' into v_after_fingerprint
    from dibacheh_search_prototype.source_books where id=901;
    if v_after_fingerprint <> v_source_title then
      raise exception 'Source UPDATE was not rolled back after refresh failure';
    end if;
  end;

  -- Deleting a book removes its document; FK cascade also exercises chapter deletes.
  delete from dibacheh_search_prototype.source_books where id=902;
  if exists (
    select 1 from dibacheh_search_prototype.search_documents where book_id=902
  ) then
    raise exception 'Book DELETE did not remove its search document';
  end if;
  if exists (
    select 1 from dibacheh_search_prototype.source_book_chapters where book_id=902
  ) then
    raise exception 'Book DELETE did not cascade source chapters';
  end if;

  raise notice 'Trigger synchronization tests passed: insert/update/delete, chapter reparent, status retention, idempotency, atomic rollback';
end;
$$;

select
  (select count(*) from dibacheh_search_prototype.source_books) as source_book_count,
  (select count(*) from dibacheh_search_prototype.source_book_chapters) as source_chapter_count,
  (select count(*) from dibacheh_search_prototype.search_documents) as search_document_count;
