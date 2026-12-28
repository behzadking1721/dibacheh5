# نمونه آزمایشی جست‌وجوی فارسی در PostgreSQL — طرح فنی

**وضعیت:** توابع SQL آزمایشی ساخته شده‌اند و تست parity آن‌ها روی snapshot کاتالوگ واقعی در GitHub Actions موفق است. هیچ migration، RPC یا تغییر دیتابیس Production اعمال نشده است.

## ۱. هدف و محدوده

انتقال تدریجی جست‌وجوی کاتالوگ از آرایه کامل `Book[]` در مرورگر به جست‌وجوی صفحه‌بندی‌شده سمت سرور، بدون افت رفتار فعلی فارسی.

این مرحله فقط قرارداد و معماری نمونه را تثبیت می‌کند. مسیر فعلی کلاینت تا زمان اثبات parity مرجع باقی می‌ماند. هیچ تغییر Production در این PR مجاز نیست.

## ۲. شواهد وضعیت فعلی

- پروژه اختصاصی Dibacheh: PostgreSQL 17.12، وضعیت `ACTIVE_HEALTHY`.
- داده فعلی: ۲۰ کتاب منتشرشده و ۱۲۰ فصل منتشرشده.
- جدول‌های منبع: `public.books` و `public.book_chapters`.
- فیلدهای قابل جست‌وجوی کتاب: `title`, `author`, `category`, `tags`, `summary`, `original_title`, `main_idea`, `suitable_for`, `key_points`, `practical_actions`.
- فیلدهای فصل: `title` و `content`.
- ایندکس‌های موجود: `books(status, sort_order, id)` و `book_chapters(book_id, chapter_number)`.
- تابع فعلی کلاینت در `src/utils/bookLogic.ts` است و `normalizeFa`, `wordScore`, `searchScore` و `searchBooks` مرجع تطبیق‌اند.
- `pg_trgm`, `fuzzystrmatch` و `unaccent` نصب نشده‌اند؛ هر سه در فهرست افزونه‌های قابل نصب موجودند. در این مرحله هیچ‌کدام فعال نمی‌شوند.
- تست‌های پایه کلاینت در `src/utils/searchAcceptance.test.ts` قرار دارند.
- نمونه SQL در `supabase/prototypes/persian-search/01-functions.sql` و تست‌های آن در مسیر `supabase/prototypes/persian-search/` قرار دارند؛ فقط روی PostgreSQL 17 موقت CI اجرا می‌شوند.

## ۳. قرارداد رفتاری که باید حفظ شود

### نرمال‌سازی

معادل رفتار `normalizeFa` فعلی:

- تبدیل `ي` و `ى` به `ی` و `ك` به `ک`.
- تبدیل `ة` به `ه` و `ؤ` به `و`.
- تبدیل `أ`, `إ`, `آ` به `ا`.
- حذف اعراب و کشیده‌های تعریف‌شده در تست‌ها.
- تبدیل نیم‌فاصله و ZWJ به فاصله.
- تبدیل ارقام فارسی و عربی به رقم لاتین.
- تبدیل نشانه‌گذاری به فاصله، فشرده‌سازی فاصله‌ها و lowercase.
- حفظ حروف فارسی، عربی و لاتین؛ رفتار Unicode باید در تست PostgreSQL با داده واقعی اثبات شود.

### تطبیق و امتیازدهی

- تمام واژه‌های query باید در حداقل یکی از فیلدهای کتاب/فصل match شوند.
- قواعد هر فیلد: برابری کامل، شروع عبارت، برابری واژه، شروع واژه، زیررشته، نگارش چسبیده/جدا و در واژه‌های حداقل ۴ حرفی غلط یک‌حرفی.
- وزن‌ها باید عیناً از الگوریتم TypeScript منتقل شوند:
  - عنوان ۱۲؛ نویسنده ۹؛ عنوان اصلی ۸؛ دسته و هر برچسب ۷.
  - خلاصه ۴؛ ایده اصلی، نکته‌ها و عنوان فصل ۳.
  - مخاطب و اقدام عملی ۲؛ متن فصل ۱.
- برای هر واژه، بهترین امتیاز کامل و دومین/سومین match به‌ترتیب با ضریب ۰٫۲۵ و ۰٫۱ افزوده می‌شود.
- امتیاز عبارت کامل در عنوان، نویسنده و دسته به‌ترتیب ۳۰، ۱۸ و ۱۲ است.
- ترتیب نهایی: امتیاز نزولی، سپس عنوان فارسی و شناسه پایدار برای tie-break.

