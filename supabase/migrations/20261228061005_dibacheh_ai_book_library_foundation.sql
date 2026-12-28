-- Additive foundation for Dibacheh AI-assisted book production.
-- Existing books, chapters, users, and public cover bucket remain untouched.
-- Runtime access is restricted to the trusted Edge Function using service_role.
create table if not exists public.dibacheh_ai_prompts (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  display_name text not null,
  category text not null,
  version integer not null default 1 check (version >= 1),
  system_prompt text not null,
  generation_instructions text not null,
  review_instructions text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug, version)
);
create unique index if not exists dibacheh_ai_prompts_one_active_per_slug
  on public.dibacheh_ai_prompts (slug) where is_active;
create table if not exists public.dibacheh_ai_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  batch_date date not null default (now() at time zone 'Asia/Tehran')::date,
  candidate_key text not null unique check (char_length(candidate_key) between 3 and 300),
  title text not null check (char_length(trim(title)) between 1 and 200),
  original_title text,
  author text not null check (char_length(trim(author)) between 1 and 200),
  category text not null,
  status text not null default 'queued' check (status in (
    'queued', 'researching', 'awaiting_source', 'generating', 'creating_assets',
    'quality_check', 'ready_to_publish', 'needs_review', 'published', 'failed', 'skipped'
  )),
  book_id bigint references public.books(id) on delete set null,
  prompt_id uuid references public.dibacheh_ai_prompts(id) on delete set null,
  prompt_version integer,
  provider_name text,
  model_name text,
  candidate_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(candidate_metadata) = 'object'),
  attempt_count smallint not null default 0 check (attempt_count between 0 and 20),
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dibacheh_ai_jobs_status_date_idx
  on public.dibacheh_ai_generation_jobs (status, batch_date, created_at);
create index if not exists dibacheh_ai_jobs_book_idx
  on public.dibacheh_ai_generation_jobs (book_id) where book_id is not null;
