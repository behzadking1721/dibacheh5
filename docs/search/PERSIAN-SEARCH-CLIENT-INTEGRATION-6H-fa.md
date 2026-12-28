# مرحله ۶H — قرارداد اتصال جست‌وجو و کاتالوگ به رابط کاربری

**وضعیت:** طراحی و بررسی معماری؛ بدون تغییر کد اجرایی، دیتابیس Production یا انتشار.  
**پایه بررسی:** کد فعلی `src/App.tsx`، `src/admin/catalog.ts`، `src/admin/adminLogic.ts`، `src/utils/bookLogic.ts`، `src/types.ts` و کامپوننت‌های کارت و فیلتر.  
**شاخه:** `design/persian-search-client-integration-6h-20261228`

## ۱. مسئله‌ای که باید حل شود

در وضعیت فعلی، `fetchDatabaseCatalog` همه کتاب‌های published را با تمام فیلدها و متن کامل فصل‌ها در یک درخواست می‌گیرد. سپس `App.tsx` کل کاتالوگ را در حافظه نگه می‌دارد و جست‌وجو، فیلتر، پیشنهادها، دسته‌ها و مرتب‌سازی را روی آرایه کامل اجرا می‌کند.

RPC مرحله ۶G برای جست‌وجوی relevance نمونه موفقی است، اما قرارداد فعلی آن هنوز جایگزین کامل این رفتار نیست:
- projection RPC فعلی فقط id، title، author، category، tags، summary_excerpt و original_title را برمی‌گرداند.
- کارت فعلی علاوه بر این‌ها به cover، accentColor، readTime، publishYear، flags، progress شخصی و تعداد فصل نیاز دارد.
- فیلترهای category، tag، بازه سال و حداکثر زمان مطالعه و sortهای title/newest/oldest/shortest در UI وجود دارند.
- query خالی در RPC فعلی بر اساس id مرتب می‌شود، اما کاتالوگ فعلی با sort_order سپس id مرتب می‌شود.
- پیشنهادهای زنده فعلی از عنوان، نویسنده، دسته و برچسب کل کاتالوگ ساخته می‌شوند؛ پیشنهاد از صفحه اول نتایج معادل آن نیست.

بنابراین RPC مرحله ۶G نباید بدون تکمیل قرارداد و پوشش رفتارها مستقیماً به UI متصل شود.

## ۲. قرارداد سه‌لایه داده

### A) BookListItem — داده سبک کارت و فهرست

فیلدهای پیشنهادی:
- هویت و مسیر: `id`, `slug`, `title`, `author`
- دسته‌بندی: `category`, `tags`
- جلد: `cover_url`, `accent_color`
- نشان‌های محتوایی: `is_editor_choice`, `is_classic`, `is_new`, `is_book_of_day`
- اطلاعات نمایشی: `publish_year`, `summary_excerpt`, `chapter_count`, `read_time_minutes`
- مرتب‌سازی کاتالوگ: `sort_order`

قواعد:
- هرگز متن فصل‌ها یا آرایه کامل chapters در فهرست برنگردد.
- excerpt فقط برای نمایش کارت است و جایگزین summary کامل نیست.
- `chapter_count` و `read_time_minutes` باید از منبع اصلی محاسبه و با تغییر کتاب/فصل همگام شوند.
- فرمول زمان مطالعه باید دقیقاً با `readTimeFor` فعلی حفظ شود: مجموع واژه‌های summary، main_idea، suitable_for، key_points، practical_actions و عنوان/متن فصل‌ها تقسیم بر ۱۶۰ و گرد کردن با حداقل ۱ دقیقه. این منطق باید یک مرجع واحد داشته باشد و با fixtureهای TypeScript آزموده شود.
- `cover_url` خالی و `accent_color` باید با fallback فعلی BookCover سازگار باشند.

### B) BookDetail — جزئیات یک کتاب

شامل فراداده کامل کتاب به‌علاوه:
- `summary`, `main_idea`, `suitable_for`
- `key_points`, `practical_actions`
- فهرست metadata فصل‌ها: `id`, `chapter_number`, `title`

متن کامل فصل‌ها در پاسخ BookDetail قرار نگیرد.

### C) BookChapterContent — متن یک فصل

فقط هنگام ورود به مطالعه یا درخواست فصل:
- `book_id`, `chapter_number`, `title`, `content`

فصل بعدی هنگام نیاز دریافت شود؛ از دریافت یک‌باره همه فصل‌ها خودداری شود.

## ۳. قرارداد endpointها / RPCهای موردنیاز

1. **catalog list/search**: ورودی query، category، tag، year_from، year_to، max_read_minutes، sort، page_size و cursor؛ خروجی items، next_cursor، has_more و counts/metadata لازم.
2. **book detail**: دریافت BookDetail برای یک id/slug معتبر.
3. **chapter content**: دریافت متن یک فصل مشخص.
4. **search suggestions**: پیشنهادهای عنوان/نویسنده/دسته/برچسب با همان normalization فارسی؛ نباید فقط از صفحه فعلی ساخته شوند.

