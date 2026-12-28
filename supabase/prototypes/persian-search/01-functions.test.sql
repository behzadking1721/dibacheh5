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
end;
$$;

select 'Persian search SQL prototype tests passed' as result;


-- Multi-word scoring must match the current TypeScript ranking contract.
do $$
declare
  v_score numeric;
begin
  v_score := dibacheh_search_prototype.search_score(
    'کتاب',
    '[{"field":"title","text":"کتاب","weight":12}]'::jsonb
  );
  if v_score <> 78 then
    raise exception 'Exact title score expected 78 (48 + phrase bonus), got %', v_score;
  end if;

  v_score := dibacheh_search_prototype.search_score(
    'عادات کلیر',
    '[
      {"field":"title","text":"عادات اتمی","weight":12},
      {"field":"author","text":"جیمز کلیر","weight":9}
    ]'::jsonb
  );
  if v_score <> 58.5 then
    raise exception 'All words across different fields expected 58.5, got %', v_score;
  end if;

  v_score := dibacheh_search_prototype.search_score(
    'تمرکز',
    '[
      {"field":"title","text":"تمرکز","weight":12},
      {"field":"author","text":"تمرکز","weight":9},
      {"field":"category","text":"تمرکز","weight":7}
    ]'::jsonb
  );
  if v_score <> 89.8 then
    raise exception 'Top-three field contribution plus title phrase bonus expected 89.8, got %', v_score;
  end if;

  v_score := dibacheh_search_prototype.search_score(
    'عادات اتمی',
    '[{"field":"title","text":"عادات اتمی","weight":12}]'::jsonb
  );
  if v_score <> 96 then
    raise exception 'Exact title phrase bonus expected 96, got %', v_score;
  end if;

  v_score := dibacheh_search_prototype.search_score(
    'عادات ناموجود',
    '[{"field":"title","text":"عادات اتمی","weight":12}]'::jsonb
  );
  if v_score <> 0 then
    raise exception 'Every query word must match; expected 0, got %', v_score;
  end if;

  v_score := dibacheh_search_prototype.search_score(
    '   ',
    '[{"field":"title","text":"کتاب","weight":12}]'::jsonb
  );
  if v_score <> 1 then
    raise exception 'Empty query score expected 1, got %', v_score;
  end if;
end;
$$;
