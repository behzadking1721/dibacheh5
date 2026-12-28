import { readFileSync, writeFileSync } from 'node:fs';
import type { Book } from '../src/types';
import { searchBooks, searchScore } from '../src/utils/bookLogic';

type SnapshotBook = {
  id: number;
  title: string;
  author: string;
  category: string;
  tags: string[];
  summary: string;
  originalTitle: string | null;
  mainIdea: string;
  suitableFor: string;
  keyPoints: string[];
  practicalActions: string[];
  chapters: Array<{ title: string; content: string }>;
};

const snapshot = JSON.parse(
  readFileSync('supabase/prototypes/persian-search/catalog-snapshot.json', 'utf8'),
) as { version: number; bookCount: number; chapterCount: number; catalog: SnapshotBook[] };
const corpus = JSON.parse(
  readFileSync('supabase/prototypes/persian-search/query-corpus.json', 'utf8'),
) as { version: number; queries: string[] };

if (snapshot.version !== 1 || corpus.version !== 1) throw new Error('Unsupported parity fixture version');
const actualChapters = snapshot.catalog.reduce((sum, book) => sum + book.chapters.length, 0);
if (snapshot.catalog.length !== snapshot.bookCount || actualChapters !== snapshot.chapterCount) {
  throw new Error('Catalog snapshot counts do not match its metadata');
}
if (snapshot.catalog.length !== 20 || actualChapters !== 120 || corpus.queries.length < 15) {
  throw new Error('Real-catalog parity suite requires the 20-book / 120-chapter snapshot and at least 15 queries');
}

const books = snapshot.catalog.map((item) => ({
  ...item,
  cover: '',
  readTime: '',
  rating: 0,
  publishYear: 0,
  isFavorite: false,
  isRead: false,
  isPurchased: true,
  price: 0,
  progress: 0,
}) as unknown as Book);

const scores = corpus.queries.flatMap((query) =>
  books.map((book) => ({
    query,
    bookId: book.id,
    score: searchScore(book, query),
  })),
);
const rankings = corpus.queries.map((query) => ({
  query,
  bookIds: searchBooks(books, query).map((book) => book.id),
}));
const expected = {
  version: 1,
  snapshotDate: '2026-12-28',
  bookCount: books.length,
  chapterCount: actualChapters,
  queryCount: corpus.queries.length,
  scores,
  rankings,
};

const csvCell = (value: unknown) => '"' + JSON.stringify(value).replace(/"/g, '""') + '"\\n';
const catalogCsv = snapshot.catalog.map((book) => csvCell(book)).join('');
writeFileSync('supabase/prototypes/persian-search/catalog-snapshot.csv', catalogCsv);
writeFileSync(
  'supabase/prototypes/persian-search/expected-catalog-results.csv',
  csvCell(expected),
);
console.log(
  `Generated real-catalog reference: ${books.length} books, ${actualChapters} chapters, ${corpus.queries.length} queries, ${scores.length} score comparisons.`,
);
