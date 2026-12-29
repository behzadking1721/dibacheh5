import JSZip from 'jszip';

export const SAMPLE_EPUB = {
  bookId: 'dibacheh-prose-prototype-sample',
  version: '1.0.0',
  title: 'سفر کوچکِ خواندن',
  author: 'دیباچه',
  language: 'fa',
  identifier: 'urn:uuid:7d6f0f52-8f6d-4f6d-9c2d-202612290001',
  modified: '2026-12-29T00:00:00Z',
} as const;

type Chapter = {
  id: string;
  title: string;
  paragraphs: string[];
};

const repeat = (paragraph: string, count: number) => Array.from({ length: count }, () => paragraph);

export const SAMPLE_CHAPTERS: Chapter[] = [
  {
    id: 'chapter-1',
    title: 'فصل یکم: آغاز راه',
    paragraphs: [
      'این کتاب نمونه برای آزمودن کتابخوان فارسی دیباچه ساخته شده است؛ متنی مستقل که بیرون از دیباچه هم باید در کتابخوان‌های استاندارد باز شود. در همین بند، نیم‌فاصله، نشانه‌های «نقل‌قول»، پرسش؟ و تعجب! کنار هم آمده‌اند تا شکل واقعی خواندن دیده شود.',
      'اعداد فارسی ۱۲۳ و ۴۵۶ در کنار اعداد لاتین 123 و 456 قرار گرفته‌اند. نام Prose Reader و واژه EPUB نیز در میان جمله فارسی آمده است تا جهت متن هنگام ترکیب فارسی و English به‌درستی آزموده شود.',
      ...repeat(
        'خواندن آرام از یک انتخاب کوچک شروع می‌شود: صفحه‌ای روشن، خطی خوانا و زمانی کوتاه که هر روز تکرار شود. وقتی متن راست‌به‌چپ است، چشم باید بدون مکث از پایان یک سطر به آغاز سطر بعد برگردد و نشانه‌گذاری نباید ریتم جمله را به هم بزند.',
        8,
      ),
      'در پایان فصل یکم، واژهٔ «چراغ‌راه» برای جست‌وجوی دقیق در کتابخوان قرار گرفته است.',
    ],
  },
  {
    id: 'chapter-2',
    title: 'فصل دوم: نشانه‌گذاری و حافظه',
    paragraphs: [
      'هایلایت خوب فقط رنگی‌کردن یک جمله نیست؛ نشانی دقیق آن جمله است. اگر اندازهٔ قلم یا پهنای صفحه عوض شود، نشانی باید همچنان همان واژه‌ها را پیدا کند. برای همین، موقعیت مطالعه و یادداشت‌ها با CFI نگه داشته می‌شوند، نه با شمارهٔ صفحه.',
      'نشانک نیز باید به نسخهٔ مشخصی از کتاب وصل باشد. اگر متن کتاب اصلاح شود، نسخه یا هش فایل تغییر می‌کند و موقعیت‌های قدیمی نباید بی‌بررسی روی متن تازه نشانده شوند.',
      ...repeat(
        'یادداشت شخصی، گفت‌وگوی خواننده با کتاب است. گاهی یک جمله کوتاه در حاشیه، ماه‌ها بعد معنای تازه‌ای پیدا می‌کند؛ به شرط آنکه همان جمله، در همان نسخه از کتاب، دوباره پیدا شود.',
        8,
      ),
      'عدد ۱۴۰۵ و تاریخ 2026-12-29 در این فصل آمده‌اند تا نمایش تاریخ و عدد در متن فارسی بررسی شود.',
    ],
  },
  {
    id: 'chapter-3',
    title: 'فصل سوم: جست‌وجو در متن',
    paragraphs: [
      'جست‌وجو باید خواننده را مستقیم به جای درست ببرد. عبارت «کتابخانهٔ کوچک» در این فصل آمده است تا نتیجهٔ جست‌وجو و رفتن به موقعیت آن آزمایش شود.',
      'در متن فارسی، تفاوت ی و ي یا ک و ك می‌تواند نتیجه را تغییر دهد؛ همچنین نیم‌فاصله با فاصلهٔ معمولی یکی نیست. نمونهٔ حاضر این محدودیت را پنهان نمی‌کند تا در مرحلهٔ بعد برای نرمال‌سازی جست‌وجو تصمیم دقیق گرفته شود.',
      ...repeat(
        'وقتی کتاب بزرگ‌تر می‌شود، فهرست و جست‌وجو از تزئین صفحه به ابزار اصلی تبدیل می‌شوند. خواننده باید بداند کجاست، چقدر مانده است و چطور بدون گم‌کردن جای خود به فصل دیگری برود.',
        8,
      ),
    ],
  },
  {
    id: 'chapter-4',
    title: 'فصل چهارم: ادامهٔ مطالعه',
    paragraphs: [
      'ادامهٔ مطالعه یعنی کتاب، خواننده را به همان جای قبلی برگرداند؛ نه به ابتدای فصل و نه به صفحه‌ای تقریبی. این نمونه برای سنجش همین رفتار ساخته شده است.',
      'در نسخهٔ نهایی، یادداشت، هایلایت، نشانک و موقعیت مطالعه به حساب کاربر و شناسهٔ کتاب وصل می‌شوند و بین دستگاه‌ها می‌مانند. در این نمونهٔ آزمایشی، داده فقط در همین مرورگر نگه داشته می‌شود.',
      ...repeat(
        'پایان یک کتاب نمونه، آغاز تصمیمی روشن است: اگر متن فارسی، ورق‌زدن راست‌به‌چپ، جست‌وجو و نشانه‌گذاری درست کار کنند، می‌توان کتابخوان تازه را با اطمینان بیشتری کنار کتابخوان فعلی نگه داشت و سپس دربارهٔ جایگزینی تصمیم گرفت.',
        8,
      ),
      'پایان نمونهٔ «سفر کوچکِ خواندن»؛ نسخهٔ ۱٫۰٫۰.',
    ],
  },
];

