import type { Book, DailyReminderSettings, Highlight, Note, ReaderTheme, UserProfile, UserStats } from '../types';

export interface BookUserState {
  id: number;
  isFavorite: boolean;
  isWantToRead: boolean;
  isRead: boolean;
  isDownloaded: boolean;
  progress: number;
  reviews?: Book['reviews'];
}

export interface DibachehSyncSnapshot {
  app: 'dibacheh';
  version: 1;
  updatedAt: string;
  profile: UserProfile | null;
  stats: UserStats;
  bookStates: BookUserState[];
  notes: Note[];
  highlights: Highlight[];
  recentSearches: string[];
  reminder: DailyReminderSettings | null;
  darkMode: boolean;
  readerTheme: ReaderTheme;
  readerFontSize: 'sm' | 'base' | 'lg';
}

export const bookStatesFromBooks = (books: Book[]): BookUserState[] => books
  .filter((b) => b.isFavorite || b.isWantToRead || b.isRead || b.isDownloaded || b.progress > 0 || (b.reviews?.length ?? 0) > 0)
  .map((b) => ({
    id: b.id,
    isFavorite: !!b.isFavorite,
    isWantToRead: !!b.isWantToRead,
    isRead: !!b.isRead,
    isDownloaded: !!b.isDownloaded,
    progress: Math.min(1, Math.max(0, b.progress || 0)),
    reviews: b.reviews?.length ? b.reviews : undefined,
  }));

export const applyBookStates = (books: Book[], states: BookUserState[]): Book[] => {
  const byId = new Map(states.map((s) => [s.id, s]));
  return books.map((book) => {
    const state = byId.get(book.id);
    if (!state) return book;
    return {
      ...book,
      isFavorite: state.isFavorite,
      isWantToRead: state.isWantToRead,
      isRead: state.isRead,
      isDownloaded: state.isDownloaded,
      progress: Math.min(1, Math.max(0, state.progress || 0)),
      reviews: state.reviews?.length ? state.reviews : book.reviews,
    };
  });
};

const unionById = <T extends { id: string }>(local: T[], remote: T[]): T[] => {
  const map = new Map<string, T>();
  for (const item of remote) map.set(item.id, item);
  for (const item of local) map.set(item.id, item); // local copy wins on same id; nothing is dropped
  return [...map.values()].sort((a, b) => String((b as { createdAt?: string }).createdAt || '').localeCompare(String((a as { createdAt?: string }).createdAt || '')));
};

const mergeBookStates = (local: BookUserState[], remote: BookUserState[]): BookUserState[] => {
  const map = new Map<number, BookUserState>();
  for (const state of [...remote, ...local]) {
    const prev = map.get(state.id);
    if (!prev) { map.set(state.id, state); continue; }
    const reviews = unionById(
      (state.reviews || []).map((r) => ({ ...r, id: r.id })),
      (prev.reviews || []).map((r) => ({ ...r, id: r.id })),
    );
    map.set(state.id, {
      id: state.id,
      // Union semantics for first merge: a flag set on either device is kept.
      isFavorite: prev.isFavorite || state.isFavorite,
      isWantToRead: prev.isWantToRead || state.isWantToRead,
      isRead: prev.isRead || state.isRead,
      isDownloaded: prev.isDownloaded || state.isDownloaded,
      progress: Math.max(prev.progress || 0, state.progress || 0),
      reviews: reviews.length ? reviews : undefined,
    });
  }
  return [...map.values()].sort((a, b) => a.id - b.id);
};

const mergeStats = (local: UserStats, remote: UserStats): UserStats => {
  const newer = local.lastReadDate >= remote.lastReadDate ? local : remote;
  const older = newer === local ? remote : local;
  const xpPoints = Math.max(local.xpPoints || 0, remote.xpPoints || 0);
  return {
    ...older,
    ...newer,
    streakDays: Math.max(local.streakDays || 0, remote.streakDays || 0),
    todayMinutesRead: local.lastReadDate === remote.lastReadDate
      ? Math.max(local.todayMinutesRead || 0, remote.todayMinutesRead || 0)
      : newer.todayMinutesRead || 0,
    completedBooksThisMonth: Math.max(local.completedBooksThisMonth || 0, remote.completedBooksThisMonth || 0),
    xpPoints,
    level: Math.floor(xpPoints / 150) + 1,
  };
};

/**
 * Merge local + cloud without deleting local data. Settings/profile come from
 * the newer snapshot; collections are unioned; progress/stats take the max.
 */
export const mergeSnapshots = (local: DibachehSyncSnapshot, remote: DibachehSyncSnapshot | null): DibachehSyncSnapshot => {
  if (!remote) return local;
  const localNewer = local.updatedAt >= remote.updatedAt;
  const settings = localNewer ? local : remote;
  return {
    app: 'dibacheh',
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: settings.profile || local.profile || remote.profile,
    stats: mergeStats(local.stats, remote.stats),
    bookStates: mergeBookStates(local.bookStates, remote.bookStates),
    notes: unionById(local.notes, remote.notes),
    highlights: unionById(local.highlights, remote.highlights),
    recentSearches: [...new Set([...local.recentSearches, ...remote.recentSearches])].slice(0, 6),
    reminder: settings.reminder || local.reminder || remote.reminder,
    darkMode: settings.darkMode,
    readerTheme: settings.readerTheme,
    readerFontSize: settings.readerFontSize,
  };
};

export const isSyncSnapshot = (value: unknown): value is DibachehSyncSnapshot => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.app === 'dibacheh' && v.version === 1 && typeof v.updatedAt === 'string'
    && Array.isArray(v.bookStates) && Array.isArray(v.notes) && Array.isArray(v.highlights)
    && !!v.stats && typeof v.stats === 'object';
};

export const snapshotHash = (snapshot: DibachehSyncSnapshot): string => {
  const { updatedAt: _ignored, ...rest } = snapshot;
  return JSON.stringify(rest);
};

/** 5s, 15s, 45s, 2m, then at most every 5m. Prevents a settings-page sync loop. */
export const syncRetryDelayMs = (failureCount: number): number => {
  const delays = [5_000, 15_000, 45_000, 120_000, 300_000];
  return delays[Math.min(Math.max(failureCount, 1), delays.length) - 1];
};
