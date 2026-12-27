import { describe, expect, test } from 'bun:test';
import { allTags, categoryOptions, localDateKey, matchesSearch, mergeCatalog, normalizeFa, readMinutes, safeParse, searchBooks, searchSuggestions } from './bookLogic';
import type { Book } from '../types';
import { filterLibraryBooks, libraryBooks, parseBackup, readingStats } from './libraryLogic';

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


describe('library and backup', () => {
  const books = [
    book({ progress: 0.5, isFavorite: true }),
    book({ id: 2, title: 'کار عمیق', author: 'کال نیوپورت', isWantToRead: true, isDownloaded: true, readTime: '۱۰ دقیقه' }),
    book({ id: 3, title: 'قدرت الان', author: 'اکهارت تول', isRead: true, progress: 1 }),
  ];
  test('library tabs and Persian search/sort use real personal state', () => {
    expect(libraryBooks(books, 'continue').map((b) => b.id)).toEqual([1]);
    expect(libraryBooks(books, 'offline').map((b) => b.id)).toEqual([2]);
    expect(filterLibraryBooks(books, 'كلير', 'title').map((b) => b.id)).toEqual([1]);
    expect(filterLibraryBooks(books, '', 'shortest')[0].id).toBe(2);
    expect(readingStats(books, [], []).read).toBe(1);
  });
  test('backup validation rejects foreign/corrupt files and sanitizes settings', () => {
    expect(parseBackup('{bad')).toBeNull();
    expect(parseBackup(JSON.stringify({ app: 'other', version: 1 }))).toBeNull();
    const parsed = parseBackup(JSON.stringify({ app: 'dibacheh', version: 1, books, notes: [], highlights: [], stats: {}, readerTheme: 'bad', readerFontSize: 'huge' }));
    expect(parsed?.books).toHaveLength(3);
    expect(parsed?.readerTheme).toBe('light');
    expect(parsed?.readerFontSize).toBe('base');
  });
});

import { buildFeedbackMessage, buildGitHubIssueUrl, buildTelegramShareUrl, sanitizeFeedbackDraft, validateFeedbackDraft } from './feedbackLogic';

describe('about/contact feedback draft', () => {
  test('suggestion validation is honest and specific', () => {
    expect(validateFeedbackDraft({ type: 'suggest-book', title: '', author: '', category: '', message: 'کوتاه', name: '' })).toHaveLength(2);
    expect(validateFeedbackDraft({ type: 'feedback', title: '', author: '', category: '', message: 'این یک نظر کامل است', name: '' })).toEqual([]);
  });
  test('draft sanitization limits fields and unknown type', () => {
    const draft = sanitizeFeedbackDraft({ type: 'bad', title: 'x'.repeat(200), message: 'y'.repeat(3000) });
    expect(draft.type).toBe('suggest-book');
    expect(draft.title).toHaveLength(120);
    expect(draft.message).toHaveLength(2000);
    expect(sanitizeFeedbackDraft('junk').message).toBe('');
  });
  test('message and share URLs encode Persian content without fake submission', () => {
    const draft = { type: 'suggest-book' as const, title: 'انسان خردمند', author: 'یووال نوح هراری', category: 'تاریخ', message: 'برای فهم تاریخ بشر خیلی کمک می‌کند', name: 'بهزاد' };
    expect(buildFeedbackMessage(draft)).toContain('کتاب: انسان خردمند');
    expect(buildFeedbackMessage(draft)).toContain('چرا این کتاب؟');
    const issue = new URL(buildGitHubIssueUrl(draft));
    expect(issue.origin + issue.pathname).toBe('https://github.com/behzadking1721/dibacheh5/issues/new');
    expect(issue.searchParams.get('title')).toContain('انسان خردمند');
    expect(issue.searchParams.get('body')).toContain('یووال نوح هراری');
    const telegram = new URL(buildTelegramShareUrl(draft));
    expect(telegram.origin + telegram.pathname).toBe('https://t.me/share/url');
    expect(telegram.searchParams.get('text')).toContain('پیشنهاد کتاب');
  });
});