## ۴. معماری پیشنهادی نمونه

### ۴.۱ سند جست‌وجوی مشتق‌شده

نمونه فعلی در schema خصوصی آزمایشی `dibacheh_search_prototype.search_documents` یک ردیف به‌ازای هر کتاب دارد. در طراحی Production نیز محل جدول باید schema غیر exposed باشد، نه جدول عمومی قابل دسترسی مستقیم. این جدول منبع اصلی محتوا نیست؛ `public.books` و `public.book_chapters` همچنان مرجع اصلی می‌مانند.

در نمونه فعلی، `search_fields` آرایه JSONB از فیلدهای جداگانه با وزن دقیق TypeScript است و متن فصل‌ها نیز در آن ذخیره می‌شود. هنوز متن تجمیعی candidate retrieval یا GIN/trigram index اضافه نشده؛ این تصمیم به مرحله اندازه‌گیری candidate recall موکول شده است. محتوای فصل در پاسخ فهرست کارت‌ها هرگز برگردانده نخواهد شد.

### ۴.۲ همگام‌سازی

نمونه اولیه فعلی تابع `upsert_search_document(jsonb)` را برای درج/به‌روزرسانی idempotent دارد. این تابع در CI با snapshot واقعی آزمایش می‌شود؛ هنوز triggerی به جدول‌های اصلی متصل نشده است.

- تغییر کتاب یا فصل باید سند همان کتاب را به‌روزرسانی کند.
- ایجاد، ویرایش یا حذف فصل باید فقط سند کتاب مربوط را refresh کند.
- تغییر وضعیت کتاب به draft باید آن را از نتایج عمومی حذف کند؛ تغییر به published باید سند را بسازد/به‌روز کند.
- منبع همگام‌سازی باید در همان تراکنش ذخیره کتاب و فصل‌ها قابل اتکا باشد؛ از job زمان‌بندی‌شده‌ای که بین تغییر محتوا و جست‌وجو stale window بسازد، اجتناب شود.
- ابتدا backfill و trigger در محیط آزمایشی بررسی شوند؛ اجرای production ممنوع تا تأیید کامل.

### ۴.۳ ایندکس و تحمل غلط تایپی

- `pg_trgm` نسخه قابل نصب ۱.۶ است اما اکنون نصب نیست.
- آزمایش باید نشان دهد آیا GIN trigram روی متن نرمال‌شده برای تولید candidateها کافی است یا نه.
- `pg_trgm` به‌تنهایی معادل دقیق فاصله ویرایشی یک‌کاراکتری TypeScript نیست؛ آستانه similarity نباید حدس زده شود.
- ابتدا نمونه‌ای با queryهای ثابت فارسی و انگلیسی، شامل واژه کوتاه، واژه بلند، غلط تایپی، چسبیده/جدا و عبارت ناموجود سنجیده شود.
- اگر candidate retrieval با trigram باعث miss شود، fallback یا الگوریتم فاصله ویرایشی محدود بررسی شود. فعال‌کردن extension فقط بعد از مشاهده نتایج و در migration مستقل مجاز است.

### ۴.۴ RPC و صفحه‌بندی

قرارداد منطقی پیشنهادی:

- `search_published_books(query, filters, cursor, page_size)`
- `list_published_books(filters, sort, cursor, page_size)`
- `get_published_book_detail(book_id)`
- `get_published_book_chapter(book_id, chapter_number)`

برای جست‌وجوی مرتبط، cursor باید امتیاز، عنوان نرمال‌شده و شناسه را برای tie-break نگه دارد. برای sortهای عادی cursor مطابق sort و کلیدهای پایدار باشد. `OFFSET` برای پیمایش عمیق انتخاب نشود.

پاسخ جست‌وجو فقط metadata کارت و score را بدهد؛ محتوای فصل در مسیر جداگانه و on-demand باقی بماند.

### ۴.۵ امنیت

- RPC عمومی باید فقط کتاب‌های `published` را برگرداند و به سیاست RLS موجود احترام بگذارد.
- پیش‌فرض `SECURITY INVOKER` باشد؛ `SECURITY DEFINER` برای دورزدن RLS استفاده نشود.
- اگر تابع در schema عمومی قرار می‌گیرد، دسترسی EXECUTE برای نقش‌های لازم صریح و حداقلی تنظیم شود؛ رفتار پیش‌فرض PUBLIC بررسی و محدود شود.
- هیچ service-role key در مرورگر یا پاسخ RPC قرار نگیرد.
- جدول مشتق‌شده در schema exposed باید RLS و grants مشخص داشته باشد؛ دسترسی مستقیم عمومی به جدول مشتق‌شده ضروری نیست و ترجیحاً RPC تنها مسیر خواندن باشد.

