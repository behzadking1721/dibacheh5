# نمونه SQL جست‌وجوی فارسی

این پوشه شامل توابع و تست‌های ایزوله برای آزمایش جست‌وجوی فارسی دیباچه است.

## مرز ایمنی

- این فایل‌ها **migration نیستند**.
- فقط در GitHub Actions و روی PostgreSQL 17 موقت اجرا می‌شوند.
- این فایل‌ها را در SQL Editor پروژه Supabase اصلی اجرا نکنید.
- در این فاز هیچ extension لازم نیست.

## اجرای CI

Workflow یک دیتابیس موقت PostgreSQL ایجاد می‌کند، سپس توابع و تست‌ها را اجرا می‌کند.

فایل `fixtures.json` منبع مشترک سناریوهای امتیازدهی است:
- تست Bun/TypeScript آن را با `searchScore` فعلی اجرا می‌کند.
- تست PostgreSQL همان فایل را به تابع `search_score` می‌دهد.
- هر سناریو query، فیلدهای قابل جست‌وجو، وزن هر فیلد و امتیاز مورد انتظار را دارد.
- هر اختلاف بیش از تلورانس عددی باعث شکست CI می‌شود.

سناریوها شامل وزن همه فیلدها، عبارت دقیق، prefix، غلط تایپی، نگارش چسبیده/جدا، چندواژه‌ای بین فیلدها، سهم تطبیق‌های دوم و سوم و الزام تطبیق همه واژه‌ها هستند.

## محدوده فعلی

این نمونه نرمال‌سازی و امتیازدهی pure را به‌علاوه جدول مشتق‌شده و backfill آزمایشی بررسی می‌کند. triggerها، RPC، صفحه‌بندی، ایندکس candidate retrieval و RLS هنوز در مراحل بعدی هستند.

## آزمون روی کاتالوگ واقعی منتشرشده

- `catalog-snapshot.json` یک snapshot فقط‌خواندنی از ۲۰ کتاب منتشرشده و ۱۲۰ فصل Supabase در تاریخ ۲۰۲۶-۱۲-۲۸ است.
- `query-corpus.json` شامل ۲۰ عبارت ثابت فارسی/انگلیسی، چندواژه‌ای، غلط تایپی و بدون نتیجه است.
- در CI، اسکریپت `scripts/generate-search-parity.ts` با تابع واقعی `searchScore` و `searchBooks` امتیاز و ترتیب مرجع TypeScript را تولید می‌کند.
- تست دوم PostgreSQL همان snapshot و همان خروجی مرجع را به تابع آزمایشی SQL می‌دهد و امتیاز هر کتاب/عبارت، مجموعه شناسه‌های منطبق و نزولی بودن ترتیب امتیاز را می‌سنجد.
- ترتیب tie-break زبانی `localeCompare('fa')` هنوز قرارداد TypeScript است و در مرحله RPC باید جداگانه پیاده‌سازی و آزموده شود.
- snapshot یک نمونه ثابت برای CI است و داده زنده را خودکار به‌روزرسانی نمی‌کند؛ با تغییر کاتالوگ باید snapshot بازتولید شود.
- تمام این تست‌ها روی PostgreSQL موقت GitHub Actions اجرا می‌شوند، نه Supabase Production.

## نتیجه آخرین اجرای parity روی کاتالوگ واقعی

- snapshot: ۲۰ کتاب و ۱۲۰ فصل منتشرشده، دریافت‌شده با query فقط‌خواندنی از Supabase.
- query corpus: ۲۰ عبارت؛ در مجموع ۴۰۰ مقایسه امتیاز بین TypeScript و PostgreSQL.
- نتیجه: امتیاز هر کتاب برای هر عبارت، مجموعه شناسه‌های منطبق و نزولی بودن ترتیب relevance با موفقیت تأیید شد.
- اختلاف کشف‌شده: در SQL، اگر واژه‌ای ابتدا به‌صورت prefix و بعدتر به‌صورت token دقیق دیده می‌شد، loop زودتر prefix را برمی‌گرداند؛ TypeScript ابتدا وجود token دقیق را در کل فیلد بررسی می‌کند. تابع SQL اصلاح شد تا exact-token precedence دقیقاً با TypeScript یکسان باشد.
- تست‌های واحد برای اولویت token دقیق اضافه شدند.
- CI نهایی روی آخرین commit در هر دو رویداد push و pull_request موفق است: Bun tests، TypeScript، Production build و PostgreSQL 17 prototype.
- این نتیجه به snapshot ثابت فعلی محدود است؛ tie-break زبانی فارسی در SQL/RPC هنوز پیاده‌سازی نشده است.


## مرحله ۶D — سند جست‌وجوی مشتق‌شده

