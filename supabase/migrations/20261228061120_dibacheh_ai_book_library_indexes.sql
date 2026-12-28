-- Add covering indexes for the new AI pipeline foreign keys.
create index if not exists dibacheh_ai_jobs_prompt_idx
  on public.dibacheh_ai_generation_jobs (prompt_id) where prompt_id is not null;
create index if not exists dibacheh_ai_sources_book_idx
  on public.dibacheh_ai_sources (book_id) where book_id is not null;
create index if not exists dibacheh_ai_assets_job_idx
  on public.dibacheh_ai_assets (job_id);
create index if not exists dibacheh_ai_quality_book_idx
  on public.dibacheh_ai_quality_checks (book_id) where book_id is not null;