## ۵. برنامه اعتبارسنجی

1. تست SQL مستقل برای نرمال‌سازی در برابر ورودی‌های ثابت تست TypeScript.
2. تست واحد `wordScore` و امتیاز نهایی برای همه فیلدها و وزن‌ها.
3. اجرای parity روی snapshot واقعی ۲۰ کتاب و ۱۲۰ فصل با مجموعه queryهای ثابت؛ امتیاز هر کتاب/عبارت، مجموعه شناسه‌های منطبق و نزولی بودن ترتیب relevance.
4. ثبت جداگانه false positive و false negative؛ هر اختلاف باید توضیح داده شود. ترتیب tie-break زبانی فارسی هنوز باید در RPC جداگانه پیاده‌سازی و با TypeScript سنجیده شود.
5. تست queryهای خالی، واژه کوتاه، چندواژه‌ای، غلط تایپی، نیم‌فاصله، اعداد و عبارت‌های ناموجود.
6. تست cursor: صفحه اول/بعدی، هم‌امتیازها، نبود تکرار/جاافتادگی و تغییر داده بین درخواست‌ها.
7. تست RLS با anon، کاربر authenticated عادی و admin؛ draft نباید برای عموم دیده شود.
8. بررسی `EXPLAIN (ANALYZE, BUFFERS)` با داده آزمایشی بزرگ‌تر از کاتالوگ فعلی؛ زمان ۲۰ کتاب معیار مقیاس‌پذیری نیست.
9. تست regression برای علاقه‌مندی، پیشرفت، نشانک، یادداشت، هایلایت، نظر، sync، URL اشتراک‌گذاری و PWA/offline قبل از اتصال UI.

## ۶. ترتیب پیاده‌سازی

- A. **تکمیل‌شده:** ساخت توابع pure نرمال‌سازی و scoring در SQL و تست آن‌ها روی PostgreSQL آزمایشی.
- A1. **تکمیل‌شده:** fixture مشترک TypeScript/SQL برای ۱۹ سناریوی امتیازدهی.
- A2. **تکمیل‌شده:** parity روی snapshot واقعی ۲۰ کتاب و ۱۲۰ فصل با ۲۰ query؛ ۴۰۰ مقایسه امتیاز، مجموعه شناسه‌های منطبق و نزولی بودن ترتیب relevance.
- B. ساخت جدول سند مشتق‌شده و backfill آزمایشی.
- C. ساخت triggerهای sync و تست تراکنش/حذف/تغییر وضعیت.
- D. آزمایش pg_trgm و مقایسه candidate recall؛ انتخاب ایندکس بر اساس اندازه‌گیری.
- E. ساخت RPC و cursor pagination و تست RLS.
- F. تکمیل tie-break فارسی و parity دقیق ترتیب Top-N در RPC.
- G. فقط پس از تأیید، PR مستقل برای migration افزایشی و بعد اتصال تدریجی frontend با fallback.

## ۷. محدودیت‌های این مرحله

- هیچ SQL تغییردهنده‌ای به Supabase Production ارسال نشده است.
- هیچ extension نصب نشده است.
- هیچ migration یا RPC در دیتابیس ایجاد نشده است.
- هیچ مسیر frontend یا رفتار کاربر تغییر نکرده است.
- نمونه SQL امتیازدهی با baseline TypeScript روی snapshot ثابت فعلی parity دارد؛ این هنوز به معنی آماده بودن RPC، cursor، tie-break فارسی، RLS یا جست‌وجوی server-side در Production نیست.

## ۸. معیار عبور

نمونه فقط زمانی برای اتصال frontend قابل قبول است که:
- نرمال‌سازی و امتیازدهی با baseline کلاینت برای fixtureها و snapshot واقعی هم‌ارز باشد؛ (این بخش تا سطح score/matched IDs روی snapshot فعلی تأیید شده است.)
- نتایج Top-5 و ترتیب دقیق نتایج، شامل tie-break فارسی، برای queryهای پذیرش بدون اختلاف توضیح‌نداده‌شده باشند؛
- cursor و فیلترها پایدار باشند؛
- RLS و محدودیت draft با تست واقعی اثبات شوند؛
- query plan و زمان پاسخ با داده حجیم‌تر اندازه‌گیری شوند؛
- fallback و offline فعلی حفظ شوند.