const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="fa" xml:lang="fa" dir="rtl">
  <head>
    <title>${escapeXml(title)}</title>
    <meta charset="utf-8" />
    <link rel="stylesheet" type="text/css" href="styles.css" />
  </head>
  <body>
${body}
  </body>
</html>
`;

const coverSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800" viewBox="0 0 1200 1800" role="img" aria-labelledby="title desc">
  <title id="title">جلد سفر کوچک خواندن</title>
  <desc id="desc">جلد نمونه کتاب فارسی دیباچه</desc>
  <rect width="1200" height="1800" fill="#17365d" />
  <rect x="90" y="90" width="1020" height="1620" fill="none" stroke="#d9b45b" stroke-width="10" />
  <circle cx="600" cy="560" r="190" fill="none" stroke="#d9b45b" stroke-width="18" />
  <path d="M600 390 C520 470 430 500 340 480 L340 760 C430 740 520 770 600 850 C680 770 770 740 860 760 L860 480 C770 500 680 470 600 390 Z" fill="#f7ead0" />
  <path d="M600 390 L600 850" stroke="#17365d" stroke-width="12" />
  <text x="600" y="1120" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="104" font-weight="700" fill="#ffffff">سفر کوچکِ خواندن</text>
  <text x="600" y="1280" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="54" fill="#d9b45b">نمونهٔ کتابخوان فارسی دیباچه</text>
  <text x="600" y="1510" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="46" fill="#ffffff">دیباچه</text>
</svg>
`;

const styles = `@charset "utf-8";
html { direction: rtl; }
body {
  direction: rtl;
  font-family: Tahoma, Arial, sans-serif;
  line-height: 2;
  margin: 5%;
  text-align: justify;
}
h1, h2 { line-height: 1.7; text-align: right; }
p { margin: 0 0 1em; text-indent: 0; }
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { display: block; max-width: 100%; max-height: 92vh; width: auto; height: auto; margin: 0 auto; object-fit: contain; }
nav ol { line-height: 2.1; }
a { color: #17365d; }
`;

