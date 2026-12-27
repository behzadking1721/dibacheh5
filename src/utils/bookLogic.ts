import type { Book } from '../types';

/** Normalize Persian/Arabic text so search tolerates ي/ك, ZWNJ, diacritics and digit variants. */
export const normalizeFa = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[إأآ]/g, 'ا')
    .replace(/[\u064b-\u0652\u0670]/g, '')
    .replace(/[\u200c\u200d]/g, ' ')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();

export const matchesSearch = (book: Book, query: string): boolean => {
  const q = normalizeFa(query);
  if (!q) return true;
  const haystack = normalizeFa(
    [book.title, book.author, book.summary, book.category, ...(book.keyPoints || [])].join(' '),
  );
  return q.split(' ').every((word) => haystack.includes(word));
};

/**
 * Catalog content ships with the app, so it must stay authoritative:
 * existing users get new/updated books, while their personal flags,
 * progress and reviews are preserved from local storage.
 */
export const mergeCatalog = (catalog: Book[], saved: unknown): Book[] => {
  const savedBooks = Array.isArray(saved) ? (saved as Book[]) : [];
  const savedById = new Map(savedBooks.filter((b) => b && typeof b.id === 'number').map((b) => [b.id, b]));
  const merged = catalog.map((book) => {
    const prev = savedById.get(book.id);
    return {
      ...book,
      isPurchased: true,
      price: 0,
      isFavorite: prev?.isFavorite ?? false,
      isRead: prev?.isRead ?? false,
      isWantToRead: prev?.isWantToRead ?? false,
      isDownloaded: prev?.isDownloaded ?? false,
      progress: Math.min(1, Math.max(0, prev?.progress ?? 0)),
      reviews: Array.isArray(prev?.reviews) && prev.reviews.length ? prev.reviews : book.reviews,
      rating: prev?.rating ?? book.rating,
    };
  });
  const catalogIds = new Set(catalog.map((b) => b.id));
  const extras = savedBooks.filter(
    (b) => b && typeof b.id === 'number' && !catalogIds.has(b.id) && typeof b.title === 'string',
  );
  return [...merged, ...extras.map((b) => ({ ...b, isPurchased: true, price: 0 }))];
};

/** Local (not UTC) YYYY-MM-DD key, so streaks/reminders roll over at local midnight. */
export const localDateKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const safeParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};