می‌توان endpoint اول را با گسترش کنترل‌شده RPC مرحله ۶G پیاده کرد یا برای browse و search مسیرهای جدا ساخت؛ تصمیم نهایی پس از تعریف sort/filter و تست parity گرفته شود. امضای فعلی RPC به‌تنهایی فیلترها و sortهای UI را پوشش نمی‌دهد.

## ۴. مرتب‌سازی و صفحه‌بندی

- جست‌وجوی غیرخالی با relevance: score نزولی، سپس tie-break فارسی دقیقاً هم‌ارز TypeScript، سپس id پایدار.
- query خالی و sort پیش‌فرض کاتالوگ: `sort_order ASC, id ASC`.
- sortهای title/newest/oldest/shortest باید ترتیب قطعی و cursor مستقل از query/filter/sort داشته باشند.
- cursor باید به query نرمال‌شده، فیلترها و sort متصل باشد؛ تغییر هرکدام cursor قبلی را نامعتبر کند.
- page size اولیه ۲۴ و سقف محافظه‌کارانه ۵۰ حفظ شود.
- تغییر داده بین درخواست‌های cursor باید در قرارداد مستند باشد؛ cursor چند درخواست را به snapshot تراکنشی تبدیل نمی‌کند.

## ۵. سازگاری با قابلیت‌های موجود

| قابلیت فعلی | الزام مهاجرت |
|---|---|
| کارت کتاب | BookListItem باید همه داده‌های نمایشی کارت را داشته باشد |
| جست‌وجوی فارسی | normalization، typo tolerance، وزن‌ها و ranking بدون افت |
| فیلترها و sortها | category/tag/year/read time و همه sortهای فعلی |
| دسته‌ها و شمارنده‌ها | تعدادها باید از کل مجموعه فیلترشده بیایند، نه فقط صفحه جاری |
| علاقه‌مندی/خوانده‌شده/باید بخوانم/دانلود | وضعیت شخصی localStorage با id حفظ شود |
| ادامه مطالعه، نشانک، یادداشت، هایلایت و sync | هیچ‌کدام با fetch صفحه‌ای بازنویسی یا پاک نشوند |
| جزئیات و مطالعه | دریافت on-demand؛ متن فصل فقط هنگام نیاز |
| اشتراک‌گذاری URL | بازکردن مستقیم کتاب باید ابتدا detail لازم را resolve کند |
| PWA و offline | فقط کتاب/فصل‌های انتخاب‌شده برای offline ذخیره شوند؛ cache با نسخه/شناسه پایدار |
| fallback catalog | تا پایان rollout، fallback فعلی در دسترس بماند |

**نکته معماری:** نباید BookListItem ناقص را به‌عنوان `Book` کامل جا بزنیم. بهتر است نوع و props کامپوننت‌های list از مدل detail جدا شوند یا adapter صریحی داشته باشیم که نبود detail را پنهان نکند.

## ۶. ترتیب مهاجرت پیشنهادی

1. تثبیت قرارداد و آزمون‌های parity برای فهرست، فیلتر، sort، suggestions و زمان مطالعه.
2. ساخت client data layer مستقل با توابع list/detail/chapter/suggestions؛ بدون تغییر رفتار UI.
3. اتصال یک مسیر محدود و قابل بازگشت در حالت feature flag؛ fallback فعلی حفظ شود.
4. مهاجرت صفحه‌بندی فهرست و جست‌وجو؛ سپس جزئیات و فصل‌ها به‌صورت on-demand.
5. regression برای localStorage، sync، share URL، PWA/offline و تمام تب‌ها.
6. فعال‌سازی گسترده فقط پس از آزمون و تأیید جداگانه.

## ۷. معیارهای پذیرش پیش از اتصال واقعی

- parity نتایج و ترتیب جست‌وجو با TypeScript روی corpus ثابت و queryهای چندواژه‌ای.
- برابری رفتار تمام sortها و فیلترها با رفتار فعلی.
- عدم تکرار/جاافتادگی در پیمایش cursor و رد cursor نامنطبق.
- کارت‌ها بدون fetch متن فصل render شوند.
- جزئیات و فصل‌ها فقط در زمان نیاز بارگیری شوند.
- زمان مطالعه با `readTimeFor` فعلی دقیقاً برابر باشد.
- وضعیت‌های شخصی و داده‌های localStorage پس از refresh و ورود/خروج حفظ شوند.
- حالت offline و fallback در خطای شبکه کار کنند.
- هیچ regression در TypeScript، Bun tests و production build.

## ۸. مرز ایمنی

- این مرحله فقط سند طراحی است.
- هیچ SQL یا migration به Supabase Production ارسال نمی‌شود.
- هیچ schema، RPC، policy، extension یا داده Production تغییر نمی‌کند.
- هیچ frontend، deployment یا تنظیم feature flag تغییر نمی‌کند.
- PRهای stacked مراحل قبلی همچنان Draft و ادغام‌نشده باقی می‌مانند.

## ۹. گام بعد — مرحله ۶I

ابتدا قرارداد این سند را به تست‌های contract و fixture تبدیل کنیم؛ سپس data client مستقل را در شاخه‌ای جدا بسازیم، بدون اینکه هنوز مسیر اصلی UI یا Production را عوض کنیم.