## مرحله ۶F — candidate retrieval و GIN trigram (prototype)

### تصمیم آزمایشی

- به‌جای امتیازدهی همه اسناد، دو جدول candidate مشتق‌شده ساخته می‌شود: یک ردیف به‌ازای هر فیلد در `search_candidate_fields` و یک ردیف به‌ازای هر token در `search_candidate_tokens`. متن کامل فصل فقط یک‌بار در جدول فیلدها ذخیره می‌شود تا با تعداد واژه‌ها تکثیر نشود.
- GIN با `pg_trgm` روی normalized text، compact text و tokenها آزمایش می‌شود. Extension در schema جداگانه `extensions` نصب می‌شود تا با تغییر جدید Supabase در schema پیش‌فرض extensionها هم‌راستا باشد؛ این فقط در PostgreSQL موقت CI است.
- candidate retrieval باید superset باشد: تطبیق substring و compact spelling با LIKE، و typo candidate برای واژه‌های حداقل چهارحرفی با عملگر trigram. threshold اولیه 0.20 صرفاً پارامتر آزمایش است.
- candidateها با امتیازدهی دقیق `search_score` فیلتر و مرتب می‌شوند. false positive هزینه اضافی دارد، اما false negative باعث از دست رفتن نتیجه معتبر می‌شود و قابل قبول نیست.
- trigger پس از insert/update/delete سند مشتق‌شده، جدول candidate را در همان تراکنش refresh می‌کند.

### اعتبارسنجی

- snapshot ثابت: ۲۰ کتاب، ۱۲۰ فصل و ۲۰ query.
- آزمون candidate recall شناسه‌های TypeScript را با candidate set مقایسه می‌کند؛ تمام شناسه‌های معتبر باید در candidate set حضور داشته باشند.
- EXPLAIN فقط وجود و قابلیت استفاده از GIN trigram operator class را در fixture کوچک نشان می‌دهد؛ از آن نتیجه performance در مقیاس ۱۰هزار کتاب نمی‌گیریم.
- threshold، candidate inflation، false positives، query plan واقعی و هزینه نگهداری index باید با dataset حجیم‌تر ارزیابی شوند.

### مرزها

- این prototype هنوز RPC عمومی، cursor pagination، tie-break فارسی، RLS policy یا migration Production نیست.
- هیچ extension، table، trigger، index یا function در Supabase Production ایجاد یا تغییر نکرده است.
- مرحله بعد: RPC جست‌وجوی published، امتیازدهی دقیق، cursor پایدار و تست دسترسی anon/authenticated/admin در PostgreSQL آزمایشی.


### نتیجه واقعی مرحله ۶F

روی snapshot ثابت ۲۰ کتاب، ۱۲۰ فصل و ۲۰ عبارت، candidate retrieval برای هر شناسه‌ای که مرجع TypeScript برگردانده بود candidate تولید کرد: **۱۱۸/۱۱۸ جفت query/book پوشش داده شد (۱۰۰٪ recall)**. مجموع candidate hits برابر ۲۵۱ بود؛ یعنی نسبت ۲٫۱۲۷ برابر نسبت به نتایج دقیق. این candidateهای اضافی باید در مرحله بعد با scoring دقیق حذف شوند.

در تست اولیه، query خالی به‌اشتباه هیچ candidateی نمی‌داد، در حالی که `searchBooks` فهرست کامل کتاب‌ها را برمی‌گرداند. تابع candidate اصلاح شد تا query خالی فقط کتاب‌های published را برگرداند. اجرای نهایی پس از اصلاح موفق شد.

EXPLAIN روی fixture کوچک، استفاده از Bitmap Index Scan روی GIN trigram token index را نشان داد. چون dataset کوچک است و seqscan فقط برای اثبات قابلیت index غیرفعال شد، از این نتیجه نمی‌توان زمان پاسخ یا مقیاس‌پذیری ۱۰هزار کتاب را استنتاج کرد.

CI نهایی: Bun/TypeScript/build موفق (run #81) و PostgreSQL 17 prototype موفق (run #68). این نتیجه فقط candidate recall روی corpus ثابت را تأیید می‌کند؛ RPC، cursor، tie-break فارسی، RLS و benchmark حجیم هنوز انجام نشده‌اند.
