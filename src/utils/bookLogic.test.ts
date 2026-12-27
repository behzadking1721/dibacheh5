import { describe, expect, test } from 'bun:test';
import { allTags, categoryOptions, localDateKey, matchesSearch, mergeCatalog, normalizeFa, readMinutes, safeParse, searchBooks, searchSuggestions } from './bookLogic';
import type { Book } from '../types';

const book = (over: Partial<Book>): Book => ({
  id: 1, title: 'عادات اتمی', author: 'جیمز کلیر', cover: '', category: 'روان‌شناسی',
  readTime: '۱۵ دقیقه', rating: 4.9, publishYear: 2018, isFavorite: false, isRead: false,
  isPurchased: true, price: 0, progress: 0, summary: 'بهبود یک درصدی', tags: ['عادت', 'تمرکز'], keyPoints: ['عادت کوچک'], chapters: [{ id: 1, title: 'قدرت عادات کوچک', content: 'بهبود یک درصدی هر روز' }],
  ...over,
});

describe('normalizeFa / matchesSearch', () => {
  test('Arabic ي/ك and ZWNJ variants match Persian text', () => {
    expect(normalizeFa('روان‌شناسي')).toBe(normalizeFa('روان شناسی'));
    expect(matchesSearch(book({}), 'كلير')).toBe(true);
    expect(matchesSearch(book({}), 'روانشناسی')).toBe(true); // joined form finds ZWNJ text
    expect(matchesSearch(book({}), 'عادات کلیر')).toBe(true);
    expect(matchesSearch(book({}), 'ناموجود')).toBe(false);
  });
});

describe('search ranking, typo tolerance and suggestions', () => {
  const books = [
    book({}),
    book({ id: 2, title: 'کار عمیق', author: 'کال نیوپورت', category: 'کسب‌وکار', tags: ['تمرکز', 'کار'], summary: 'تمرکز بدون حواس‌پرتی', keyPoints: ['کار عمیق'] }),
    book({ id: 3, title: 'قدرت الان', author: 'اکهارت تول', category: 'معنویت', tags: ['آرامش'], summary: 'حضور در لحظه', keyPoints: ['آرامش'] }),
  ];
  test('prefix, tag, chapter and one-typo queries match', () => {
    expect(matchesSearch(books[0], 'عاد')).toBe(true);
    expect(matchesSearch(books[1], 'حواسپرتی')).toBe(true);
    expect(matchesSearch(books[0], 'قدرت عادات')).toBe(true);
    expect(matchesSearch(books[0], 'اتمیی')).toBe(true);
    expect(matchesSearch(books[0], 'ناموجود')).toBe(false);
  });
  test('title matches rank before summary matches', () => {
    expect(searchBooks(books, 'تمرکز').map((b) => b.id)).toEqual([2, 1]);
    expect(searchBooks(books, '')).toHaveLength(3);
  });
  test('suggestions come from titles, authors, categories and tags', () => {
    const labels = searchSuggestions(books, 'تمر').map((s) => s.label);
    expect(labels).toContain('تمرکز');
    expect(searchSuggestions(books, 'کلیر')[0]).toEqual({ label: 'جیمز کلیر', kind: 'author' });
  });
  test('categories and tags carry real counts', () => {
    expect(categoryOptions(books).find((c) => c.name === 'کسب‌وکار')?.count).toBe(1);
    expect(allTags(books).find((t) => t.name === 'تمرکز')?.count).toBe(2);
    expect(readMinutes(books[0])).toBe(15);
  });
});

describe('mergeCatalog', () => {
  test('new catalog content reaches existing users, personal state survives', () => {
    const catalog = [book({ title: 'عنوان تازه', summary: 'خلاصه تازه' }), book({ id: 2, title: 'کتاب دوم' })];
    const saved = [book({ title: 'عنوان قدیمی', isFavorite: true, progress: 0.5, isRead: false })];
    const merged = mergeCatalog(catalog, saved);
    expect(merged).toHaveLength(2);
    expect(merged[0].title).toBe('عنوان تازه');
    expect(merged[0].isFavorite).toBe(true);
    expect(merged[0].progress).toBe(0.5);
  });
  test('corrupt saved data falls back to catalog', () => {
    expect(mergeCatalog([book({})], 'junk')).toHaveLength(1);
    expect(mergeCatalog([book({})], null)[0].isDownloaded).toBe(false);
  });
});

describe('helpers', () => {
  test('localDateKey uses local calendar day', () => {
    expect(localDateKey(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  });
  test('safeParse tolerates corruption', () => {
    expect(safeParse('{bad', [])).toEqual([]);
    expect(safeParse('true', false)).toBe(true);
  });
});
