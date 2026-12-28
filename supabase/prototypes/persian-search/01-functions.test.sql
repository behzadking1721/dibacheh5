-- Pure SQL acceptance tests for the isolated PostgreSQL search prototype.
-- Run with psql -v ON_ERROR_STOP=1 after 01-functions.sql.
do $$
begin
  if dibacheh_search_prototype.normalize_fa('يى ك ة ؤ أ إ آ') <> 'یی ک ه و ا ا ا' then
    raise exception 'Arabic/Persian letter normalization failed: %',
      dibacheh_search_prototype.normalize_fa('يى ك ة ؤ أ إ آ');
  end if;

  if dibacheh_search_prototype.normalize_fa('مـتن') <> 'مـتن' then
    raise exception 'Tatweel must be preserved like the current client normalizer';
  end if;

  if dibacheh_search_prototype.normalize_fa('عَلَم') <> 'علم' then
    raise exception 'Diacritic normalization failed';
  end if;

  if dibacheh_search_prototype.normalize_fa('می‌روم') <> 'می روم' then
    raise exception 'ZWNJ normalization failed';
  end if;

  if dibacheh_search_prototype.normalize_fa('عدد ۱۲۳ ١٢٣ 123') <> 'عدد 123 123 123' then
    raise exception 'Digit normalization failed';
  end if;

  if replace(
    dibacheh_search_prototype.normalize_fa('روان‌شناسی'),
    ' ',
    ''
  ) <> dibacheh_search_prototype.normalize_fa('روانشناسی') then
    raise exception 'Joined/separated spelling normalization failed';
  end if;

  if not dibacheh_search_prototype.edit_distance_le_one('اتمیی', 'اتمی') then
    raise exception 'One-character insertion/deletion should match';
  end if;

  if not dibacheh_search_prototype.edit_distance_le_one('کتاب', 'کتاب') then
    raise exception 'Identical words should match';
  end if;

  if dibacheh_search_prototype.edit_distance_le_one('کتاب', 'مدرسه') then
    raise exception 'Distant words must not match';
  end if;

  if dibacheh_search_prototype.word_score('کتاب', 'کتاب', 12) <> 48 then
    raise exception 'Exact match weight failed';
  end if;

  if dibacheh_search_prototype.word_score('روانشناسی', 'روان‌شناسی', 7) <> 9.8 then
    raise exception 'Joined spelling score failed: %',
      dibacheh_search_prototype.word_score('روانشناسی', 'روان‌شناسی', 7);
  end if;

  if dibacheh_search_prototype.word_score('اتمیی', 'اتمی', 12) <> 12 then
    raise exception 'Typo score failed';
  end if;

  if dibacheh_search_prototype.word_score('ناموجود', 'کتاب روانشناسی', 12) <> 0 then
    raise exception 'Unrelated word must not match';
  end if;

  if dibacheh_search_prototype.word_score('کار', 'شروع کاری کار', 4) <> 10 then
    raise exception 'An exact token must outrank an earlier prefix token';
  end if;

  if dibacheh_search_prototype.word_score('کار', 'شروع کارهای کار', 4) <> 10 then
    raise exception 'An exact token must outrank all prefix tokens';
  end if;
end;
$$;

select 'Persian search SQL prototype tests passed' as result;



-- The same JSON fixture file is consumed by the TypeScript parity test.
create temporary table dibacheh_search_fixtures as
select :'search_fixtures'::jsonb as data;

do $$
declare
  v_case jsonb;
  v_score numeric;
  v_expected numeric;
begin
  for v_case in
    select jsonb_array_elements(data->'cases')
    from dibacheh_search_fixtures
  loop
    v_score := dibacheh_search_prototype.search_score(
      v_case->>'query',
      v_case->'fields'
    );
    v_expected := (v_case->>'expectedScore')::numeric;

    if abs(v_score - v_expected) > 0.000001 then
      raise exception 'Parity fixture "%" expected %, got %',
        v_case->>'name', v_expected, v_score;
    end if;
  end loop;
end;
$$;
