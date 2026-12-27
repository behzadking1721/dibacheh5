import type { Book, DailyReminderSettings, Highlight, Note, ReaderTheme, UserProfile, UserStats } from '../types';
import { normalizeFa, readMinutes } from './bookLogic';

export type LibraryTab = 'continue' | 'favorites' | 'want' | 'read' | 'offline' | 'notes' | 'highlights';
export type LibrarySort = 'progress' | 'title' | 'shortest' | 'author';

export const libraryBooks = (books: Book[], tab: LibraryTab): Book[] => {
  switch (tab) {
    case 'continue': return books.filter((b) => b.progress > 0 && !b.isRead && b.progress < 0.98);
    case 'favorites': return books.filter((b) => b.isFavorite);
    case 'want': return books.filter((b) => b.isWantToRead);
    case 'read': return books.filter((b) => b.isRead);
    case 'offline': return books.filter((b) => b.isDownloaded);
    default: return [];
  }
};

export const filterLibraryBooks = (books: Book[], query: string, sort: LibrarySort): Book[] => {
  const q = normalizeFa(query);
  const filtered = q
    ? books.filter((b) => normalizeFa(`${b.title} ${b.author} ${b.category} ${(b.tags || []).join(' ')}`).includes(q))
    : [...books];
  return filtered.sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title, 'fa');
    if (sort === 'author') return a.author.localeCompare(b.author, 'fa') || a.title.localeCompare(b.title, 'fa');
    if (sort === 'shortest') return readMinutes(a) - readMinutes(b) || a.title.localeCompare(b.title, 'fa');
    return b.progress - a.progress || a.title.localeCompare(b.title, 'fa');
  });
};

export const readingStats = (books: Book[], notes: Note[], highlights: Highlight[]) => ({
  inProgress: libraryBooks(books, 'continue').length,
  favorites: books.filter((b) => b.isFavorite).length,
  want: books.filter((b) => b.isWantToRead).length,
  read: books.filter((b) => b.isRead).length,
  offline: books.filter((b) => b.isDownloaded).length,
  notes: notes.length,
  highlights: highlights.length,
  chaptersRead: books.reduce((sum, b) => sum + Math.round((b.chapters?.length || 0) * Math.min(1, Math.max(0, b.progress || 0))), 0),
});

export interface DibachehBackup {
  app: 'dibacheh';
  version: 1;
  exportedAt: string;
  books: Book[];
  stats: UserStats;
  notes: Note[];
  highlights: Highlight[];
  recentSearches: string[];
  profile: UserProfile | null;
  reminder: DailyReminderSettings | null;
  darkMode: boolean;
  readerTheme: ReaderTheme;
  readerFontSize: 'sm' | 'base' | 'lg';
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const validReaderTheme = (v: unknown): ReaderTheme => ['light', 'yellow', 'sepia', 'dark', 'amoled'].includes(String(v)) ? v as ReaderTheme : 'light';
const validFont = (v: unknown): 'sm' | 'base' | 'lg' => ['sm', 'base', 'lg'].includes(String(v)) ? v as 'sm' | 'base' | 'lg' : 'base';

/** Validate an imported backup before it can replace local data. */
export const parseBackup = (raw: string): DibachehBackup | null => {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!isRecord(data) || data.app !== 'dibacheh' || data.version !== 1) return null;
    if (!Array.isArray(data.books) || !Array.isArray(data.notes) || !Array.isArray(data.highlights)) return null;
    if (!isRecord(data.stats)) return null;
    const books = data.books.filter((b): b is Book => isRecord(b) && typeof b.id === 'number' && typeof b.title === 'string');
    const notes = data.notes.filter((n): n is Note => isRecord(n) && typeof n.id === 'string' && typeof n.text === 'string' && typeof n.bookId === 'number');
    const highlights = data.highlights.filter((h): h is Highlight => isRecord(h) && typeof h.id === 'string' && typeof h.text === 'string' && typeof h.bookId === 'number');
    return {
      app: 'dibacheh',
      version: 1,
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
      books,
      stats: data.stats as unknown as UserStats,
      notes,
      highlights,
      recentSearches: Array.isArray(data.recentSearches) ? data.recentSearches.filter((q): q is string => typeof q === 'string').slice(0, 6) : [],
      profile: isRecord(data.profile) ? data.profile as unknown as UserProfile : null,
      reminder: isRecord(data.reminder) ? data.reminder as unknown as DailyReminderSettings : null,
      darkMode: data.darkMode === true,
      readerTheme: validReaderTheme(data.readerTheme),
      readerFontSize: validFont(data.readerFontSize),
    };
  } catch {
    return null;
  }
};
