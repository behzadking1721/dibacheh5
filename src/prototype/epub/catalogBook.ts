import { initialBooks } from '../../data/sampleBooks';
import type { Book } from '../../types';
import { buildEpubFiles, generateEpub, type EpubBookInput } from './builder';

export const ATOMIC_HABITS_EPUB = {
  bookId: 'dibacheh-book-1-atomic-habits-summary',
  version: '1.0.0',
  title: 'خلاصهٔ عادات اتمی',
  author: 'جیمز کلیر',
  language: 'fa',
  identifier: 'urn:uuid:7d6f0f52-8f6d-4f6d-9c2d-202612300001',
  modified: '2026-12-30T00:00:00Z',
} as const;

export function dibachehBookToEpubInput(book: Book): EpubBookInput {
  if (!book.chapters?.length) throw new Error(`کتاب ${book.id} فصل ندارد و EPUB آن ساخته نمی‌شود.`);
  return {
    bookId: `dibacheh-book-${book.id}-summary`,
    version: '1.0.0',
    title: `خلاصهٔ ${book.title}`,
    author: book.author,
    language: 'fa',
    identifier: `urn:uuid:7d6f0f52-8f6d-4f6d-9c2d-20261230${String(book.id).padStart(4, '0')}`,
    modified: '2026-12-30T00:00:00Z',
    description: `خلاصهٔ فارسی دیباچه از کتاب «${book.title}» اثر ${book.author}؛ متن کامل کتاب اصلی نیست. ${book.summary}`,
    publisher: 'دیباچه',
    originalTitle: book.originalTitle,
    publishYear: book.publishYear,
    category: book.category,
    cover: {
      title: book.title,
      subtitle: 'خلاصهٔ دیباچه',
      footer: book.author,
      background: book.accentColor || '#17365d',
      accent: '#f7ead0',
      alt: `جلد خلاصهٔ دیباچه از ${book.title}`,
    },
    includeNcx: true,
    sections: [
      {
        id: 'introduction',
        title: 'دربارهٔ این خلاصه',
        epubType: 'preface',
        blocks: [
          { type: 'paragraph', text: 'این فایل خلاصهٔ فارسی دیباچه است، نه متن کامل کتاب اصلی.' },
          { type: 'heading', text: 'خلاصهٔ کتاب' },
          { type: 'paragraph', text: book.summary },
          ...(book.mainIdea ? [{ type: 'heading' as const, text: 'ایدهٔ مرکزی' }, { type: 'paragraph' as const, text: book.mainIdea }] : []),
          ...(book.suitableFor ? [{ type: 'heading' as const, text: 'این کتاب برای چه کسی مناسب است؟' }, { type: 'paragraph' as const, text: book.suitableFor }] : []),
        ],
      },
      ...book.chapters.map((chapter) => ({
        id: `chapter-${chapter.id}`,
        title: chapter.title,
        blocks: [{ type: 'paragraph' as const, text: chapter.content }],
      })),
      {
        id: 'key-points',
        title: 'نکته‌های کلیدی و اقدام‌های عملی',
        epubType: 'conclusion',
        blocks: [
          { type: 'heading', text: 'نکته‌های کلیدی' },
          { type: 'list', items: book.keyPoints },
          ...(book.practicalActions?.length
            ? [{ type: 'heading' as const, text: 'اقدام‌های عملی' }, { type: 'list' as const, items: book.practicalActions, ordered: true }]
            : []),
        ],
      },
    ],
  };
}

const atomicHabits = initialBooks.find((book) => book.id === 1);
if (!atomicHabits) throw new Error('کتاب عادات اتمی در کاتالوگ دیباچه پیدا نشد.');
export const ATOMIC_HABITS_BOOK = atomicHabits;
export const ATOMIC_HABITS_INPUT = dibachehBookToEpubInput(atomicHabits);
export const ATOMIC_HABITS_EPUB_FILES = buildEpubFiles(ATOMIC_HABITS_INPUT);
export const generateAtomicHabitsEpub = () => generateEpub(ATOMIC_HABITS_INPUT);
