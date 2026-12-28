import React, { useState, useEffect, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { initialBooks, categoryDescriptions, initialUserStats } from './data/sampleBooks';
import { Book, TabType, SortOption, Highlight, Note, UserStats, DailyReminderSettings } from './types';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { BookCard } from './components/BookCard';
const BookDetailsModal = lazy(() => import('./components/BookDetailsModal').then((m) => ({ default: m.BookDetailsModal })));
const ReaderModal = lazy(() => import('./components/ReaderModal').then((m) => ({ default: m.ReaderModal })));
import { BookCuratedSections } from './components/BookCuratedSections';
import { ContinueReadingSection } from './components/ContinueReadingSection';
import { BottomTabs } from './components/BottomTabs';
import { BookCover } from './components/BookCover';
import { CategoryMotif } from './components/CategoryMotif';
const ChallengesModal = lazy(() => import('./components/ChallengesModal').then((m) => ({ default: m.ChallengesModal })));
const NotesHighlightsView = lazy(() => import('./components/NotesHighlightsView').then((m) => ({ default: m.NotesHighlightsView })));
const UserProfileView = lazy(() => import('./components/UserProfileView').then((m) => ({ default: m.UserProfileView })));
const AboutContactView = lazy(() => import('./components/AboutContactView').then((m) => ({ default: m.AboutContactView })));
const AdminPanel = lazy(() => import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel })));
import type { InfoSection } from './components/AboutContactView';
import { OfflineIndicator } from './components/OfflineIndicator';
const DailyReminderModal = lazy(() => import('./components/DailyReminderModal').then((m) => ({ default: m.DailyReminderModal })));
import { ReminderToast } from './components/ReminderToast';
import { playReminderChime, triggerBrowserNotification } from './utils/notificationSound';
import { allTags, categoryOptions, localDateKey, mergeCatalog, normalizeFa, readMinutes, safeParse, searchBooks, searchSuggestions, type SearchSuggestion } from './utils/bookLogic';
import { parseBackup, type DibachehBackup, type LibraryTab } from './utils/libraryLogic';
import { useAccountSync } from './auth/useAccountSync';
import { applyBookStates, bookStatesFromBooks, type DibachehSyncSnapshot } from './auth/syncLogic';
import { catalogConfig, checkAdminAccess, fetchDatabaseCatalog } from './admin/catalog';
import { supabaseRequest } from './auth/supabase';
import { createSupabaseCatalogClient } from './data/catalogClient';
import { compareCatalogSearchIds, isCatalogSearchShadowEnabled } from './data/catalogSearchShadow';
import { RotateCcw, BookOpen, HardDriveDownload, Sparkles, Info, Lightbulb, MessageCircle } from 'lucide-react';

const Storage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage unavailable or quota exceeded
    }
  },
};

const SAMPLE_HIGHLIGHT_IDS = new Set(['hl-1', 'hl-2']);

const SAMPLE_NOTE_IDS = new Set(['nt-1']);

const initialUrlState = () => {
  if (typeof window === 'undefined') return { q: '', category: 'همه', tag: '', sort: 'relevance' as SortOption, page: 'about' as InfoSection, admin: false };
  const params = new URLSearchParams(window.location.search);
  const sort = params.get('sort');
  const page = params.get('page');
  return {
    page: (page === 'contact' || page === 'suggest' ? page : 'about') as InfoSection,
    admin: page === 'admin',
    q: params.get('q') || '',
    category: params.get('category') || 'همه',
    tag: params.get('tag') || '',
    sort: (['relevance', 'title', 'newest', 'oldest', 'shortest'].includes(sort || '') ? sort : 'relevance') as SortOption,
  };
};

