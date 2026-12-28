-- Isolated prototype only. Never apply this file to Supabase Production.
-- CI runs this against a disposable PostgreSQL 17 service.
create schema if not exists dibacheh_search_prototype;

create or replace function dibacheh_search_prototype.normalize_fa(p_text text)
returns text
language sql
immutable
parallel safe
as $$
  select trim(
    regexp_replace(
      regexp_replace(
        translate(
          translate(
            translate(
              translate(
                lower(coalesce(p_text, '')),
                'يىكةؤأإآ',
                'ییکهوااا'
              ),
              U&'\064B\064C\064D\064E\064F\0650\0651\0652\0670',
              ''
            ),
            '‌‍',
            '  '
          ),
          '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩',
          '01234567890123456789'
        ),
        '[^[:alnum:][:space:]]',
        ' ',
        'g'
      ),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );
$$;

-- True when two strings differ by at most one insertion, deletion or substitution.
-- This mirrors the current client-side edit-distance cutoff without installing an extension.
create or replace function dibacheh_search_prototype.edit_distance_le_one(
  p_left text,
  p_right text
)
returns boolean
language plpgsql
immutable
parallel safe
as $$
declare
  v_left text := coalesce(p_left, '');
  v_right text := coalesce(p_right, '');
  v_left_len integer := char_length(coalesce(p_left, ''));
  v_right_len integer := char_length(coalesce(p_right, ''));
  v_i integer := 1;
  v_j integer := 1;
  v_mismatches integer := 0;
begin
  if abs(v_left_len - v_right_len) > 1 then
    return false;
  end if;

  while v_i <= v_left_len and v_j <= v_right_len loop
    if substr(v_left, v_i, 1) = substr(v_right, v_j, 1) then
      v_i := v_i + 1;
      v_j := v_j + 1;
    else
      v_mismatches := v_mismatches + 1;
      if v_mismatches > 1 then
        return false;
      end if;

      if v_left_len > v_right_len then
        v_i := v_i + 1;
      elsif v_right_len > v_left_len then
        v_j := v_j + 1;
      else
        v_i := v_i + 1;
        v_j := v_j + 1;
      end if;
    end if;
  end loop;

  if v_i <= v_left_len or v_j <= v_right_len then
    v_mismatches := v_mismatches + 1;
  end if;

  return v_mismatches <= 1;
end;
$$;

-- Score one normalized query word against one searchable field.
create or replace function dibacheh_search_prototype.word_score(
  p_word text,
  p_text text,
  p_weight numeric
)
returns numeric
language plpgsql
immutable
parallel safe
as $$
declare
  v_word text := dibacheh_search_prototype.normalize_fa(p_word);
  v_text text := dibacheh_search_prototype.normalize_fa(p_text);
  v_compact_word text;
  v_compact_text text;
  v_token text;
begin
  if v_word = '' or v_text = '' then
    return 0;
  end if;

  if v_text = v_word then return p_weight * 4; end if;
  if left(v_text, char_length(v_word)) = v_word then return p_weight * 3; end if;

  -- Match the TypeScript priority exactly: search all tokens for an exact
  -- token before considering any token-prefix match.
  if exists (
    select 1
    from regexp_split_to_table(v_text, ' ') as tokens(token)
    where token = v_word
  ) then
    return p_weight * 2.5;
  end if;

  if exists (
    select 1
    from regexp_split_to_table(v_text, ' ') as tokens(token)
    where left(token, char_length(v_word)) = v_word
  ) then
    return p_weight * 2;
  end if;

  if strpos(v_text, v_word) > 0 then return p_weight * 1.5; end if;

  v_compact_word := replace(v_word, ' ', '');
  v_compact_text := replace(v_text, ' ', '');
  if strpos(v_compact_text, v_compact_word) > 0 then
    return p_weight * 1.4;
  end if;

  if char_length(v_word) >= 4 then
    for v_token in
      select token
      from regexp_split_to_table(v_text, ' ') as token
      where char_length(token) >= 4
    loop
      if dibacheh_search_prototype.edit_distance_le_one(v_word, v_token) then
        return p_weight;
      end if;
    end loop;
  end if;

  return 0;
end;
$$;


-- Score a complete query against weighted book fields.
-- p_fields is a JSON array of { "field": string, "text": string, "weight": number }.
-- Every normalized query word must match at least one field. For each word,
-- the best field counts fully and the next two matches contribute 0.25/0.10.
create or replace function dibacheh_search_prototype.search_score(
  p_query text,
  p_fields jsonb
)
returns numeric
language sql
immutable
parallel safe
as $$
  with normalized_query as (
    select dibacheh_search_prototype.normalize_fa(p_query) as query_text
  ),
  query_words as (
    select word, ordinality
    from normalized_query
    cross join lateral regexp_split_to_table(query_text, ' ')
      with ordinality as words(word, ordinality)
    where word <> ''
  ),
  field_values as (
    select
      coalesce(field->>'field', '') as field_name,
      coalesce(field->>'text', '') as field_text,
      coalesce((field->>'weight')::numeric, 0) as weight
    from jsonb_array_elements(
      case
        when jsonb_typeof(p_fields) = 'array' then p_fields
        else '[]'::jsonb
      end
    ) as fields(field)
  ),
  ranked_matches as (
    select
      qw.ordinality,
      dibacheh_search_prototype.word_score(
        qw.word,
        fv.field_text,
        fv.weight
      ) as score,
      row_number() over (
        partition by qw.ordinality
        order by dibacheh_search_prototype.word_score(
          qw.word,
          fv.field_text,
          fv.weight
        ) desc
      ) as match_rank
    from query_words qw
    cross join field_values fv
    where dibacheh_search_prototype.word_score(
      qw.word,
      fv.field_text,
      fv.weight
    ) > 0
  ),
  per_word as (
    select
      ordinality,
      sum(
        case match_rank
          when 1 then score
          when 2 then score * 0.25
          when 3 then score * 0.10
          else 0
        end
      ) as score
    from ranked_matches
    where match_rank <= 3
    group by ordinality
  ),
  phrase_bonus as (
    select case
      when exists (
        select 1 from field_values
        cross join normalized_query
        where field_name = 'title'
          and strpos(
            dibacheh_search_prototype.normalize_fa(field_text),
            query_text
          ) > 0
      ) then 30
      when exists (
        select 1 from field_values
        cross join normalized_query
        where field_name = 'author'
          and strpos(
            dibacheh_search_prototype.normalize_fa(field_text),
            query_text
          ) > 0
      ) then 18
      when exists (
        select 1 from field_values
        cross join normalized_query
        where field_name = 'category'
          and strpos(
            dibacheh_search_prototype.normalize_fa(field_text),
            query_text
          ) > 0
      ) then 12
      else 0
    end as score
  )
  select case
    when normalized_query.query_text = '' then 1
    when (select count(*) from query_words) <>
         (select count(*) from per_word) then 0
    else
      coalesce((select sum(score) from per_word), 0)
      + (select score from phrase_bonus)
  end
  from normalized_query;
$$;
