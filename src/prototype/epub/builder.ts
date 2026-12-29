import JSZip from 'jszip';

export type EpubSection = {
  id: string;
  title: string;
  /** Paragraphs and simple lists; text is always escaped, never raw HTML. */
  blocks: Array<{ type: 'paragraph'; text: string } | { type: 'heading'; text: string } | { type: 'list'; items: string[]; ordered?: boolean }>;
  epubType?: string;
  includeInToc?: boolean;
};

export type EpubBookInput = {
  bookId: string;
  version: string;
  title: string;
  author: string;
  language: 'fa';
  identifier: string;
  modified: string;
  description: string;
  publisher?: string;
  originalTitle?: string;
  publishYear?: number;
  category?: string;
  cover: { title: string; subtitle: string; footer: string; background: string; accent: string; alt: string };
  sections: EpubSection[];
  includeNcx?: boolean;
};

export const escapeXml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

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
li { margin-bottom: 0.6em; }
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { display: block; max-width: 100%; max-height: 92vh; width: auto; height: auto; margin: 0 auto; object-fit: contain; }
nav ol { line-height: 2.1; }
a { color: #17365d; }
.summary-label { border: 2px solid #d9b45b; border-radius: 16px; padding: 0.8em 1em; background: #fff8e6; }
`;

const coverSvg = (book: EpubBookInput) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800" viewBox="0 0 1200 1800" role="img" aria-labelledby="title desc">
  <title id="title">${escapeXml(book.cover.alt)}</title>
  <desc id="desc">جلد ساخته‌شدهٔ دیباچه؛ بدون استفاده از جلد ناشر</desc>
  <rect width="1200" height="1800" fill="${escapeXml(book.cover.background)}" />
  <rect x="90" y="90" width="1020" height="1620" fill="none" stroke="${escapeXml(book.cover.accent)}" stroke-width="10" />
  <circle cx="600" cy="500" r="170" fill="none" stroke="${escapeXml(book.cover.accent)}" stroke-width="18" />
  <path d="M600 350 C530 420 450 445 370 430 L370 680 C450 665 530 690 600 760 C670 690 750 665 830 680 L830 430 C750 445 670 420 600 350 Z" fill="#f7ead0" />
  <path d="M600 350 L600 760" stroke="${escapeXml(book.cover.background)}" stroke-width="12" />
  <text x="600" y="1030" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="104" font-weight="700" fill="#ffffff">${escapeXml(book.cover.title)}</text>
  <text x="600" y="1170" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="54" fill="${escapeXml(book.cover.accent)}">${escapeXml(book.cover.subtitle)}</text>
  <text x="600" y="1450" text-anchor="middle" direction="rtl" font-family="Tahoma, Arial, sans-serif" font-size="48" fill="#ffffff">${escapeXml(book.cover.footer)}</text>
</svg>
`;

const sectionXhtml = (section: EpubSection) =>
  xhtml(
    section.title,
    `    <section epub:type="${escapeXml(section.epubType || 'chapter')}" id="${escapeXml(section.id)}">
      <h1>${escapeXml(section.title)}</h1>
${section.blocks
  .map((block) => {
    if (block.type === 'heading') return `      <h2>${escapeXml(block.text)}</h2>`;
    if (block.type === 'list') {
      const tag = block.ordered ? 'ol' : 'ul';
      return `      <${tag}>\n${block.items.map((item) => `        <li>${escapeXml(item)}</li>`).join('\n')}\n      </${tag}>`;
    }
    return block.text
      .split(/\n{2,}/)
      .map((paragraph) => `      <p>${escapeXml(paragraph.trim()).replaceAll('\n', '<br />')}</p>`)
      .join('\n');
  })
  .join('\n')}
    </section>`,
  );

export function buildEpubFiles(book: EpubBookInput): Record<string, string> {
  const tocSections = book.sections.filter((section) => section.includeInToc !== false);
  const nav = xhtml(
    'فهرست',
    `    <nav epub:type="toc" id="toc">
      <h1>فهرست</h1>
      <ol>
${tocSections.map((section) => `        <li><a href="${section.id}.xhtml">${escapeXml(section.title)}</a></li>`).join('\n')}
      </ol>
    </nav>
    <nav epub:type="landmarks" hidden="hidden">
      <ol>
        <li><a epub:type="cover" href="cover.xhtml">جلد</a></li>
        <li><a epub:type="toc" href="nav.xhtml">فهرست</a></li>
        <li><a epub:type="bodymatter" href="${book.sections[0].id}.xhtml">آغاز کتاب</a></li>
      </ol>
    </nav>`,
  );
  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="fa" dir="rtl">
  <head>
    <meta name="dtb:uid" content="${escapeXml(book.identifier)}" />
    <meta name="dtb:depth" content="1" />
    <meta name="dtb:totalPageCount" content="0" />
    <meta name="dtb:maxPageNumber" content="0" />
  </head>
  <docTitle><text>${escapeXml(book.title)}</text></docTitle>
  <docAuthor><text>${escapeXml(book.author)}</text></docAuthor>
  <navMap>
${tocSections
  .map(
    (section, index) => `    <navPoint id="nav-${index + 1}" playOrder="${index + 1}">
      <navLabel><text>${escapeXml(section.title)}</text></navLabel>
      <content src="${section.id}.xhtml" />
    </navPoint>`,
  )
  .join('\n')}
  </navMap>
</ncx>
`;
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="fa" dir="rtl">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${escapeXml(book.identifier)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    ${book.originalTitle ? `<dc:title id="original-title" xml:lang="en">${escapeXml(book.originalTitle)}</dc:title>\n    <meta refines="#original-title" property="title-type">subtitle</meta>` : ''}
    <dc:creator id="creator">${escapeXml(book.author)}</dc:creator>
    <meta refines="#creator" property="role" scheme="marc:relators">aut</meta>
    <dc:language>fa</dc:language>
    <dc:publisher>${escapeXml(book.publisher || 'دیباچه')}</dc:publisher>
    ${book.publishYear ? `<dc:date>${book.publishYear}</dc:date>` : ''}
    ${book.category ? `<dc:subject>${escapeXml(book.category)}</dc:subject>` : ''}
    <dc:description>${escapeXml(book.description)}</dc:description>
    <meta property="dcterms:modified">${escapeXml(book.modified)}</meta>
    <meta name="dibacheh:epub-version" content="${escapeXml(book.version)}" />
    <meta name="dibacheh:book-id" content="${escapeXml(book.bookId)}" />
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />
    ${book.includeNcx ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml" />' : ''}
    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml" />
    <item id="cover-image" href="cover.svg" media-type="image/svg+xml" properties="cover-image" />
    <item id="styles" href="styles.css" media-type="text/css" />
${book.sections.map((section) => `    <item id="${section.id}" href="${section.id}.xhtml" media-type="application/xhtml+xml" />`).join('\n')}
  </manifest>
  <spine page-progression-direction="rtl"${book.includeNcx ? ' toc="ncx"' : ''}>
    <itemref idref="cover-page" linear="yes" />
    <itemref idref="nav" linear="yes" />
${book.sections.map((section) => `    <itemref idref="${section.id}" />`).join('\n')}
  </spine>
</package>
`;
  return {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>
`,
    'OEBPS/content.opf': opf,
    'OEBPS/nav.xhtml': nav,
    ...(book.includeNcx ? { 'OEBPS/toc.ncx': ncx } : {}),
    'OEBPS/cover.xhtml': xhtml('جلد', `    <section class="cover" epub:type="cover">\n      <img src="cover.svg" alt="${escapeXml(book.cover.alt)}" />\n    </section>`),
    'OEBPS/cover.svg': coverSvg(book),
    'OEBPS/styles.css': styles,
    ...Object.fromEntries(book.sections.map((section) => [`OEBPS/${section.id}.xhtml`, sectionXhtml(section)])),
  };
}

export async function generateEpub(book: EpubBookInput): Promise<Uint8Array> {
  const zip = new JSZip();
  const fixedDate = new Date(book.modified);
  for (const [path, content] of Object.entries(buildEpubFiles(book))) {
    zip.file(path, content, {
      compression: path === 'mimetype' ? 'STORE' : 'DEFLATE',
      date: fixedDate,
      createFolders: false,
    });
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