export default function App() {
  const [books, setBooks] = useState<Book[]>(() =>
    mergeCatalog(initialBooks, safeParse<unknown>(Storage.getItem('books'), null)),
  );


  const [userStats, setUserStats] = useState<UserStats>(() => {
    const saved = safeParse<Partial<UserStats> | null>(Storage.getItem('userStats'), null);
    return saved && typeof saved === 'object' ? { ...initialUserStats, ...saved } : initialUserStats;
  });

  const [highlights, setHighlights] = useState<Highlight[]>(() => {
    const saved = safeParse<Highlight[]>(Storage.getItem('highlights'), []);
    return Array.isArray(saved) ? saved.filter((h) => !SAMPLE_HIGHLIGHT_IDS.has(h.id)) : [];
  });

  const [notes, setNotes] = useState<Note[]>(() => {
    const saved = safeParse<Note[]>(Storage.getItem('notes'), []);
    return Array.isArray(saved) ? saved.filter((n) => !SAMPLE_NOTE_IDS.has(n.id)) : [];
  });

  const [urlState] = useState(initialUrlState);
  const [searchQuery, setSearchQuery] = useState(urlState.q);
  const [selectedCategory, setSelectedCategory] = useState(urlState.category);
  const [selectedTag, setSelectedTag] = useState(urlState.tag);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = Storage.getItem('darkMode');
    if (saved !== null) return safeParse<boolean>(saved, false);
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  });

  const [currentTab, setCurrentTab] = useState<TabType>(() => {
    if (urlState.admin) return 'admin';
    const page = new URLSearchParams(window.location.search).get('page');
    if (page === 'categories' || page === 'library' || page === 'profile') return page;
    return page ? 'about' : 'home';
  });
  const [infoSection, setInfoSection] = useState<InfoSection>(urlState.page);
  const [sortBy, setSortBy] = useState<SortOption>(urlState.sort);
  const [maxReadMinutes, setMaxReadMinutes] = useState(0);
  const [yearFrom, setYearFrom] = useState(1900);
  const [yearTo, setYearTo] = useState(new Date().getFullYear());
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    const saved = safeParse<string[]>(Storage.getItem('recentSearches'), []);
    return Array.isArray(saved) ? saved.filter((q) => typeof q === 'string') : [];
  });

  const [readerVisible, setReaderVisible] = useState(false);
  const [readerBook, setReaderBook] = useState<Book | null>(null);
  const [readerChapterIndex, setReaderChapterIndex] = useState<number | undefined>(undefined);

  const [challengesVisible, setChallengesVisible] = useState(false);
  const [isPhoneFrame, setIsPhoneFrame] = useState(false);

  // Daily Reading Reminder State
  const [reminderSettings, setReminderSettings] = useState<DailyReminderSettings>(() => {
    const saved = safeParse<DailyReminderSettings | null>(Storage.getItem('reading_reminder_settings'), null);
    if (saved && typeof saved === 'object' && typeof saved.time === 'string') return saved;
    const initialPush =
      typeof window !== 'undefined' && 'Notification' in window
        ? (Notification.permission as 'default' | 'granted' | 'denied')
        : 'default';
    return {
      enabled: false,
      time: '20:30',
      soundEnabled: true,
      pushPermission: initialPush,
    };
  });
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [profileVersion, setProfileVersion] = useState(0);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('continue');
  const [isAdmin, setIsAdmin] = useState(false);
  const catalogRef = useRef<Book[]>(initialBooks);
  const catalogSourceRef = useRef<'fallback' | 'database'>('fallback');
  const [reminderToastVisible, setReminderToastVisible] = useState(false);
  const [reminderTargetBook, setReminderTargetBook] = useState<Book | null>(null);

  // Determine suggested reading book for reminder
  const getSuggestedReadingBook = (): Book | null => {
    // 1. Book currently in progress
    const inProgress = books.find((b) => (b.progress || 0) > 0 && (b.progress || 0) < 0.98);
    if (inProgress) return inProgress;

    // 2. Book in want-to-read list
    const wantToReadBook = books.find((b) => b.isWantToRead);
    if (wantToReadBook) return wantToReadBook;

    // 3. Book of the day or first available book
    return books.find((b) => b.isBookOfDay) || books[0] || null;
  };

  // Trigger daily reminder with sound, toast, and browser notification
  const triggerReminder = (bookOverride?: Book) => {
    const target = bookOverride || getSuggestedReadingBook();
    if (!target) return;

    setReminderTargetBook(target);
    setReminderToastVisible(true);

    if (reminderSettings.soundEnabled) {
      playReminderChime();
    }

    // Attempt native browser notification
    const progressPercent = Math.round((target.progress || 0) * 100);
    const bodyText =
      progressPercent > 0
        ? `شما در حال مطالعه کتاب «${target.title}» هستید (${progressPercent}٪ خوانده شده). بیایید چند دقیقه ادامه دهید!`
        : `کتاب «${target.title}» اثر ${target.author} آماده مطالعه است. برای حفظ زنجیره مطالعه امروز، شروع کنید!`;

    triggerBrowserNotification(`📚 وقت مطالعه روزانه «دیباچه»`, {
      body: bodyText,
      tag: 'daily-reading-reminder',
      onClick: () => {
        handleOpenReader(target);
      },
    });

    const todayStr = localDateKey();
    const updated = {
      ...reminderSettings,
      lastNotifiedDate: todayStr,
    };
    setReminderSettings(updated);
    Storage.setItem('reading_reminder_settings', JSON.stringify(updated));
  };

  // Snooze reminder for 10 minutes
  const handleSnoozeReminder = () => {
    setReminderToastVisible(false);
    setTimeout(() => {
      triggerReminder();
    }, 10 * 60 * 1000);
  };

  // Check reminder schedule every 25 seconds
  useEffect(() => {
    const checkReminderSchedule = () => {
      if (!reminderSettings.enabled) return;

      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${hours}:${minutes}`;
      const todayStr = localDateKey(now);

      if (
        currentTime === reminderSettings.time &&
        reminderSettings.lastNotifiedDate !== todayStr &&
        !readerVisible
      ) {
        triggerReminder();
      }
    };

    checkReminderSchedule();
    const interval = setInterval(checkReminderSchedule, 25000);
    return () => clearInterval(interval);
  }, [reminderSettings, readerVisible, books]);

  // Sync dark mode class on <html> document
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Handle URL hash for Direct Book Sharing (e.g. #book-1).
  // Runs on mount/hashchange only, so book updates never reopen the modal.
  const booksRef = useRef(books);
  booksRef.current = books;
  const getSyncSnapshot = useCallback((): DibachehSyncSnapshot => ({
    app: 'dibacheh', version: 1, updatedAt: new Date().toISOString(),
    profile: safeParse(Storage.getItem('user_profile'), null),
    stats: userStats, bookStates: bookStatesFromBooks(books), notes, highlights, recentSearches,
    reminder: reminderSettings, darkMode: isDarkMode,
    readerTheme: (Storage.getItem('reader_theme') as DibachehSyncSnapshot['readerTheme']) || 'light',
    readerFontSize: (Storage.getItem('reader_font_size') as DibachehSyncSnapshot['readerFontSize']) || 'base',
  }), [books, userStats, notes, highlights, recentSearches, reminderSettings, isDarkMode]);
  const applySyncSnapshot = useCallback((snapshot: DibachehSyncSnapshot) => {
    const mergedBooks = applyBookStates(mergeCatalog(catalogRef.current, booksRef.current, catalogSourceRef.current !== 'database'), snapshot.bookStates);
    setBooks(mergedBooks); Storage.setItem('books', JSON.stringify(mergedBooks));
    setUserStats({ ...initialUserStats, ...snapshot.stats });
    setNotes(snapshot.notes); Storage.setItem('notes', JSON.stringify(snapshot.notes));
    setHighlights(snapshot.highlights); Storage.setItem('highlights', JSON.stringify(snapshot.highlights));
    setRecentSearches(snapshot.recentSearches); Storage.setItem('recentSearches', JSON.stringify(snapshot.recentSearches));
    if (snapshot.profile) Storage.setItem('user_profile', JSON.stringify(snapshot.profile));
    if (snapshot.reminder) { setReminderSettings(snapshot.reminder); Storage.setItem('reading_reminder_settings', JSON.stringify(snapshot.reminder)); }
    setIsDarkMode(snapshot.darkMode); Storage.setItem('darkMode', JSON.stringify(snapshot.darkMode));
    Storage.setItem('reader_theme', snapshot.readerTheme); Storage.setItem('reader_font_size', snapshot.readerFontSize);
    setProfileVersion((v) => v + 1);
  }, []);
  const accountSync = useAccountSync({
    getSnapshot: getSyncSnapshot, applySnapshot: applySyncSnapshot,
  });
  const refreshCatalog = useCallback(async () => {
    const config = catalogConfig();
    if (!config) return;
    try {
      const result = await fetchDatabaseCatalog(config, accountSync.session);
      if (!result.initialized) return;
      catalogRef.current = result.books;
      catalogSourceRef.current = 'database';
      setBooks((current) => {
        const merged = mergeCatalog(result.books, current, false);
        Storage.setItem('books', JSON.stringify(merged));
        return merged;
      });
    } catch {
      // Database catalog is optional until activation; GitHub fallback stays live.
    }
  }, [accountSync.session]);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    let cancelled = false;
    const config = catalogConfig();
    if (!config || !accountSync.session) {
      setIsAdmin(false);
      return;
    }
    void accountSync.getFreshSession()
      .then((session) => checkAdminAccess(config, session))
      .then((result) => { if (!cancelled) setIsAdmin(result.access === 'admin'); })
      .catch(() => { if (!cancelled) setIsAdmin(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountSync.session?.user.id]);

  useEffect(() => {
    const checkHash = () => {
      const match = window.location.hash.match(/^#book-(\d+)$/);
      if (!match) return;
      const target = booksRef.current.find((b) => b.id === Number(match[1]));
      if (target) {
        setSelectedBook(target);
        setShowModal(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Persist helpers
  const persistBooks = (updatedBooks: Book[]) => {
    setBooks(updatedBooks);
    Storage.setItem('books', JSON.stringify(updatedBooks));
  };


  const persistStats = (updatedStats: UserStats) => {
    setUserStats(updatedStats);
  };

  // Persist stats outside state updaters (updaters must stay pure).
  useEffect(() => {
    Storage.setItem('userStats', JSON.stringify(userStats));
  }, [userStats]);

  const persistHighlights = (updatedHighlights: Highlight[]) => {
    setHighlights(updatedHighlights);
    Storage.setItem('highlights', JSON.stringify(updatedHighlights));
  };

  const persistNotes = (updatedNotes: Note[]) => {
    setNotes(updatedNotes);
    Storage.setItem('notes', JSON.stringify(updatedNotes));
  };

  // Toggle Download for Offline Mode
  const toggleDownload = (bookId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = books.map((b) => {
      if (b.id === bookId) {
        const nextDownloaded = !b.isDownloaded;
        return {
          ...b,
          isDownloaded: nextDownloaded,
          downloadsCount: (b.downloadsCount || 120) + (nextDownloaded ? 1 : -1),
        };
      }
      return b;
    });
    persistBooks(updated);

    if (selectedBook?.id === bookId) {
      setSelectedBook((prev) =>
        prev ? { ...prev, isDownloaded: !prev.isDownloaded } : null
      );
    }
  };

  // Remove downloaded book
  const handleRemoveDownloadedBook = (bookId: number) => {
    const updated = books.map((b) =>
      b.id === bookId ? { ...b, isDownloaded: false } : b
    );
    persistBooks(updated);
  };

  // Gamification: Add reading minutes and award XP
  const handleLogReadingMinutes = useCallback((mins: number) => {
    setUserStats((prev) => {
      const today = localDateKey();
      const isNewDay = prev.lastReadDate !== today;
      const yesterday = localDateKey(new Date(Date.now() - 86400000));
      const streakDays = isNewDay
        ? prev.lastReadDate === yesterday
          ? prev.streakDays + 1
          : 1
        : Math.max(prev.streakDays, 1);
      const xpPoints = prev.xpPoints + mins * 5;
      return {
        ...prev,
        todayMinutesRead: (isNewDay ? 0 : prev.todayMinutesRead) + mins,
        xpPoints,
        level: Math.floor(xpPoints / 150) + 1,
        streakDays,
        lastReadDate: today,
      };
    });
  }, []);

  // Update Daily goal
  const handleUpdateDailyGoal = (minutes: number) => {
    const updated = {
      ...userStats,
      dailyGoalMinutes: minutes,
    };
    persistStats(updated);
  };

  // Toggle favorite
  const toggleFavorite = (bookId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = books.map((b) =>
      b.id === bookId ? { ...b, isFavorite: !b.isFavorite } : b
    );
    persistBooks(updated);
    if (selectedBook?.id === bookId) {
      setSelectedBook((prev) => (prev ? { ...prev, isFavorite: !prev.isFavorite } : null));
    }
  };

  // Toggle read status + XP award
  const toggleRead = (bookId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    let completionDelta = 0;
    const updated = books.map((b) => {
      if (b.id === bookId) {
        const nextRead = !b.isRead;
        completionDelta = nextRead ? 1 : -1;
        return {
          ...b,
          isRead: nextRead,
          progress: nextRead ? Math.max(b.progress, 1) : 0,
        };
      }
      return b;
    });
    persistBooks(updated);

    if (completionDelta !== 0) {
      setUserStats((prev) => {
        const newXp = Math.max(0, prev.xpPoints + completionDelta * 50);
        return {
          ...prev,
          completedBooksThisMonth: Math.max(0, prev.completedBooksThisMonth + completionDelta),
          xpPoints: newXp,
          level: Math.floor(newXp / 150) + 1,
        };
      });
    }

    if (selectedBook?.id === bookId) {
      setSelectedBook((prev) =>
        prev
          ? {
              ...prev,
              isRead: !prev.isRead,
              progress: !prev.isRead ? Math.max(prev.progress, 1) : 0,
            }
          : null
      );
    }
  };

  // Toggle Want to Read (نوبت مطالعه / موضوع کتاب‌هایی که باید خوانده شود)
  const toggleWantToRead = (bookId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = books.map((b) =>
      b.id === bookId ? { ...b, isWantToRead: !b.isWantToRead } : b
    );
    persistBooks(updated);
    if (selectedBook?.id === bookId) {
      setSelectedBook((prev) => (prev ? { ...prev, isWantToRead: !prev.isWantToRead } : null));
    }
  };

  // Add User Review and recalculate average rating
  const handleAddReview = (
    bookId: number,
    reviewData: { userName: string; rating: number; comment: string }
  ) => {
    const newReview = {
      id: `rev-${Date.now()}`,
      bookId,
      userName: reviewData.userName,
      rating: reviewData.rating,
      comment: reviewData.comment,
      date: 'لحظاتی پیش',
      likesCount: 0,
      isLiked: false,
    };

    const updated = books.map((b) => {
      if (b.id === bookId) {
        const existingReviews = b.reviews || [];
        const newReviews = [newReview, ...existingReviews];
        const avg = Number(
          (newReviews.reduce((sum, r) => sum + r.rating, 0) / newReviews.length).toFixed(1)
        );
        return {
          ...b,
          reviews: newReviews,
          rating: avg,
          ratingCount: (b.ratingCount || 0) + 1,
        };
      }
      return b;
    });

    persistBooks(updated);
    if (selectedBook?.id === bookId) {
      const updatedTarget = updated.find((b) => b.id === bookId);
      if (updatedTarget) setSelectedBook(updatedTarget);
    }
  };

  // Like or unlike a review
  const handleLikeReview = (bookId: number, reviewId: string) => {
    const updated = books.map((b) => {
      if (b.id === bookId && b.reviews) {
        const newReviews = b.reviews.map((r) => {
          if (r.id === reviewId) {
            const isLiked = !r.isLiked;
            return {
              ...r,
              isLiked,
              likesCount: isLiked ? r.likesCount + 1 : Math.max(0, r.likesCount - 1),
            };
          }
          return r;
        });
        return { ...b, reviews: newReviews };
      }
      return b;
    });

    persistBooks(updated);
    if (selectedBook?.id === bookId) {
      const updatedTarget = updated.find((b) => b.id === bookId);
      if (updatedTarget) setSelectedBook(updatedTarget);
    }
  };

  // Toggle dark mode
  const toggleDarkMode = () => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    Storage.setItem('darkMode', JSON.stringify(newMode));
  };

  // Open in-app reader (100% Free)
  const handleOpenReader = (book: Book, chapterIndex?: number) => {
    setReaderChapterIndex(chapterIndex);
    if (window.location.hash.startsWith('#book-')) {
      history.replaceState(null, '', window.location.pathname);
    }
    setReaderBook(book);
    setReaderVisible(true);
    setShowModal(false);
  };

  // Save reading progress
  const handleSaveProgress = (bookId: number, progressValue: number) => {
    let completedNow = false;
    const updated = books.map((b) => {
      if (b.id === bookId) {
        const isNowFinished = progressValue >= 0.98 && !b.isRead;
        if (isNowFinished) completedNow = true;
        return {
          ...b,
          progress: Math.max(b.progress || 0, Math.min(1, progressValue)),
          isRead: isNowFinished ? true : b.isRead,
        };
      }
      return b;
    });
    persistBooks(updated);

    if (completedNow) {
      setUserStats((prev) => {
        const xpPoints = prev.xpPoints + 50;
        return {
          ...prev,
          completedBooksThisMonth: prev.completedBooksThisMonth + 1,
          xpPoints,
          level: Math.floor(xpPoints / 150) + 1,
        };
      });
    }

    if (readerBook?.id === bookId) {
      setReaderBook((prev) =>
        prev
          ? {
              ...prev,
              progress: Math.max(prev.progress || 0, Math.min(1, progressValue)),
              isRead: prev.isRead || progressValue >= 0.98,
            }
          : null
      );
    }
  };

  // Close reader
  const handleCloseReader = (finalProgress?: number) => {
    if (readerBook && finalProgress !== undefined) {
      handleSaveProgress(readerBook.id, finalProgress);
    }
    setReaderVisible(false);
    setReaderBook(null);
  };

  // Add / delete highlight
  const handleAddHighlight = (highlightData: Omit<Highlight, 'id' | 'createdAt'>) => {
    const newHighlight: Highlight = {
      ...highlightData,
      id: `hl-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    persistHighlights([newHighlight, ...highlights]);
  };

  const handleDeleteHighlight = (id: string) => {
    persistHighlights(highlights.filter((h) => h.id !== id));
  };

  // Add / delete note
  const handleAddNote = (noteData: Omit<Note, 'id' | 'createdAt'>) => {
    const newNote: Note = {
      ...noteData,
      id: `nt-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    persistNotes([newNote, ...notes]);
  };

  const handleDeleteNote = (id: string) => {
    persistNotes(notes.filter((n) => n.id !== id));
  };

  // Search commit
  const handleCommitSearch = (query: string) => {
    const clean = query.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    setRecentSearches((prev) => {
      const updated = [clean, ...prev.filter((q) => normalizeFa(q) !== normalizeFa(clean))].slice(0, 6);
      Storage.setItem('recentSearches', JSON.stringify(updated));
      return updated;
    });
  };

  const handleRemoveRecentSearch = (query: string) => {
    setRecentSearches((prev) => {
      const updated = prev.filter((q) => q !== query);
      Storage.setItem('recentSearches', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSelectSuggestion = (suggestion: SearchSuggestion) => {
    if (suggestion.kind === 'book' && suggestion.bookId) {
      const target = books.find((b) => b.id === suggestion.bookId);
      handleCommitSearch(suggestion.label);
      if (target) { setSelectedBook(target); setShowModal(true); }
      return;
    }
    if (suggestion.kind === 'category') {
      setSelectedCategory(suggestion.label);
      setSearchQuery('');
      setCurrentTab('home');
      return;
    }
    if (suggestion.kind === 'tag') {
      setSelectedTag(suggestion.label);
      setSearchQuery('');
      setCurrentTab('home');
      return;
    }
    setSearchQuery(suggestion.label);
    handleCommitSearch(suggestion.label);
    setCurrentTab('home');
  };

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    Storage.setItem('recentSearches', JSON.stringify([]));
  };

  const handleClearAllFilters = () => {
    setSearchQuery('');
    setSelectedCategory('همه');
    setSelectedTag('');
    setMaxReadMinutes(0);
    setSortBy('relevance');
    setYearFrom(1900);
    setYearTo(new Date().getFullYear());
  };

  const resetLocalData = () => {
    persistBooks(mergeCatalog(catalogRef.current, null, catalogSourceRef.current !== 'database'));
    persistStats(initialUserStats);
    persistHighlights([]);
    persistNotes([]);
    setRecentSearches([]);
    Storage.setItem('recentSearches', JSON.stringify([]));
    const reminder = { enabled: false, time: '20:30', soundEnabled: true, pushPermission: 'default' as const };
    setReminderSettings(reminder);
    Storage.setItem('reading_reminder_settings', JSON.stringify(reminder));
    try {
      localStorage.removeItem('user_profile');
      localStorage.removeItem('app_ads');
      localStorage.removeItem('reader_theme');
      localStorage.removeItem('reader_font_size');
      localStorage.removeItem('dibacheh_feedback_draft');
    } catch { /* ignore */ }
    setProfileVersion((v) => v + 1);
  };

  const openInfo = (section: InfoSection) => {
    setInfoSection(section);
    setCurrentTab('about');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetData = () => {
    if (window.confirm('آیا مایل به بازنشانی اطلاعات ذخیره‌شده در این مرورگر هستید؟')) resetLocalData();
  };

  const handleExportBackup = () => {
    const backup: DibachehBackup = {
      app: 'dibacheh', version: 1, exportedAt: new Date().toISOString(), books, stats: userStats,
      notes, highlights, recentSearches,
      profile: safeParse(Storage.getItem('user_profile'), null), reminder: reminderSettings,
      darkMode: isDarkMode,
      readerTheme: (Storage.getItem('reader_theme') as DibachehBackup['readerTheme']) || 'light',
      readerFontSize: (Storage.getItem('reader_font_size') as DibachehBackup['readerFontSize']) || 'base',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `dibacheh-backup-${localDateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (text: string): boolean => {
    const backup = parseBackup(text);
    if (!backup) return false;
    persistBooks(mergeCatalog(catalogRef.current, backup.books, catalogSourceRef.current !== 'database'));
    persistStats({ ...initialUserStats, ...backup.stats });
    persistNotes(backup.notes);
    persistHighlights(backup.highlights);
    setRecentSearches(backup.recentSearches);
    Storage.setItem('recentSearches', JSON.stringify(backup.recentSearches));
    if (backup.profile) Storage.setItem('user_profile', JSON.stringify(backup.profile));
    if (backup.reminder) {
      setReminderSettings(backup.reminder);
      Storage.setItem('reading_reminder_settings', JSON.stringify(backup.reminder));
    }
    setIsDarkMode(backup.darkMode);
    Storage.setItem('darkMode', JSON.stringify(backup.darkMode));
    Storage.setItem('reader_theme', backup.readerTheme);
    Storage.setItem('reader_font_size', backup.readerFontSize);
    setProfileVersion((v) => v + 1);
    return true;
  };

  // Book of the Day item
  const bookOfDay = useMemo(() => {
    return books.find((b) => b.isBookOfDay) || books[0];
  }, [books]);

  const categories = useMemo(() => categoryOptions(books), [books]);
  const tags = useMemo(() => allTags(books), [books]);
  const suggestions = useMemo(() => searchSuggestions(books, searchQuery), [books, searchQuery]);
  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCategory !== 'همه' || selectedTag || maxReadMinutes > 0 || yearFrom > 1900 || yearTo < new Date().getFullYear());

  useEffect(() => {
    if (selectedCategory !== 'همه' && !categories.some((c) => c.name === selectedCategory)) setSelectedCategory('همه');
    if (selectedTag && !tags.some((t) => t.name === selectedTag)) setSelectedTag('');
  }, [categories, tags, selectedCategory, selectedTag]);

  // Shareable search/category/tag/sort state in the URL (book hash is preserved).
  useEffect(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCategory !== 'همه') params.set('category', selectedCategory);
    if (selectedTag) params.set('tag', selectedTag);
    if (sortBy !== 'relevance') params.set('sort', sortBy);
    if (currentTab === 'about') params.set('page', infoSection);
    if (currentTab === 'admin') params.set('page', 'admin');
    if (currentTab === 'categories' || currentTab === 'library' || currentTab === 'profile') params.set('page', currentTab);
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      history.replaceState(null, '', next);
    }
  }, [searchQuery, selectedCategory, selectedTag, sortBy, currentTab, infoSection]);

  useEffect(() => {
    const onPopState = () => {
      const state = initialUrlState();
      setSearchQuery(state.q);
      setSelectedCategory(state.category);
      setSelectedTag(state.tag);
      setSortBy(state.sort);
      const page = new URLSearchParams(window.location.search).get('page');
      if (state.admin) {
        setCurrentTab('admin');
      } else if (page === 'categories' || page === 'library' || page === 'profile') {
        setCurrentTab(page);
      } else if (page) {
        setInfoSection(state.page);
        setCurrentTab('about');
      } else {
        setCurrentTab('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const pageMeta = currentTab === 'categories'
      ? { title: 'دسته‌بندی کتاب‌ها | دیباچه', description: 'خلاصه کتاب‌های دیباچه را بر اساس موضوع پیدا کن.' }
      : currentTab === 'library'
      ? { title: 'کتابخانه من | دیباچه', description: 'کتاب‌های در حال مطالعه، علاقه‌مندی‌ها، یادداشت‌ها و هایلایت‌های تو در دیباچه.' }
      : currentTab === 'profile'
      ? { title: 'پروفایل | دیباچه', description: 'حساب، آمار مطالعه و تنظیمات دیباچه.' }
      : currentTab === 'admin'
      ? { title: 'مدیریت کتاب‌ها | دیباچه', description: 'پنل خصوصی مدیریت کتاب‌های دیباچه.' }
      : currentTab === 'about'
      ? infoSection === 'suggest'
        ? { title: 'پیشنهاد کتاب | دیباچه', description: 'کتابی را برای افزودن به دیباچه پیشنهاد بده و پیامت را با کپی، تلگرام یا GitHub بفرست.' }
        : infoSection === 'contact'
          ? { title: 'تماس و نظر | دیباچه', description: 'نظر، پیشنهاد بهبود یا گزارش ایراد دیباچه را آماده و با کپی، تلگرام یا GitHub ارسال کن.' }
          : { title: 'درباره دیباچه | خلاصه کتاب فارسی', description: 'دیباچه چیست، خلاصه‌ها چطور کار می‌کنند، اطلاعاتت کجا می‌ماند و قدم‌های بعدی برنامه چیست.' }
      : { title: 'دیباچه | خلاصه کتاب‌های برگزیده به فارسی', description: 'در دیباچه خلاصه کتاب‌های برگزیده را به فارسی بخوانید؛ با جست‌وجو، علاقه‌مندی، یادداشت و هایلایت.' };
    document.title = pageMeta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', pageMeta.description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', pageMeta.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', pageMeta.description);
  }, [currentTab, infoSection]);

  // Filtered, ranked and sorted books
  const filteredBooks = useMemo(() => {
    const base = books.filter((book) => {
      const matchesCategory = selectedCategory === 'همه' || book.category === selectedCategory;
      const matchesTag = !selectedTag || (book.tags || []).includes(selectedTag);
      const matchesYear = book.publishYear >= yearFrom && book.publishYear <= yearTo;
      const matchesReadTime = maxReadMinutes === 0 || readMinutes(book) <= maxReadMinutes;
      let matchesTab = true;
      if (currentTab === 'favorites') matchesTab = book.isFavorite;
      else if (currentTab === 'read') matchesTab = book.isRead;
      else if (currentTab === 'offline') matchesTab = !!book.isDownloaded;
      else if (currentTab === 'wantToRead') matchesTab = !!book.isWantToRead;
      return matchesCategory && matchesTag && matchesTab && matchesYear && matchesReadTime;
    });
    const ranked = searchBooks(base, searchQuery);
    if (sortBy === 'relevance') return ranked;
    return [...ranked].sort((a, b) => {
      if (sortBy === 'newest') return b.publishYear - a.publishYear || a.title.localeCompare(b.title, 'fa');
      if (sortBy === 'oldest') return a.publishYear - b.publishYear || a.title.localeCompare(b.title, 'fa');
      if (sortBy === 'shortest') return readMinutes(a) - readMinutes(b) || a.title.localeCompare(b.title, 'fa');
      return a.title.localeCompare(b.title, 'fa');
    });
  }, [books, searchQuery, selectedCategory, selectedTag, maxReadMinutes, yearFrom, yearTo, currentTab, sortBy]);

  
  // Optional shadow comparison: the existing local search remains authoritative.
  // Both deployment switches must be explicitly enabled; failures never affect UI.
  useEffect(() => {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
    const config = catalogConfig();
    const eligible = searchQuery.trim().length > 0
      && currentTab === 'home'
      && selectedCategory === 'همه'
      && !selectedTag
      && maxReadMinutes === 0
      && yearFrom === 1900
      && yearTo >= new Date().getFullYear()
      && sortBy === 'relevance';
    if (!config || !eligible || !isCatalogSearchShadowEnabled(env) || typeof navigator !== 'undefined' && !navigator.onLine) return;

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      try {
        const client = createSupabaseCatalogClient(config, supabaseRequest);
        const page = await client.search(searchQuery.trim(), 24, null);
        if (cancelled) return;
        const expectedIds = filteredBooks.slice(0, 24).map((book) => book.id);
        const actualIds = page.items.map((book) => book.id);
        const comparison = compareCatalogSearchIds(expectedIds, actualIds);
        if (!comparison.matches) {
          console.warn('Dibacheh search shadow parity mismatch', {
            expectedCount: comparison.expectedCount,
            actualCount: comparison.actualCount,
          });
        }
      } catch {
        // Shadow requests are diagnostic only; the live local search is untouched.
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [
    searchQuery, currentTab, selectedCategory, selectedTag, maxReadMinutes,
    yearFrom, yearTo, sortBy, filteredBooks,
  ]);

  const totalFavorites = books.filter((b) => b.isFavorite).length;
  const totalRead = books.filter((b) => b.isRead).length;
  const totalDownloaded = books.filter((b) => b.isDownloaded).length;
  const totalWantToRead = books.filter((b) => b.isWantToRead).length;

  const renderFilterBar = (showCategories: boolean) => (
            <FilterBar
              currentTab={currentTab}
              onSelectTab={setCurrentTab}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onCommitSearch={handleCommitSearch}
              recentSearches={recentSearches}
              onSelectRecentSearch={(term) => setSearchQuery(term)}
              onClearRecentSearches={handleClearRecentSearches}
              onRemoveRecentSearch={handleRemoveRecentSearch}
              suggestions={suggestions}
              onSelectSuggestion={handleSelectSuggestion}
              showFilterPanel={showFilterPanel}
              onToggleFilterPanel={() => setShowFilterPanel(!showFilterPanel)}
              maxReadMinutes={maxReadMinutes}
              onMaxReadMinutesChange={setMaxReadMinutes}
              yearFrom={yearFrom}
              onYearFromChange={setYearFrom}
              yearTo={yearTo}
              onYearToChange={setYearTo}
              onClearAllFilters={handleClearAllFilters}
              categories={categories}
              totalBooks={books.length}
              selectedCategory={selectedCategory}
              onSelectCategory={(category) => { setSelectedCategory(category); setCurrentTab('home'); }}
              tags={tags}
              selectedTag={selectedTag}
              onSelectTag={(tag) => { setSelectedTag(tag); setCurrentTab('home'); }}
              sortBy={sortBy}
              onSortChange={setSortBy}
              totalFiltered={filteredBooks.length}
              totalFavorites={totalFavorites}
              totalRead={totalRead}
              totalDownloaded={totalDownloaded}
              totalWantToRead={totalWantToRead}
              totalNotesAndHighlights={highlights.length + notes.length}
              isDarkMode={isDarkMode}
              showCategories={showCategories}
            />
  );

  return (
    <Suspense fallback={null}>
    <div
      className={`min-h-screen transition-colors duration-200 ${
        isDarkMode ? 'bg-neutral-950 text-neutral-100' : 'bg-neutral-100 text-neutral-900'
      }`}
    >
      {/* Offline Status Real-time Notification */}
      <OfflineIndicator />

      {/* Outer wrapper - optionally in Phone Frame or full-width responsive */}
      <div
        className={`mx-auto transition-all duration-300 ${
          isPhoneFrame
            ? 'max-w-md my-4 sm:my-8 rounded-[40px] shadow-2xl border-8 border-neutral-800 dark:border-neutral-700 overflow-hidden bg-neutral-50 dark:bg-neutral-900 min-h-[780px]'
            : 'w-full max-w-6xl min-h-screen bg-neutral-50 dark:bg-neutral-900 shadow-xs pb-20 sm:pb-0'
        }`}
      >
        {/* Header with PWA button, profile & admin nav */}
        <Header
          currentTab={currentTab}
          onChangeTab={setCurrentTab}
          isDarkMode={isDarkMode}
          onToggleDarkMode={toggleDarkMode}
          isPhoneFrame={isPhoneFrame}
          onTogglePhoneFrame={() => setIsPhoneFrame(!isPhoneFrame)}
          onOpenDailyReminder={() => setShowReminderModal(true)}
          reminderEnabled={reminderSettings.enabled}
          showAdmin={isAdmin || currentTab === 'admin'}
        />

        {/* Render Views Based on Tab */}
        {currentTab === 'admin' ? (
          <AdminPanel
            account={accountSync}
            fallbackBooks={initialBooks}
            isDarkMode={isDarkMode}
            onGoProfile={() => setCurrentTab('profile')}
            onGoHome={() => setCurrentTab('home')}
            onCatalogChanged={refreshCatalog}
          />
        ) : currentTab === 'profile' || currentTab === 'library' ? (
          <UserProfileView
            key={`${profileVersion}-${currentTab}`}
            stats={userStats}
            books={books}
            notes={notes}
            highlights={highlights}
            onOpenBook={(book) => { setSelectedBook(book); setShowModal(true); }}
            onOpenReader={handleOpenReader}
            onGoHome={() => setCurrentTab('home')}
            onToggleFavorite={(id) => toggleFavorite(id)}
            onToggleWantToRead={(id) => toggleWantToRead(id)}
            onToggleRead={(id) => toggleRead(id)}
            onToggleDownload={(id) => toggleDownload(id)}
            onDeleteNote={handleDeleteNote}
            onDeleteHighlight={handleDeleteHighlight}
            dailyReminderSettings={reminderSettings}
            onOpenDailyReminder={() => setShowReminderModal(true)}
            isDarkMode={isDarkMode}
            onToggleDarkMode={toggleDarkMode}
            onUpdateDailyGoal={handleUpdateDailyGoal}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetData={resetLocalData}
            onOpenInfo={openInfo}
            accountSync={accountSync}
            mode={currentTab === 'library' ? 'library' : 'profile'}
            initialLibraryTab={libraryTab}
            onOpenLibrary={(tab) => { setLibraryTab(tab); setCurrentTab('library'); }}
            isAdmin={isAdmin}
            onOpenAdmin={() => setCurrentTab('admin')}
          />
        ) : currentTab === 'about' ? (
          <AboutContactView
            section={infoSection}
            bookCount={books.length}
            categories={categories.map((category) => category.name)}
            isDarkMode={isDarkMode}
            onSectionChange={openInfo}
            onGoHome={() => setCurrentTab('home')}
          />
        ) : (
          <>
            {currentTab === 'home' && !hasActiveFilters && (
              <section aria-label="معرفی دیباچه" className="px-4 sm:px-6 pt-4 sm:pt-6">
                <div className="overflow-hidden rounded-[2rem] bg-gradient-to-l from-blue-700 via-blue-600 to-indigo-600 text-white shadow-md">
                  <div className="grid items-center gap-5 p-5 sm:grid-cols-[1fr_auto] sm:p-7">
                    <div>
                      <span className="inline-flex rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-black">رایگان · فارسی · بدون نیاز به حساب</span>
                      <h2 className="mt-3 text-[1.65rem] font-black leading-[1.45] sm:text-[2rem]">خلاصه کتاب‌های مهم، در چند دقیقه</h2>
                      <p className="mt-2 max-w-xl text-sm leading-8 text-blue-50">از بین {books.length} خلاصه برگزیده، موضوع مورد علاقه‌ات را پیدا کن و همان حالا خواندن را شروع کن.</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-blue-50">
                        <span className="rounded-full bg-white/12 px-2.5 py-1">{books.length} کتاب</span>
                        <span className="rounded-full bg-white/12 px-2.5 py-1">۶ بخش برای هر کتاب</span>
                        <span className="rounded-full bg-white/12 px-2.5 py-1">هر خلاصه حدود ۱۰ دقیقه</span>
                      </div>
                    </div>
                    <div className="hidden items-end gap-2 sm:flex" aria-hidden="true">
                      {books.filter((book) => book.isTrending || book.isBookOfDay).slice(0, 3).map((book, index) => (
                        <span key={book.id} className="contents"><BookCover book={book} className={`w-24 rounded-2xl shadow-2xl lg:w-28 ${index === 1 ? 'h-44 lg:h-52' : 'h-36 lg:h-44'} ${index === 0 ? '-rotate-3' : index === 2 ? 'rotate-3' : ''}`} /></span>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {renderFilterBar(false)}


            {currentTab === 'categories' && (
              <main className="px-4 sm:px-6 py-4 pb-10">
                <div className="mb-3">
                  <h2 className="text-lg font-black sm:text-xl">دسته‌بندی‌ها</h2>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">امروز چی می‌خوای بخونی؟ یک موضوع را انتخاب کن.</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {categories.map((category) => (
                    <button
                      key={category.name}
                      type="button"
                      onClick={() => { setSelectedCategory(category.name); setCurrentTab('home'); }}
                      className={`min-h-[6.25rem] rounded-2xl border p-3 text-right transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${isDarkMode ? 'bg-neutral-800/90 border-neutral-700 hover:border-blue-500' : 'bg-white border-neutral-200 hover:border-blue-300'}`}
                    >
                      <span className="flex items-start gap-2.5">
                        <CategoryMotif name={category.name} />
                        <span className="min-w-0 flex-1 pt-0.5">
                          <span className="block truncate text-sm font-black leading-6">{category.name}</span>
                          <span className="mt-0.5 inline-flex rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold leading-4 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">{category.count} کتاب</span>
                        </span>
                      </span>
                      <span className="mt-2 block text-[11px] leading-5 text-neutral-500 dark:text-neutral-400 line-clamp-2">{categoryDescriptions[category.name] || category.tags.slice(0, 3).join('، ')}</span>
                    </button>
                  ))}
                </div>
                {tags.length > 0 && (
                  <section aria-label="برچسب‌های موضوعی" className="mt-5">
                    <h3 className="mb-2 text-sm font-black">برچسب‌های پرکاربرد</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {tags.slice(0, 24).map((tag) => (
                        <button key={tag.name} type="button" onClick={() => { setSelectedTag(tag.name); setCurrentTab('home'); }} className="rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 transition hover:border-purple-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                          #{tag.name} <span className="opacity-60">({tag.count})</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </main>
            )}

            {currentTab === 'home' && !hasActiveFilters && (
              <ContinueReadingSection
                books={books}
                onSelectBook={(b) => { setSelectedBook(b); setShowModal(true); }}
                onOpenReader={handleOpenReader}
                isDarkMode={isDarkMode}
              />
            )}


            {/* Curated Recommendations by Subject / Topic (جدید، ترند، پیشنهادی، مشهور، باید بخوانم) */}
            {currentTab === 'home' && !hasActiveFilters && (
              <div className="px-4 sm:px-6 pt-2">
                <BookCuratedSections
                  books={books}
                  onSelectBook={(b) => {
                    setSelectedBook(b);
                    setShowModal(true);
                  }}
                  onOpenReader={handleOpenReader}
                  onToggleFavorite={toggleFavorite}
                  onToggleWantToRead={toggleWantToRead}
                  onToggleDownload={toggleDownload}
                  onSelectCategory={(category) => { setSelectedCategory(category); setCurrentTab('home'); }}
                  onSelectTag={(tag) => { setSelectedTag(tag); setCurrentTab('home'); }}
                  isDarkMode={isDarkMode}
                />
              </div>
            )}

            {/* Main View: Book Grid OR Notes & Highlights Tab */}
            {currentTab !== 'categories' && (
            <main className="px-4 sm:px-6 py-5">
              {currentTab === 'notes' ? (
                <NotesHighlightsView
                  highlights={highlights}
                  notes={notes}
                  onDeleteHighlight={handleDeleteHighlight}
                  onDeleteNote={handleDeleteNote}
                  onOpenBook={(bookId) => {
                    const target = books.find((b) => b.id === bookId);
                    if (target) {
                      setSelectedBook(target);
                      setShowModal(true);
                    }
                  }}
                  isDarkMode={isDarkMode}
                />
              ) : filteredBooks.length > 0 ? (
                <div className="space-y-5 pb-10">
                  {/* Category / Library Heading when on Home */}
                  {currentTab === 'home' && hasActiveFilters && (
                    <div className="pt-2 pb-2 border-b border-neutral-200/60 dark:border-neutral-800">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm sm:text-base font-bold">{searchQuery ? `نتیجه جست‌وجوی «${searchQuery}»` : selectedTag ? `کتاب‌های #${selectedTag}` : selectedCategory}</h3>
                        <span className="text-xs text-neutral-400 shrink-0">{filteredBooks.length} کتاب</span>
                      </div>
                      {selectedCategory !== 'همه' && categoryDescriptions[selectedCategory] && (
                        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{categoryDescriptions[selectedCategory]}</p>
                      )}
                    </div>
                  )}
                  {currentTab === 'home' && !hasActiveFilters && (
                    <div className="flex items-center justify-between pt-2 pb-1 border-b border-neutral-200/60 dark:border-neutral-800">
                      <h3 className="text-base sm:text-lg font-black leading-7 text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
                        <span>📚</span>
                        <span>همه خلاصه‌ها</span>
                      </h3>
                      <span className="text-xs text-neutral-400">
                        {filteredBooks.length} کتاب
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredBooks.map((book) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        onSelect={(b) => {
                          setSelectedBook(b);
                          setShowModal(true);
                        }}
                        onToggleFavorite={toggleFavorite}
                        onToggleWantToRead={toggleWantToRead}
                        onToggleRead={toggleRead}
                        onToggleDownload={toggleDownload}
                        onSelectCategory={(category) => { setSelectedCategory(category); setCurrentTab('home'); }}
                        onSelectTag={(tag) => { setSelectedTag(tag); setCurrentTab('home'); }}
                        isDarkMode={isDarkMode}
                      />
                    ))}
                  </div>

                </div>
              ) : (
                <div className="py-16 text-center space-y-3">
                  <div className="w-16 h-16 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-400 flex items-center justify-center mx-auto text-2xl">
                    {currentTab === 'favorites'
                      ? '❤️'
                      : currentTab === 'read'
                      ? '📖'
                      : currentTab === 'offline'
                      ? '📥'
                      : currentTab === 'wantToRead'
                      ? '🎯'
                      : '🔍'}
                  </div>
                  <p className="text-base font-medium text-neutral-600 dark:text-neutral-300">
                    {currentTab === 'favorites'
                      ? 'هنوز کتابی را نشان نکرده‌ای؛ روی قلب هر کتاب بزن تا اینجا بیاید.'
                      : currentTab === 'read'
                      ? 'هنوز کتابی را تمام نکرده‌ای؛ اولین خلاصه منتظر توست.'
                      : currentTab === 'offline'
                      ? 'هنوز کتابی برای آفلاین ذخیره نکرده‌ای؛ روی آیکون دانلود هر کتاب بزن.'
                      : currentTab === 'wantToRead'
                      ? 'نوبت مطالعه‌ات خالی است؛ با نشانک، کتاب بعدی را انتخاب کن.'
                      : 'چیزی پیدا نشد؛ یک کلمه دیگر امتحان کن یا فیلترها را پاک کن.'}
                  </p>
                  {currentTab === 'home' && hasActiveFilters && (
                    <div className="pt-2 space-y-2">
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">شاید یکی از این موضوع‌ها به کارت بیاید:</p>
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {categories.slice(0, 4).map((category) => (
                          <button key={category.name} type="button" onClick={() => { setSearchQuery(''); setSelectedTag(''); setSelectedCategory(category.name); }} className="rounded-full border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-xs hover:border-blue-500">{category.name}</button>
                        ))}
                        {tags.slice(0, 4).map((tag) => (
                          <button key={tag.name} type="button" onClick={() => { setSearchQuery(''); setSelectedCategory('همه'); setSelectedTag(tag.name); }} className="rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 px-3 py-1.5 text-xs">#{tag.name}</button>
                        ))}
                      </div>
                    </div>
                  )}
                  {hasActiveFilters && (
                    <button
                      onClick={handleClearAllFilters}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                    >
                      پاک کردن فیلترها و دیدن همه کتاب‌ها
                    </button>
                  )}
                  {currentTab === 'home' && searchQuery.trim() && (
                    <div>
                      <button onClick={() => openInfo('suggest')} className="mt-1 px-4 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">این کتاب را به دیباچه پیشنهاد بده</button>
                    </div>
                  )}
                </div>
              )}
            </main>
            )}
          </>
        )}

        <footer className="border-t border-neutral-200/70 dark:border-neutral-800 px-4 sm:px-6 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            <p className="font-bold">دیباچه؛ خلاصه کتاب فارسی، ساده و شفاف</p>
            <nav aria-label="پیوندهای دیباچه" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <button onClick={() => openInfo('about')} className="flex items-center gap-1 hover:text-blue-600 font-bold"><Info className="w-3.5 h-3.5" /> درباره</button>
              <button onClick={() => openInfo('suggest')} className="flex items-center gap-1 hover:text-blue-600 font-bold"><Lightbulb className="w-3.5 h-3.5" /> پیشنهاد کتاب</button>
              <button onClick={() => openInfo('contact')} className="flex items-center gap-1 hover:text-blue-600 font-bold"><MessageCircle className="w-3.5 h-3.5" /> تماس و نظر</button>
              <button onClick={handleResetData} className="flex items-center gap-1 hover:text-red-600 font-bold" title="بازنشانی اطلاعات ذخیره‌شده در این مرورگر"><RotateCcw className="w-3.5 h-3.5" /> بازنشانی اطلاعات من</button>
            </nav>
          </div>
        </footer>

        <BottomTabs currentTab={currentTab} onChangeTab={setCurrentTab} isDarkMode={isDarkMode} />

        {/* Book Details Modal & Dynamic SEO */}
        <BookDetailsModal
          book={selectedBook}
          allBooks={books}
          isOpen={showModal}
          onClose={() => {
            setShowModal(false);
            if (window.location.hash.startsWith('#book-')) {
              history.replaceState(null, '', window.location.pathname);
            }
          }}
          onToggleFavorite={(id) => toggleFavorite(id)}
          onToggleRead={(id) => toggleRead(id)}
          onToggleDownload={(id) => toggleDownload(id)}
          onToggleWantToRead={(id) => toggleWantToRead(id)}
          onAddReview={(bookId, review) => handleAddReview(bookId, review)}
          onLikeReview={(bookId, reviewId) => handleLikeReview(bookId, reviewId)}
          onOpenReader={handleOpenReader}
          onSelectRelatedBook={(b) => setSelectedBook(b)}
          isDarkMode={isDarkMode}
        />

        {/* In-App Reader Modal with Highlighting, Notes, DRM security, and Similar Books */}
        <ReaderModal
          book={readerBook}
          initialChapterIndex={readerChapterIndex}
          allBooks={books}
          isOpen={readerVisible}
          onClose={handleCloseReader}
          onSaveProgress={handleSaveProgress}
          highlights={highlights}
          notes={notes}
          onAddHighlight={handleAddHighlight}
          onDeleteHighlight={handleDeleteHighlight}
          onAddNote={handleAddNote}
          onDeleteNote={handleDeleteNote}
          onLogReadingMinutes={handleLogReadingMinutes}
          onSelectRelatedBook={(b) => {
            handleCloseReader();
            setSelectedBook(b);
            setShowModal(true);
          }}
          onToggleWantToRead={(id) => toggleWantToRead(id)}
          isDarkMode={isDarkMode}
        />

        {/* Challenges & Daily Goals Modal */}
        <ChallengesModal
          stats={userStats}
          isOpen={challengesVisible}
          onClose={() => setChallengesVisible(false)}
          onUpdateDailyGoal={handleUpdateDailyGoal}
          isDarkMode={isDarkMode}
        />


        {/* Daily Reading Reminder Modal */}
        <DailyReminderModal
          isOpen={showReminderModal}
          onClose={() => setShowReminderModal(false)}
          settings={reminderSettings}
          onUpdateSettings={(newSettings) => {
            setReminderSettings(newSettings);
            Storage.setItem('reading_reminder_settings', JSON.stringify(newSettings));
          }}
          onTestReminder={() => triggerReminder()}
          targetBook={getSuggestedReadingBook()}
          isDarkMode={isDarkMode}
        />

        {/* Floating In-App Reminder Toast */}
        <ReminderToast
          isVisible={reminderToastVisible}
          targetBook={reminderTargetBook || getSuggestedReadingBook()}
          onOpenBook={(book) => {
            setReminderToastVisible(false);
            handleOpenReader(book);
          }}
          onSnooze={handleSnoozeReminder}
          onClose={() => setReminderToastVisible(false)}
          isDarkMode={isDarkMode}
        />
      </div>
    </div>
    </Suspense>
  );
}