const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>
`;

const navXhtml = xhtml(
  'فهرست',
  `    <nav epub:type="toc" id="toc">
      <h1>فهرست</h1>
      <ol>
${SAMPLE_CHAPTERS.map((chapter) => `        <li><a href="${chapter.id}.xhtml">${escapeXml(chapter.title)}</a></li>`).join('\n')}
      </ol>
    </nav>
    <nav epub:type="landmarks" hidden="hidden">
      <ol>
        <li><a epub:type="cover" href="cover.xhtml">جلد</a></li>
        <li><a epub:type="toc" href="nav.xhtml">فهرست</a></li>
        <li><a epub:type="bodymatter" href="chapter-1.xhtml">آغاز کتاب</a></li>
      </ol>
    </nav>`,
);

const coverXhtml = xhtml(
  'جلد',
  `    <section class="cover" epub:type="cover">
      <img src="cover.svg" alt="جلد سفر کوچک خواندن" />
    </section>`,
);

const chapterXhtml = (chapter: Chapter) =>
  xhtml(
    chapter.title,
    `    <section epub:type="chapter" id="${chapter.id}">
      <h1>${escapeXml(chapter.title)}</h1>
${chapter.paragraphs.map((paragraph) => `      <p>${escapeXml(paragraph)}</p>`).join('\n')}
    </section>`,
  );

const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="fa" dir="rtl">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${SAMPLE_EPUB.identifier}</dc:identifier>
    <dc:title>${escapeXml(SAMPLE_EPUB.title)}</dc:title>
    <dc:creator id="creator">${escapeXml(SAMPLE_EPUB.author)}</dc:creator>
    <meta refines="#creator" property="role" scheme="marc:relators">aut</meta>
    <dc:language>fa</dc:language>
    <dc:publisher>دیباچه</dc:publisher>
    <dc:description>کتاب نمونهٔ فارسی برای آزمودن EPUB استاندارد و کتابخوان دیباچه؛ نسخه ${SAMPLE_EPUB.version}.</dc:description>
    <meta property="dcterms:modified">${SAMPLE_EPUB.modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />
    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml" />
    <item id="cover-image" href="cover.svg" media-type="image/svg+xml" properties="cover-image" />
    <item id="styles" href="styles.css" media-type="text/css" />
${SAMPLE_CHAPTERS.map((chapter) => `    <item id="${chapter.id}" href="${chapter.id}.xhtml" media-type="application/xhtml+xml" />`).join('\n')}
  </manifest>
  <spine page-progression-direction="rtl">
    <itemref idref="cover-page" linear="yes" />
    <itemref idref="nav" linear="yes" />
${SAMPLE_CHAPTERS.map((chapter) => `    <itemref idref="${chapter.id}" />`).join('\n')}
  </spine>
</package>
`;

export const SAMPLE_EPUB_FILES: Record<string, string> = {
  'mimetype': 'application/epub+zip',
  'META-INF/container.xml': containerXml,
  'OEBPS/content.opf': contentOpf,
  'OEBPS/nav.xhtml': navXhtml,
  'OEBPS/cover.xhtml': coverXhtml,
  'OEBPS/cover.svg': coverSvg,
  'OEBPS/styles.css': styles,
  ...Object.fromEntries(SAMPLE_CHAPTERS.map((chapter) => [`OEBPS/${chapter.id}.xhtml`, chapterXhtml(chapter)])),
};

const FIXED_DATE = new Date('2026-12-29T00:00:00Z');

export async function generateSampleEpub(): Promise<Uint8Array> {
  const zip = new JSZip();
  const add = (path: string, content: string, compression: 'STORE' | 'DEFLATE' = 'DEFLATE') => {
    zip.file(path, content, { compression, date: FIXED_DATE, createFolders: false });
  };

  for (const [path, content] of Object.entries(SAMPLE_EPUB_FILES)) {
    add(path, content, path === 'mimetype' ? 'STORE' : 'DEFLATE');
  }

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
    mimeType: 'application/epub+zip',
    platform: 'UNIX',
  });
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