- `03-search-document.sql` جدول آزمایشی `dibacheh_search_prototype.search_documents` و تابع ساخت فیلدهای قابل جست‌وجو را تعریف می‌کند.
- برای هر کتاب فقط یک ردیف نگهداری می‌شود؛ شناسه کتاب کلید اصلی است.
- `search_fields` آرایه JSONB از فیلدهای جداگانه با وزن دقیق منطق فعلی TypeScript است؛ متن فصل‌ها نیز در همان سند مشتق‌شده قرار می‌گیرد.
- `source_fingerprint` با MD5 از JSON منبع برای تشخیص تغییر محاسبه می‌شود؛ این fingerprint ابزار تشخیص تغییر است، نه سازوکار امنیتی.
- `field_count` ستون generated است. زمان آخرین بازسازی در `indexed_at` ثبت می‌شود.
- تابع `upsert_search_document` فقط سند جدید/تغییرکرده را درج یا به‌روزرسانی می‌کند؛ اگر منبع بدون تغییر باشد، timestamp دست‌نخورده می‌ماند.
- هیچ trigger، FK به جدول اصلی، RPC، GIN/trigram index یا دسترسی Data API در این مرحله ساخته نشده است.
- schema خصوصی آزمایشی از PUBLIC دسترسی نمی‌گیرد. در Production، مجوزهای نقش‌ها و RLS باید جداگانه طراحی و ممیزی شوند.
- تست backfill، parity امتیازها، idempotency، تغییر سند، حذف آزمایشی و اندازه ذخیره‌سازی را می‌سنجد.
- تمام این موارد فقط روی PostgreSQL موقت GitHub Actions اجرا می‌شوند.


## مرحله ۶E — همگام‌سازی تراکنشی سند جست‌وجو

- `04-search-document-triggers.sql` یک منبع شبیه‌سازی‌شده و ایزوله (`source_books` و `source_book_chapters`) در schema آزمایشی می‌سازد؛ این‌ها جدول‌های واقعی Supabase نیستند.
- درج و ویرایش فیلدهای قابل جست‌وجوی کتاب، سند همان کتاب را refresh می‌کند.
- درج/ویرایش/حذف فصل، سند کتاب والد را refresh می‌کند؛ انتقال فصل بین دو کتاب، هر دو والد قدیم و جدید را refresh می‌کند.
- حذف کتاب، سند مشتق‌شده را حذف می‌کند. حذف آبشاری فصل‌ها نیز در تست پوشش داده شده است.
- اسناد کتاب‌های draft هم نگهداری می‌شوند؛ وضعیت انتشار در مرحله RPC باید با join/filter روی منبع کنترل شود. تغییر status به‌تنهایی نباید سند جست‌وجو را پاک یا بازسازی کند.
- تست‌ها idempotency، تازه‌شدن محتوای فصل، انتقال والد، حذف، حفظ سند در تغییر وضعیت و rollback تغییر منبع در صورت شکست refresh را بررسی می‌کنند.
- تمام DDL و تست‌ها فقط در PostgreSQL 17 موقت GitHub Actions اجرا می‌شوند؛ هیچ trigger یا schemaای به Supabase Production وصل نشده است.


## مرحله ۶F — بازیابی candidate و ایندکس trigram

- `05-candidate-retrieval.sql` فقط در PostgreSQL موقت CI افزونه `pg_trgm` را در schema جداگانه `extensions` نصب می‌کند؛ هیچ افزونه‌ای در Supabase Production نصب نشده است.
- دو جدول مشتق‌شده `search_candidate_fields` و `search_candidate_tokens` ساخته می‌شوند؛ متن کامل هر فیلد فقط یک‌بار ذخیره می‌شود تا متن فصل‌ها برای هر token تکثیر نشود.
- دو GIN trigram index روی متن نرمال‌شده/فشرده و یک GIN index روی tokenها ساخته می‌شود.
- تابع `candidate_book_ids(query)` یک superset از شناسه‌های احتمالی می‌دهد: تطبیق substring/چسبیده-جدا و fuzzy candidate با threshold آزمایشی 0.20. امتیاز نهایی همچنان فقط با `search_score` مرجع محاسبه می‌شود؛ false positive قابل قبول است، false negative نیست.
- تغییرات سند جست‌وجو، جدول candidate را با trigger همگام می‌کند؛ backfill اولیه هم در همان محیط آزمایشی انجام می‌شود.
- تست روی ۲۰ کتاب و ۱۲۰ فصل snapshot و ۲۰ query ثابت، candidate recall را در برابر شناسه‌های واقعی TypeScript بررسی می‌کند. هر شناسه‌ای که TypeScript پیدا کرده اما candidate برنگرداند، CI را fail می‌کند.
- تست EXPLAIN فقط قابلیت استفاده از GIN operator class را با dataset کوچک و غیرفعال‌کردن موقت seqscan بررسی می‌کند؛ این benchmark عملکرد ۱۰هزار کتاب نیست.
- آستانه 0.20 هنوز مقدار آزمایشی است و پیش از Production باید روی داده حجیم‌تر از نظر false positive، recall و هزینه write/index سنجیده شود.
- RPC عمومی، cursor pagination، tie-break فارسی و تست RLS در مرحله بعد باقی می‌مانند.


