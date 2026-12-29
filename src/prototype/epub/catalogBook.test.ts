import { describe, expect, test } from 'bun:test';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { ATOMIC_HABITS_BOOK, ATOMIC_HABITS_EPUB_FILES, ATOMIC_HABITS_INPUT, generateAtomicHabitsEpub } from './catalogBook';
import { sha256Hex } from './builder';
import { resolvePrototypeBook } from '../books';
import { prototypeStorageKey } from '../storage';

describe('Atomic Habits Dibacheh summary EPUB', () => {
  test('preserves the real catalog book and all six chapters', async () => {
    expect(ATOMIC_HABITS_BOOK.title).toBe('عادات اتمی');
    expect(ATOMIC_HABITS_BOOK.chapters).toHaveLength(6);
    const all = Object.values(ATOMIC_HABITS_EPUB_FILES).join('\n');
    for (const chapter of ATOMIC_HABITS_BOOK.chapters) {
      expect(all).toContain(chapter.title);
      expect(all).toContain(chapter.content.split('\n')[0]);
    }
    expect(all).toContain(ATOMIC_HABITS_BOOK.summary);
    expect(all).toContain(ATOMIC_HABITS_BOOK.mainIdea!);
    expect(all).toContain(ATOMIC_HABITS_BOOK.suitableFor!);
    for (const item of [...ATOMIC_HABITS_BOOK.keyPoints, ...ATOMIC_HABITS_BOOK.practicalActions!]) expect(all).toContain(item);
    expect(all).toContain('خلاصهٔ فارسی دیباچه است، نه متن کامل کتاب اصلی');
    expect(all).not.toContain('امتیاز');
    expect(all).not.toContain('<script');
  });

  test('is deterministic standard EPUB 3 RTL with NCX and metadata', async () => {
    const first = await generateAtomicHabitsEpub();
    const second = await generateAtomicHabitsEpub();
    expect(second).toEqual(first);
    expect(await sha256Hex(first)).toMatch(/^[a-f0-9]{64}$/);
    const zip = await JSZip.loadAsync(first);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');
    const opf = await zip.file('OEBPS/content.opf')?.async('string');
    expect(opf).toContain('<dc:language>fa</dc:language>');
    expect(opf).toContain('page-progression-direction="rtl"');
    expect(opf).toContain('toc="ncx"');
    expect(opf).toContain(ATOMIC_HABITS_INPUT.identifier);
    expect(opf).toContain('Atomic Habits');
    expect(opf).toContain('dibacheh:epub-version');
    const nav = await zip.file('OEBPS/nav.xhtml')?.async('string');
    for (let i = 1; i <= 6; i += 1) expect(nav).toContain(`chapter-${i}.xhtml`);
    expect(await zip.file('OEBPS/toc.ncx')?.async('string')).toContain('عادات اتمی');
  });

  test('same-origin Preview resources match EPUB source exactly', () => {
    for (const [path, content] of Object.entries(ATOMIC_HABITS_EPUB_FILES)) {
      if (!path.startsWith('OEBPS/')) continue;
      const served = readFileSync(new URL(`../../../public/prototype-epub/atomic-habits/${path}`, import.meta.url), 'utf8');
      expect(served).toBe(content);
    }
  });

  test('route selection and annotation storage are isolated per book', () => {
    expect(resolvePrototypeBook('?page=epub-reader-prototype&book=atomic-habits').key).toBe('atomic-habits');
    expect(resolvePrototypeBook('?page=epub-reader-prototype&book=1').key).toBe('atomic-habits');
    expect(resolvePrototypeBook('?page=epub-reader-prototype').key).toBe('sample');
    const hash = 'a'.repeat(64);
    expect(prototypeStorageKey('dibacheh-book-1-atomic-habits-summary', '1.0.0', hash, 'annotations'))
      .not.toBe(prototypeStorageKey('dibacheh-prose-prototype-sample', '1.0.0', hash, 'annotations'));
  });
});
