# قرارداد خروجی محتوای کتاب دیباچه

نسخه: 1.0.0  
وضعیت: قرارداد طراحی؛ هنوز به کد اعتبارسنجی متصل نشده است.

## ۱. ساختار پوشه هر کتاب
~~~text
<category>/<book-slug>/
├── metadata.json
├── introduction.md
├── summary.md
├── chapters/
│   ├── section-01.md
│   └── section-02.md
├── key-points.md
├── practical-actions.md
├── suitable-for.md
├── sources.md
├── quality-report.json
└── assets/
    ├── cover.webp
    └── cover-thumbnail.webp
~~~

تصویر اختیاری است. اگر تصویر مجاز و مرتبط در دسترس نیست، تصویر جعلی نساز و نبود تصویر را ثبت کن. اگر فهرست واقعی کتاب تأیید نشده، بخش‌ها را «موضوعی» بنام، نه فصل اصلی.

## ۲. قرارداد metadata.json
نمونه مفهومی؛ مقدار نامعلوم باید null باشد، نه حدس:

~~~json
{
  "schema_version": "1.0.0",
  "book_slug": "deep-work",
  "title_fa": "کار عمیق",
  "title_original": "Deep Work",
  "authors": ["Cal Newport"],
  "translator": null,
  "publisher": null,
  "publication_year": 2016,
  "edition": null,
  "isbn": null,
  "language": "en",
  "category": "personal-development",
  "tags": ["تمرکز", "بهره‌وری"],
  "content_language": "fa",
  "source_access": "verified_excerpt",
  "rights_review": "pending",
  "content_status": "draft",
  "prompt_version": "1.0.0",
  "generated_at": null,
  "reviewed_at": null,
  "cover": {
    "kind": "generated",
    "source_url": null,
    "license": null,
    "alt_fa": "تصویر مفهومی مرتبط با تمرکز و کار عمیق"
  }
}
~~~

مقادیر source_access، rights_review و content_status مفهومی‌اند؛ هنگام اتصال باید با schema و constraintهای واقعی دیتابیس تطبیق داده شوند.

## ۳. الزامات فایل‌ها

### introduction.md
معرفی کوتاه اثر، نویسنده، زمینه، موضوع محوری و مخاطب؛ بدون ادعای بی‌منبع درباره شهرت، فروش یا تأثیرگذاری.

### summary.md
خلاصه مستقل و منسجم شامل مسئله اصلی، ایده محوری، استدلال یا مسیر کتاب و نتیجه. دیدگاه نویسنده از تحلیل دیباچه جدا باشد. متن نباید جایگزین مطالعه اثر شود.

### chapters/section-XX.md
عنوان بخش، ایده‌ها، توضیح مفاهیم، مثال/شواهد منبع‌دار و ارتباط با ایده اصلی. تنها با فهرست مطالب تأییدشده از عنوان «فصل» استفاده کن.

### key-points.md
نکته‌های مستقل و غیرتکراری همراه توضیح کوتاه و پیوند به منبع یا بخش مرتبط.

### practical-actions.md
تمرین‌های کوچک و روشن، شرایط اجرا و مشخص‌کردن اینکه هر مورد مستقیماً از کتاب است یا پیشنهاد کاربردی دیباچه. از توصیه تخصصی پزشکی، حقوقی یا مالی شخصی پرهیز کن.

### suitable-for.md
مخاطب مناسب، پیش‌نیازها، محدودیت‌ها و نقدها؛ بدون وعده نتیجه قطعی.

### sources.md
برای هر منبع شناسه، عنوان، نویسنده/سازمان، نوع، URL/شناسه، تاریخ دسترسی، بخش پشتیبانی‌شده و محدودیت ثبت شود. منابع استفاده‌شده از منابع صرفاً پیشنهادی جدا باشند.

### quality-report.json
نسخه گیت کیفیت، امتیاز هر معیار، نتیجه گیت‌های حیاتی، خطاهای باز، تصمیم نهایی، دلیل ارجاع انسانی و شناسه منابع را نگه دارد.

~~~json
{
  "schema_version": "1.0.0",
  "overall_score": 0,
  "hard_gates": {
    "book_identity_verified": false,
    "source_sufficiency": false,
    "rights_cleared": false,
    "no_fabricated_claims": false,
    "content_complete": false
  },
  "scores": {
    "source_quality": 0,
    "factual_accuracy": 0,
    "coverage_and_structure": 0,
    "originality_and_rights": 0,
    "persian_quality": 0,
    "reader_value": 0,
    "metadata_and_assets": 0
  },
  "decision": "needs_review",
  "issues": [],
  "reviewer_notes": []
}
~~~

## ۴. قواعد ذخیره‌سازی
- slug فقط حروف کوچک لاتین، عدد و خط تیره؛ پایدار و یکتا.
- شناسه کتاب پایدار باشد؛ تغییر عنوان نباید کتاب تازه بسازد.
- فایل‌ها UTF-8 و Markdown استاندارد باشند.
- فایل خالی یا placeholder محتوای کامل محسوب نمی‌شود.
- metadata و فایل‌ها باید به شناسه همان کتاب قابل تطبیق باشند.
- تولید مجدد باید نسخه تازه بسازد یا سیاست نسخه‌بندی روشن داشته باشد؛ محتوای منتشرشده بی‌صدا overwrite نشود.
