# مرحله ۶L دیباچه — انتقال تابع مدیر به schema خصوصی

## هدف

تابع بررسی عضویت مدیر از schema عمومی `public` به schema غیرقابل‌نمایش در PostgREST با نام `private` منتقل می‌شود. سیاست‌های RLS کتاب‌ها، فصل‌ها، اطلاعات فهرست و فایل‌های جلد به تابع جدید متصل می‌شوند. RPC ذخیره کتاب همچنان `SECURITY INVOKER` می‌ماند.

## شرط مهم پیش از انتشار Production

در Supabase Dashboard → API باید تأیید شود که schema با نام `private` در فهرست **Exposed schemas** وجود ندارد. این schema را به فهرست schemaهای قابل‌دسترسی از Data API اضافه نکنید.

به‌دلیل نحوه اجرای RLS در PostgreSQL، نقش‌های `anon` و `authenticated` برای ارزیابی policyها به مجوز `USAGE` روی schema و `EXECUTE` روی تابع نیاز دارند. این مجوزها به‌تنهایی تابع را از طریق PostgREST قابل‌فراخوانی نمی‌کنند؛ مشروط بر اینکه schema در Exposed schemas نباشد.

تابع جدید با `SECURITY DEFINER`، مالک `postgres` و `SET search_path = ''` ساخته می‌شود و تمام ارجاع‌های آن schema-qualified هستند. اجرای تابع فقط برای نقش‌هایی مجاز است که policyهای RLS به آن نیاز دارند.

## فایل‌ها

- `supabase/migrations/20261228130000_dibacheh_private_admin_helper.sql`: migration پیشنهادی Production؛ هنوز روی هیچ پروژه زنده‌ای اجرا نشده است.
- `supabase/prototypes/security/00-bootstrap.sql`: ساخت نقش‌ها و شبیه‌ساز حداقلی auth/storage برای PostgreSQL موقت.
- `supabase/prototypes/security/01-private-admin-helper.test.sql`: بررسی حذف تابع عمومی، تنظیمات تابع خصوصی، مجوزها، هر ۱۳ policy، خواندن عمومی، محدودیت کاربر غیرمدیر، دسترسی مدیر، RPC ذخیره کتاب و بارگذاری جلد.
  
## ترتیب آزمون

فقط در PostgreSQL 17 موقت GitHub Actions:

1. اجرای `00-bootstrap.sql`
2. اجرای migration پایه `20261227193800_dibacheh_admin_books.sql`
3. اجرای migration پیشنهادی `20261228130000_dibacheh_private_admin_helper.sql`
4. اجرای `01-private-admin-helper.test.sql`

این آزمون به Supabase Production وصل نمی‌شود. تنظیمات Auth نیز در این PR تغییر نمی‌کند.

## شروط عبور به Production

- موفقیت کامل آزمون PostgreSQL.
- بازبینی migration و هر ۱۳ policy تغییرکرده.
- تأیید دستی اینکه `private` در Exposed schemas نیست.
- تهیه backup و برنامه rollback.
- تأیید صریح جداگانه پیش از اجرای migration در Production.
- بررسی مجدد رفتار کاربر مهمان، کاربر عادی، مدیر، RPC ذخیره کتاب و Storage پس از انتشار.

## محدودیت آزمون

این fixture رفتار SQL و RLS را با تابع شبیه‌ساز `auth.uid()` آزمایش می‌کند و جایگزین آزمون یکپارچه با JWT واقعی Supabase و PostgREST نیست. قابلیت محافظت در برابر رمزهای افشاشده نیز موضوع جداگانه‌ای است و در این مرحله هنوز تغییر نکرده است.


## وضعیت اجرای CI

آزمون اختصاصی امنیت در workflow جداگانه اجرا می‌شود تا هر بار اجرای تست‌های امنیتی، benchmark حجیم ۱۰هزار کتاب را دوباره اجرا نکند.
