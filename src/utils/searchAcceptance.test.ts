import { describe, expect, test } from 'bun:test';
import { initialBooks } from '../data/sampleBooks';
import { matchesSearch, normalizeFa, searchBooks, searchScore } from './bookLogic';
import type { Book } from '../types';

const acceptanceBook: Book = {
  ...initialBooks[0],
  id: 901,
  title: 'عنوان‌ویژه کتاب',
  author: 'نویسنده آزمایشی',
  category: 'علم داده',
  tags: ['یادگیری ماشین'],
  summary: 'این خلاصه‌نشان برای آزمون جست‌وجو است.',
  originalTitle: 'The Example Work',
  mainIdea: 'ایده‌محور در این بخش توضیح داده می‌شود.',
  suitableFor: 'مخاطب‌ویژه این کتاب را می‌خواند.',
  keyPoints: ['نکته‌طلایی برای بررسی'],
  practicalActions: ['اقدام‌کاربردی روزانه'],
  chapters: [
    { id: 1, title: 'فصل‌ساختار', content: 'متن‌منحصربه‌فرد در محتوای فصل قرار دارد.' },
  ],
};

describe('Persian search acceptance — current client baseline', () => {
  test('normalizes Arabic/Persian yeh and kaf, ZWNJ, diacritics and digit variants', () => {
    expect(normalizeFa('ي ك')).toBe(normalizeFa('ی ک'));
    expect(normalizeFa('ى')).toBe(normalizeFa('ی'));
    expect(normalizeFa('می‌روم')).toBe(normalizeFa('می روم'));
    expect(normalizeFa('عَلَم')).toBe(normalizeFa('علم'));
    expect(normalizeFa('عدد ۱۲۳')).toBe(normalizeFa('عدد ١٢٣'));
    expect(normalizeFa('عدد ۱۲۳')).toBe(normalizeFa('عدد 123'));
  });

  test('finds joined and separated spellings and tolerates a one-character typo', () => {
    expect(matchesSearch(acceptanceBook, 'عنوان ویژه')).toBe(true);
    expect(matchesSearch(initialBooks[1], 'روانشناسی')).toBe(true);
    expect(matchesSearch(initialBooks[0], 'اتمیی')).toBe(true);
    expect(matchesSearch(acceptanceBook, 'واژهکاملاًناموجود')).toBe(false);
  });

  test('searches every content field used by the current client algorithm', () => {
    const queries = [
      'عنوان ویژه',
      'آزمایشی',
      'داده',
      'ماشین',
      'خلاصه نشان',
      'example',
      'ایده محور',
      'مخاطب ویژه',
      'نکته طلایی',
      'اقدام کاربردی',
      'فصل ساختار',
      'متن منحصربه فرد',
    ];

    for (const query of queries) {
      expect(searchScore(acceptanceBook, query), `query should match: ${query}`).toBeGreaterThan(0);
    }
  });

  test('requires every query word to match, even when words occur in different fields', () => {
    expect(matchesSearch(acceptanceBook, 'نویسنده طلایی')).toBe(true);
    expect(matchesSearch(acceptanceBook, 'نویسنده ناموجود')).toBe(false);
  });

  test('keeps catalog order for an empty query and does not mutate the input array', () => {
    const input = [initialBooks[5], initialBooks[0], initialBooks[2]];
    const originalIds = input.map((book) => book.id);
    expect(searchBooks(input, '')).toEqual(input);
    expect(input.map((book) => book.id)).toEqual(originalIds);
  });

  test('returns stable result ordering for repeated identical queries', () => {
    const first = searchBooks(initialBooks, 'تمرکز').map((book) => book.id);
    const second = searchBooks(initialBooks, 'تمرکز').map((book) => book.id);
    expect(second).toEqual(first);
    expect(first.length).toBeGreaterThan(0);
  });
});
