# مرحله ۶G — RPC جست‌وجو، cursor و دسترسی

**وضعیت:** نمونه آزمایشی؛ فقط PostgreSQL 17 موقت GitHub Actions.  
**مرز ایمنی:** این فایل‌ها migration نیستند و نباید در Supabase Production اجرا شوند.

## قرارداد RPC

تابع dibacheh_search_prototype.search_books(query, limit, cursor) یک JSON شامل items، next_cursor، has_more و query برمی‌گرداند.

- جست‌وجو فقط روی کتاب‌های published انجام می‌شود.
- حداکثر page size برابر ۵۰ و پیش‌فرض ۲۴ است؛ query حداکثر ۲۰۰ نویسه.
- query خالی، کاتالوگ منتشرشده را به ترتیب شناسه پایدار صفحه‌بندی می‌کند.
- query غیرخالی از candidate retrieval مرحله ۶F استفاده می‌کند و امتیاز نهایی را با search_score مرجع می‌سنجد.
- ترتیب relevance برابر score نزولی، عنوان با ICU Persian collation و سپس شناسه کتاب است.
- cursor نسخه‌دار و به query نرمال‌شده متصل است؛ cursor نامعتبر یا متعلق به query دیگر رد می‌شود.
- cursor فقط position را نگه می‌دارد؛ مجوز دسترسی نیست و RLS همچنان در هر درخواست اعمال می‌شود.
- خروجی فقط فیلدهای کارت را برمی‌گرداند: شناسه، عنوان، نویسنده، دسته، برچسب‌ها، excerpt خلاصه و عنوان اصلی. متن کامل فصل‌ها یا search_fields برگردانده نمی‌شود.

## امنیت نمونه

- تابع SECURITY INVOKER است؛ SECURITY DEFINER استفاده نشده.
- search_path محدود و EXECUTE برای PUBLIC لغو شده؛ نقش‌های تست به‌صورت صریح مجوز می‌گیرند.
- RLS روی منبع کتاب، اسناد جست‌وجو و جدول‌های candidate فعال است.
- نقش anon و authenticated فقط published را می‌بینند.
- نقش admin در تست می‌تواند draft را از منبع بخواند، اما RPC عمومی حتی برای admin نیز فقط published را برمی‌گرداند.
- این نقش‌های ساده PostgreSQL جایگزین آزمون کامل JWT و auth.uid() در Supabase نیستند؛ اتصال واقعی به Supabase باید در مرحله مستقل طراحی و بررسی شود.

## آزمون‌های پذیرش

- مقایسه ترتیب تمام ۲۰ query ثابت با مرجع TypeScript.
- پیمایش چندصفحه‌ای و کنترل شناسه‌های تکراری/جاافتاده.
- query خالی، cursor نامعتبر و cursor با query متفاوت.
- محدودیت page size و سقف طول query.
- بررسی projection برای جلوگیری از نشت متن کامل فصل‌ها.
- آزمون RLS برای anon، authenticated و admin.
- CI همچنان از دیتابیس PostgreSQL 17 موقت استفاده می‌کند.

## محدودیت‌های مهم

- collation ICU باید در CI با خروجی TypeScript parity داشته باشد؛ تست کامل corpus این را کنترل می‌کند.
- داده ثابت ۲۰ کتاب/۱۲۰ فصل است و benchmark مقیاس ۱۰هزار کتاب محسوب نمی‌شود.
- تغییر داده بین دو درخواست صفحه‌بندی می‌تواند مجموعه نتایج را تغییر دهد؛ cursor، snapshot تراکنشی چنددرخواستی نیست.
- هیچ اتصال frontend، RPC در Supabase، migration، extension یا deployment واقعی در این مرحله انجام نمی‌شود.


## نتیجه نهایی آزمون مرحله ۶G — ۲۸ دسامبر ۲۰۲۶

- PostgreSQL Prototype run #82 روی commit نهایی مرحله موفق شد: [run #82](https://github.com/behzadking1721/dibacheh5/actions/runs/52278979473).
- CI عمومی run #95 نیز موفق شد: [run #95](https://github.com/behzadking1721/dibacheh5/actions/runs/52278979619).
- ترتیب تمام ۲۰ query ثابت، با پیمایش چندصفحه‌ای و page size برابر ۴، با خروجی مرجع TypeScript برابر شد؛ در تست‌ها شناسه تکراری یا جاافتاده پیدا نشد.
- یک false positive در candidate retrieval ابتدا به خروجی RPC راه پیدا کرد؛ scoring دقیق صفر را فیلتر نکرده بود. شرط score > 0 به RPC اضافه شد و parity کامل موفق شد.
- RLS برای anon، authenticated و admin با موفقیت اجرا شد: anon و authenticated draft را از منبع نمی‌بینند؛ admin می‌تواند draft را از منبع بخواند؛ RPC حتی برای admin نیز draft را منتشر نمی‌کند.
- cursor خراب و cursor متعلق به query دیگر رد شدند؛ query خالی، محدودیت اندازه صفحه و projection کارت نیز تست شدند.
- نتیجه projection: متن کامل فصل‌ها و search_fields در خروجی کارت وجود ندارد.
- نمونه روی ۲۰ کتاب و ۱۲۰ فصل snapshot ثابت است؛ این نتیجه benchmark مقیاس ۱۰هزار کتاب نیست و آزمون نقش‌های PostgreSQL جایگزین JWT واقعی Supabase نیست.
- هیچ تغییر Production، frontend یا deployment انجام نشد. PR #24 همچنان Draft و ادغام‌نشده است.