### نتیجه اجرای مرحله ۶F — ۲۸ دسامبر ۲۰۲۶

- candidate recall روی snapshot واقعی ۲۰ کتاب، ۱۲۰ فصل و ۲۰ query ثابت: **۱۰۰٪**؛ هیچ شناسه‌ای از نتایج مرجع TypeScript جا نیفتاد.
- مجموع نتایج دقیق TypeScript در corpus: ۱۱۸ جفت query/book.
- مجموع candidate hits: ۲۵۱ جفت query/book؛ نسبت candidate به نتیجه دقیق: **۲٫۱۲۷ برابر**. این false positiveها با اجرای `search_score` حذف می‌شوند.
- رفتار query خالی نیز با `searchBooks` هماهنگ شد: همه کتاب‌های published برگردانده می‌شوند.
- `EXPLAIN (ANALYZE, BUFFERS)` استفاده از `search_candidate_tokens_token_trgm` را با Bitmap Index Scan نشان داد. زمان ثبت‌شده مربوط به fixture کوچک و seqscan غیرفعال است و benchmark مقیاس ۱۰هزار کتاب محسوب نمی‌شود.
- CI عمومی موفق: run #81؛ PostgreSQL 17 prototype موفق: run #68.
- اجرای اولیه یک خطای واقعی در رفتار query خالی پیدا کرد؛ تابع اصلاح شد و اجرای نهایی روی آخرین commit موفق است.
- هنوز RPC عمومی، cursor pagination، tie-break فارسی و RLS پیاده‌سازی نشده‌اند؛ هیچ تغییری در Supabase Production انجام نشده است.


## مرحله ۶G — RPC، صفحه‌بندی و RLS

- فایل 06-search-rpc.sql تابع آزمایشی search_books(query, limit, cursor) را با SECURITY INVOKER می‌سازد.
- خروجی RPC فقط metadata سبک کارت کتاب را شامل می‌شود و متن کامل فصل‌ها را بازنمی‌گرداند.
- کتاب‌های draft در RPC عمومی دیده نمی‌شوند؛ RLS برای منبع و جداول مشتق‌شده در تست نقش‌ها فعال است.
- cursor نسخه‌دار و به query نرمال‌شده متصل است؛ cursor نامعتبر و cursor متعلق به query دیگر رد می‌شود.
- ترتیب جست‌وجوی غیرخالی: امتیاز نزولی، عنوان با ICU Persian collation، سپس شناسه کتاب. query خالی ترتیب شناسه را حفظ می‌کند.
- فایل 06-search-rpc.test.sql کل corpus رتبه‌بندی TypeScript را با پیمایش چندصفحه‌ای RPC مقایسه می‌کند و تکرار/جاافتادگی، projection، limit و نقش‌های anon/authenticated/admin را می‌سنجد.
- workflow PostgreSQL 17 موقت این دو فایل را پس از مرحله ۶F اجرا می‌کند.
- این مرحله فقط prototype است؛ هیچ RPC، migration، extension، RLS policy یا تغییر داده‌ای به Supabase Production اضافه نشده است.
- محدودیت: role test ساده PostgreSQL جایگزین آزمون JWT و auth واقعی Supabase نیست؛ parity ICU و محدودیت snapshot باید از خروجی CI تأیید شوند.


## مرحله ۶K — آزمون مقیاس مصنوعی ۱۰هزار کتاب

- فایل `07-scale-benchmark.test.sql` در PostgreSQL 17 موقت GitHub Actions اجرا می‌شود.
- ۱۰٬۰۰۰ کتاب مصنوعی و ۲۰٬۰۰۰ فصل می‌سازد و اسناد جست‌وجو و candidate index را backfill می‌کند.
- جست‌وجوی token یکتا، استفاده احتمالی از GIN، و پیمایش تمام ۱۰٬۰۰۰ نتیجه با cursorهای ۱٬۰۰۰تایی را بررسی می‌کند.
- هر تکرار، نتیجه جاافتاده، cursor نامعتبر/گم‌شده یا پایان‌نیافتن پیمایش باعث شکست CI می‌شود.
- زمان‌ها در لاگ ثبت می‌شوند، اما threshold ثابت ندارند؛ runner اشتراکی معیار SLA Production نیست.
- این تست صرفاً benchmark دیتابیس مصنوعی است؛ Core Web Vitals مرورگر، بار هم‌زمان کاربران، رفتار PWA و latency واقعی Production هنوز جداگانه اندازه‌گیری نشده‌اند.
- فقط در PostgreSQL موقت CI اجرا شود؛ هرگز در Supabase Production اجرا نکنید.
