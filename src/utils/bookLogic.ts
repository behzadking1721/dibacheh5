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
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const compactFa = (value: string): string => normalizeFa(value).replace(/\s/g, '');

const editDistance = (a: string, b: string): number => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length][b.length];
};

const wordScore = (word: string, text: string, weight: number): number => {
  const normalized = normalizeFa(text);
  if (!normalized) return 0;
  if (normalized === word) return weight * 4;
  if (normalized.startsWith(word)) return weight * 3;
  const tokens = normalized.split(' ');
  if (tokens.some((token) => token === word)) return weight * 2.5;
  if (tokens.some((token) => token.startsWith(word))) return weight * 2;
  if (normalized.includes(word)) return weight * 1.5;
  // Joined writing: «روانشناسی» should find «روان‌شناسی», and vice versa.
  if (compactFa(text).includes(word.replace(/\s/g, ''))) return weight * 1.4;
  // One typo in a reasonably long word: «اتمیی» / «کلر»-style slips still find the book.
  if (word.length >= 4 && tokens.some((token) => token.length >= 4 && editDistance(word, token) <= 1)) {
    return weight;
  }
  return 0;
};

const searchableFields = (book: Book): Array<[string, number]> => [
  [book.title, 12],
  [book.author, 9],
  [book.category, 7],
  ...(book.tags || []).map((tag): [string, number] => [tag, 7]),
  [book.summary, 4],
  [book.originalTitle || '', 8],
  [book.mainIdea || '', 3],
  [book.suitableFor || '', 2],
  ...(book.keyPoints || []).map((point): [string, number] => [point, 3]),
  ...(book.practicalActions || []).map((action): [string, number] => [action, 2]),
  ...(book.chapters || []).flatMap((chapter): Array<[string, number]> => [
    [chapter.title, 3],
    [chapter.content, 1],
  ]),
];

/** Relevance score for a query; 0 means no match. Every query word must match somewhere. */
export const searchScore = (book: Book, query: string): number => {
  const words = normalizeFa(query).split(' ').filter(Boolean);
  if (!words.length) return 1;
  const fields = searchableFields(book);
  let total = 0;
  for (const word of words) {
    const scores = fields
      .map(([text, weight]) => wordScore(word, text, weight))
      .filter((score) => score > 0)
      .sort((a, b) => b - a);
    if (!scores.length) return 0;
    // Best field counts fully; extra matching fields only break ties.
    total += scores[0] + (scores[1] || 0) * 0.25 + (scores[2] || 0) * 0.1;
  }
  // Exact phrase in the title/author/category wins ties.
  const phrase = normalizeFa(query);
  if (normalizeFa(book.title).includes(phrase)) total += 30;
  else if (normalizeFa(book.author).includes(phrase)) total += 18;
  else if (normalizeFa(book.category).includes(phrase)) total += 12;
  return total;
};

export const matchesSearch = (book: Book, query: string): boolean => searchScore(book, query) > 0;

/** Books matching the query, best match first. Empty query keeps catalog order. */
export const searchBooks = (books: Book[], query: string): Book[] => {
  if (!normalizeFa(query)) return [...books];
  return books
    .map((book) => ({ book, score: searchScore(book, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.book.title.localeCompare(b.book.title, 'fa'))
    .map((item) => item.book);
};

export interface SearchSuggestion {
  label: string;
  kind: 'book' | 'author' | 'category' | 'tag';
  bookId?: number;
}

/** Live suggestions from real catalog data: titles, authors, categories and tags. */
export const searchSuggestions = (books: Book[], query: string, limit = 7): SearchSuggestion[] => {
  const q = normalizeFa(query);
  if (!q) return [];
  const seen = new Set<string>();
  const scored: Array<{ suggestion: SearchSuggestion; score: number }> = [];
  const add = (suggestion: SearchSuggestion, weight: number) => {
    const key = `${suggestion.kind}:${normalizeFa(suggestion.label)}`;
    if (seen.has(key)) return;
    const score = wordScore(q, suggestion.label, weight);
    if (score <= 0) return;
    seen.add(key);
    scored.push({ suggestion, score });
  };
  for (const book of books) {
    add({ label: book.title, kind: 'book', bookId: book.id }, 12);
    add({ label: book.author, kind: 'author' }, 9);
    add({ label: book.category, kind: 'category' }, 7);
    for (const tag of book.tags || []) add({ label: tag, kind: 'tag' }, 7);
  }
  return scored
    .sort((a, b) => b.score - a.score || a.suggestion.label.localeCompare(b.suggestion.label, 'fa'))
    .slice(0, limit)
    .map((item) => item.suggestion);
};

export interface CategoryOption {
  name: string;
  count: number;
  tags: string[];
}

/** Real categories with counts/tags derived from the catalog itself. */
export const categoryOptions = (books: Book[]): CategoryOption[] => {
  const byCategory = new Map<string, { count: number; tags: Set<string> }>();
  for (const book of books) {
    const entry = byCategory.get(book.category) || { count: 0, tags: new Set<string>() };
    entry.count += 1;
    for (const tag of book.tags || []) entry.tags.add(tag);
    byCategory.set(book.category, entry);
  }
  return [...byCategory.entries()]
    .map(([name, entry]) => ({ name, count: entry.count, tags: [...entry.tags] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa'));
};

export const allTags = (books: Book[]): Array<{ name: string; count: number }> => {
  const counts = new Map<string, number>();
  for (const book of books) for (const tag of book.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa'));
};

export const readMinutes = (book: Book): number => {
  const match = normalizeFa(book.readTime).match(/\d+/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
};

/**
 * Catalog content ships with the app, so it must stay authoritative:
 * existing users get new/updated books, while their personal flags,
 * progress and reviews are preserved from local storage.
 */
export const mergeCatalog = (catalog: Book[], saved: unknown, includeExtras = true): Book[] => {
  const savedBooks = Array.isArray(saved) ? (saved as Book[]) : [];
  const savedById = new Map(savedBooks.filter((b) => b && typeof b.id === 'number').map((b) => [b.id, b]));
  const merged = catalog.map((book) => {
    const prev = savedById.get(book.id);
    // Drop the old seeded sample reviews (rev-<book>-<n>); keep reviews the
    // user actually wrote (rev-<timestamp>) and recompute rating from them.
    const ownReviews = (Array.isArray(prev?.reviews) ? prev.reviews : []).filter(
      (review) => review && typeof review.id === 'string' && !/^rev-\d+-\d+$/.test(review.id),
    );
    return {
      ...book,
      isPurchased: true,
      price: 0,
      isFavorite: prev?.isFavorite ?? false,
      isRead: prev?.isRead ?? false,
      isWantToRead: prev?.isWantToRead ?? false,
      isDownloaded: prev?.isDownloaded ?? false,
      progress: Math.min(1, Math.max(0, prev?.progress ?? 0)),
      reviews: ownReviews.length ? ownReviews : book.reviews,
      rating: ownReviews.length
        ? Number((ownReviews.reduce((sum, r) => sum + (r.rating || 0), 0) / ownReviews.length).toFixed(1))
        : book.rating,
    };
  });
  const catalogIds = new Set(catalog.map((b) => b.id));
  const extras = includeExtras ? savedBooks.filter(
    (b) => b && typeof b.id === 'number' && !catalogIds.has(b.id) && typeof b.title === 'string',
  ) : [];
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