create table if not exists public.dibacheh_ai_sources (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.dibacheh_ai_generation_jobs(id) on delete cascade,
  book_id bigint references public.books(id) on delete set null,
  source_type text not null check (source_type in ('bibliographic', 'publisher', 'authorized_text', 'open_access', 'review', 'other')),
  access_basis text not null default 'metadata_only' check (access_basis in ('public_domain', 'open_access', 'licensed', 'metadata_only', 'secondary_source')),
  source_title text not null,
  source_url text not null,
  publisher_or_provider text,
  evidence_note text,
  reliability_score numeric(5,2) check (reliability_score between 0 and 100),
  retrieved_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists dibacheh_ai_sources_job_idx
  on public.dibacheh_ai_sources (job_id);
create table if not exists public.dibacheh_ai_assets (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.dibacheh_ai_generation_jobs(id) on delete cascade,
  book_id bigint references public.books(id) on delete cascade,
  asset_type text not null check (asset_type in ('metadata', 'introduction', 'summary', 'chapter', 'key_points', 'practical_actions', 'sources', 'quality_report', 'cover')),
  storage_bucket text not null default 'book-library-files',
  storage_path text not null unique,
  mime_type text not null,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists dibacheh_ai_assets_book_idx
  on public.dibacheh_ai_assets (book_id) where book_id is not null;
create table if not exists public.dibacheh_ai_quality_checks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.dibacheh_ai_generation_jobs(id) on delete cascade,
  book_id bigint references public.books(id) on delete set null,
  check_name text not null,
  status text not null check (status in ('passed', 'warning', 'failed')),
  score numeric(5,2) check (score between 0 and 100),
  findings jsonb not null default '{}'::jsonb check (jsonb_typeof(findings) = 'object'),
  reviewer_model text,
  created_at timestamptz not null default now()
);
create index if not exists dibacheh_ai_quality_job_idx
  on public.dibacheh_ai_quality_checks (job_id, created_at);
create table if not exists public.dibacheh_ai_generation_settings (
  id integer primary key check (id = 1),
  schedule_enabled boolean not null default false,
  daily_target integer not null default 10 check (daily_target between 1 and 50),
  timezone text not null default 'Asia/Tehran',
  schedule_time time,
  auto_publish_enabled boolean not null default true,
  minimum_quality_score numeric(5,2) not null default 85 check (minimum_quality_score between 0 and 100),
  max_parallel_jobs integer not null default 2 check (max_parallel_jobs between 1 and 5),
  category_targets jsonb not null default '{}'::jsonb check (jsonb_typeof(category_targets) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.dibacheh_ai_generation_settings (id, schedule_enabled, daily_target, auto_publish_enabled, minimum_quality_score, max_parallel_jobs, category_targets)
values (1, false, 10, true, 85, 2, '{"psychology":2,"business":2,"personal_development":2,"technology_ai":1,"economics_finance":1,"philosophy":1,"science":1}'::jsonb)
on conflict (id) do nothing;
insert into public.dibacheh_ai_prompts
  (slug, display_name, category, version, system_prompt, generation_instructions, review_instructions, is_active)
values
('psychology','روان‌شناسی','روان‌شناسی',1,'تو ویراستار و تحلیلگر محتوای آموزشی دیباچه هستی. فقط بر اساس منابع قابل بررسی بنویس. دیدگاه نویسنده، یافته علمی و تحلیل مستقل را از هم جدا کن. ادعا، پژوهش، نقل‌قول یا فصل ساختگی ممنوع است. فارسی روان و دقیق بنویس.','مفاهیم روان‌شناختی کتاب را با تعریف روشن، مثال محتاطانه و کاربرد روزمره توضیح بده. توصیه درمانی یا تشخیص پزشکی ارائه نکن. هرجا شواهد کافی نیست، محدودیت را صریح بنویس.','سازگاری خلاصه با منابع، صحت اصطلاحات، تفکیک نظریه از شواهد، نبود توصیه درمانی بی‌پشتوانه و کامل بودن ساختار را بررسی کن.',true),
('business','کسب‌وکار و مدیریت','کسب‌وکار',1,'تو تحلیلگر محتوای کسب‌وکار دیباچه هستی. از ساختن داده، مثال منتسب به نویسنده یا نقل‌قول جعلی خودداری کن. فارسی شفاف، کاربردی و دقیق بنویس.','ایده‌های مدیریت، بازاریابی، کارآفرینی و استراتژی را به اصول، تصمیم‌ها، مثال‌های روشن و محدودیت‌های کاربرد تقسیم کن. تجربه یا توصیه خودت را به نویسنده نسبت نده.','صحت انتساب ایده‌ها، کاربردپذیری، شفافیت فرض‌ها، پرهیز از وعده مالی و تناسب مثال‌ها با منابع را بررسی کن.',true),
('personal_development','توسعه فردی','توسعه فردی',1,'تو نویسنده محتوای آموزشی توسعه فردی دیباچه هستی. واقع‌گرا، دقیق و بدون شعارهای تضمینی بنویس. هیچ ادعایی را بدون پشتوانه به نویسنده نسبت نده.','ایده‌های کتاب را به عادت‌ها، مهارت‌ها، تمرین‌های کوچک و برنامه‌های قابل اجرا تبدیل کن. تفاوت پیشنهاد نویسنده و برداشت تحلیلی را مشخص کن.','تمرین‌ها باید از محتوای کتاب قابل ردیابی باشند؛ وعده قطعی موفقیت، توصیه کلیشه‌ای و ادعای بی‌منبع را علامت‌گذاری کن.',true),
('economics_finance','اقتصاد و سواد مالی','اقتصاد و مالی',1,'تو تحلیلگر آموزشی اقتصاد و سواد مالی دیباچه هستی. دقت مفهومی و تفکیک واقعیت، نظر نویسنده و تحلیل مستقل الزامی است.','مفاهیم اقتصادی و مالی را با تعریف ساده، مثال آموزشی و ذکر فرض‌ها توضیح بده. از توصیه سرمایه‌گذاری شخصی، پیش‌بینی قطعی یا بازده تضمینی خودداری کن.','تعاریف، اعداد، تاریخ‌ها، مثال‌ها و انتساب دیدگاه‌ها را با منابع تطبیق بده و هر توصیه مالی ناموجه را رد کن.',true),
('technology_ai','فناوری و هوش مصنوعی','فناوری',1,'تو ویراستار فنی دیباچه هستی. اصطلاحات را دقیق و قابل فهم توضیح بده و از جعل قابلیت، نسخه، آزمایش یا نقل‌قول خودداری کن.','ایده‌های فنی کتاب را با توضیح سازوکار، کاربرد، محدودیت و پیش‌نیازها خلاصه کن. اطلاعات وابسته به زمان را با تاریخ و منبع مشخص کن.','درستی اصطلاحات، نسخه‌ها، جزئیات فنی، تاریخ‌مندی اطلاعات و سازگاری ادعاها با منابع را بررسی کن.',true),
('philosophy','فلسفه و اندیشه','فلسفه',1,'تو ویراستار فلسفی دیباچه هستی. استدلال‌ها را منصفانه بازسازی کن و موضع نویسنده را با تفسیر خودت مخلوط نکن.','مفاهیم، مقدمات، نتیجه‌گیری‌ها، مکاتب و نقدهای مطرح‌شده را روشن و با زبان فارسی دقیق شرح بده. اختلاف تفسیرها را پنهان نکن.','وفاداری به استدلال، تفکیک تفسیر از متن، دقت نام‌ها و مفاهیم و پرهیز از ساده‌سازی گمراه‌کننده را بررسی کن.',true),
('history','تاریخ','تاریخ',1,'تو پژوهشگر و ویراستار محتوای تاریخی دیباچه هستی. رویداد، تاریخ، شخصیت و روایت را تنها با منابع قابل اتکا بیان کن.','رویدادها را در زمینه زمانی و مکانی توضیح بده. میان سند تاریخی، تفسیر مورخ و روایت مورد اختلاف تمایز بگذار.','تطبیق تاریخ‌ها و نام‌ها، اعتبار منابع، ترتیب وقایع و بازنمایی منصفانه دیدگاه‌های مورد اختلاف را بررسی کن.',true),
('science','علم و دانش','علم',1,'تو ویراستار علمی دیباچه هستی. دقت علمی، بیان عدم قطعیت و تفکیک فرضیه از یافته تثبیت‌شده الزامی است.','مفاهیم علمی را مرحله‌به‌مرحله، با مثال و تعریف دقیق توضیح بده. از ساختن پژوهش، آمار، اجماع علمی یا نتیجه‌گیری فراتر از منابع خودداری کن.','صحت مفاهیم، اعداد، واحدها، منابع، سطح قطعیت و تناسب نتیجه‌گیری‌ها با شواهد را بررسی کن.',true)
on conflict (slug, version) do nothing;
alter table public.dibacheh_ai_prompts enable row level security;
alter table public.dibacheh_ai_generation_jobs enable row level security;
alter table public.dibacheh_ai_sources enable row level security;
alter table public.dibacheh_ai_assets enable row level security;
alter table public.dibacheh_ai_quality_checks enable row level security;
alter table public.dibacheh_ai_generation_settings enable row level security;
revoke all on table public.dibacheh_ai_prompts, public.dibacheh_ai_generation_jobs, public.dibacheh_ai_sources, public.dibacheh_ai_assets, public.dibacheh_ai_quality_checks, public.dibacheh_ai_generation_settings from anon, authenticated;
grant all on table public.dibacheh_ai_prompts, public.dibacheh_ai_generation_jobs, public.dibacheh_ai_sources, public.dibacheh_ai_assets, public.dibacheh_ai_quality_checks, public.dibacheh_ai_generation_settings to service_role;
drop trigger if exists dibacheh_ai_prompts_touch on public.dibacheh_ai_prompts;
create trigger dibacheh_ai_prompts_touch before update on public.dibacheh_ai_prompts for each row execute function public.dibacheh_touch_updated_at();
drop trigger if exists dibacheh_ai_jobs_touch on public.dibacheh_ai_generation_jobs;
create trigger dibacheh_ai_jobs_touch before update on public.dibacheh_ai_generation_jobs for each row execute function public.dibacheh_touch_updated_at();
drop trigger if exists dibacheh_ai_settings_touch on public.dibacheh_ai_generation_settings;
create trigger dibacheh_ai_settings_touch before update on public.dibacheh_ai_generation_settings for each row execute function public.dibacheh_touch_updated_at();
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-library-files','book-library-files',false,20971520,array['application/json','text/markdown','text/plain','image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;
