import { describe, expect, test } from 'bun:test';
import { applyBookStates, bookStatesFromBooks, isSyncSnapshot, mergeSnapshots, syncRetryDelayMs, type DibachehSyncSnapshot } from './syncLogic';
import type { Book, UserStats } from '../types';

const stats = (over: Partial<UserStats> = {}): UserStats => ({
  streakDays: 0, lastReadDate: '2026-12-27', dailyGoalMinutes: 10, todayMinutesRead: 0,
  monthlyChallengeGoal: 4, completedBooksThisMonth: 0, xpPoints: 0, level: 1, ...over,
});
const snap = (over: Partial<DibachehSyncSnapshot> = {}): DibachehSyncSnapshot => ({
  app: 'dibacheh', version: 1, updatedAt: '2026-12-27T10:00:00.000Z', profile: null,
  stats: stats(), bookStates: [], notes: [], highlights: [], recentSearches: [],
  reminder: null, darkMode: false, readerTheme: 'light', readerFontSize: 'base', ...over,
});

describe('dibacheh sync merge', () => {
  test('unions collections and keeps max progress without dropping local data', () => {
    const local = snap({
      bookStates: [{ id: 1, isFavorite: true, isWantToRead: false, isRead: false, isDownloaded: false, progress: 0.4 }],
      notes: [{ id: 'n1', bookId: 1, bookTitle: 'الف', text: 'محلی', createdAt: '2026-12-27T09:00:00Z' }],
      stats: stats({ xpPoints: 100, todayMinutesRead: 5 }),
    });
    const remote = snap({
      updatedAt: '2026-12-27T09:00:00.000Z',
      bookStates: [{ id: 1, isFavorite: false, isWantToRead: true, isRead: false, isDownloaded: true, progress: 0.7 }],
      notes: [{ id: 'n2', bookId: 2, bookTitle: 'ب', text: 'ابری', createdAt: '2026-12-26T09:00:00Z' }],
      highlights: [{ id: 'h1', bookId: 1, bookTitle: 'الف', text: 'جمله', color: 'yellow', createdAt: '2026-12-26T09:00:00Z' }],
      stats: stats({ xpPoints: 50, todayMinutesRead: 12 }),
    });
    const merged = mergeSnapshots(local, remote);
    expect(merged.bookStates[0]).toMatchObject({ isFavorite: true, isWantToRead: true, isDownloaded: true, progress: 0.7 });
    expect(merged.notes.map((n) => n.id).sort()).toEqual(['n1', 'n2']);
    expect(merged.highlights).toHaveLength(1);
    expect(merged.stats.xpPoints).toBe(100);
    expect(merged.stats.todayMinutesRead).toBe(12);
  });

  test('settings come from newer snapshot', () => {
    const merged = mergeSnapshots(snap({ darkMode: true, readerTheme: 'sepia' }), snap({ updatedAt: '2026-12-26T10:00:00.000Z', darkMode: false }));
    expect(merged.darkMode).toBe(true);
    expect(merged.readerTheme).toBe('sepia');
  });

  test('book states round-trip and snapshot validation', () => {
    const book = { id: 3, isFavorite: true, isWantToRead: false, isRead: false, isDownloaded: false, progress: 0.5 } as Book;
    const states = bookStatesFromBooks([book]);
    expect(applyBookStates([{ ...book, isFavorite: false, progress: 0 }], states)[0]).toMatchObject({ isFavorite: true, progress: 0.5 });
    expect(isSyncSnapshot(snap())).toBe(true);
    expect(isSyncSnapshot({ app: 'other' })).toBe(false);
  });

  test('sync retries back off instead of looping every debounce', () => {
    expect([1, 2, 3, 4, 5, 20].map(syncRetryDelayMs))
      .toEqual([5_000, 15_000, 45_000, 120_000, 300_000, 300_000]);
  });
});
