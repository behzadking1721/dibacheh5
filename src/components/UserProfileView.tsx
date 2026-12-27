import React, { useMemo, useRef, useState } from 'react';
import type { Book, DailyReminderSettings, Highlight, Note, ReaderTheme, UserProfile, UserStats } from '../types';
import { UserAchievementsSection } from './UserAchievementsSection';
import { filterLibraryBooks, libraryBooks, readingStats, type LibrarySort, type LibraryTab } from '../utils/libraryLogic';
import { normalizeFa } from '../utils/bookLogic';
import {
  Bell, Bookmark, BookOpen, CheckCircle2, ChevronLeft, Clock, Download, Edit2, FileText,
  Flame, HardDriveDownload, Heart, Highlighter, Library, Moon, RotateCcw, Save, Search,
  Shield, Sun, Target, Trash2, Upload, Zap, Info, Lightbulb, MessageCircle,
} from 'lucide-react';
import { BookCover } from './BookCover';
import { AccountSyncPanel } from './AccountSyncPanel';
import type { AccountSync } from '../auth/useAccountSync';

interface Props {
  stats: UserStats;
  books: Book[];
  notes: Note[];
  highlights: Highlight[];
  onOpenBook: (book: Book) => void;
  onOpenReader: (book: Book) => void;
  onGoHome: () => void;
  onToggleFavorite: (id: number) => void;
  onToggleWantToRead: (id: number) => void;
  onToggleRead: (id: number) => void;
  onToggleDownload: (id: number) => void;
  onDeleteNote: (id: string) => void;
  onDeleteHighlight: (id: string) => void;
  dailyReminderSettings?: DailyReminderSettings;
  onOpenDailyReminder?: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateDailyGoal: (minutes: number) => void;
  onExportBackup: () => void;
  onImportBackup: (text: string) => boolean;
  onResetData: () => void;
  onOpenInfo: (section: 'about' | 'contact' | 'suggest') => void;
  accountSync: AccountSync;
  mode: 'profile' | 'library';
  initialLibraryTab?: LibraryTab;
  onOpenLibrary: (tab: LibraryTab) => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

const AVATARS = ['📚', '🦉', '🌿', '☕', '🚀', '🎧', '✨', '🐱'];
const TABS: Array<{ id: LibraryTab; label: string; empty: string }> = [
  { id: 'continue', label: 'ادامه مطالعه', empty: 'کتاب نیمه‌خوانده‌ای نداری؛ یک خلاصه را شروع کن تا اینجا بیاید.' },
  { id: 'favorites', label: 'علاقه‌مندی‌ها', empty: 'هنوز کتابی را نشان نکرده‌ای؛ روی قلب هر کتاب بزن.' },
  { id: 'want', label: 'باید بخوانم', empty: 'نوبت مطالعه‌ات خالی است؛ با نشانک کتاب بعدی را انتخاب کن.' },
  { id: 'read', label: 'خوانده‌شده‌ها', empty: 'هنوز کتابی را تمام نکرده‌ای؛ اولین خلاصه منتظر توست.' },
  { id: 'offline', label: 'آفلاین', empty: 'کتابی برای آفلاین ذخیره نکرده‌ای؛ روی آیکون دانلود هر کتاب بزن.' },
  { id: 'notes', label: 'یادداشت‌ها', empty: 'هنوز یادداشتی نداری؛ هنگام مطالعه در ریدر یادداشت بنویس.' },
  { id: 'highlights', label: 'هایلایت‌ها', empty: 'هنوز جمله‌ای را هایلایت نکرده‌ای؛ در ریدر متن را انتخاب کن.' },
];

const defaultProfile = (): UserProfile => ({
  name: 'کتاب‌خوان دیباچه', email: '', avatar: '📚',
  joinedDate: new Date().toLocaleDateString('fa-IR'), membershipType: 'free',
  notificationsEnabled: false, offlineSyncEnabled: false,
});

export const UserProfileView: React.FC<Props> = (props) => {
  const { stats, books, notes, highlights, isDarkMode } = props;
  const [profile, setProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('user_profile');
      if (saved) return { ...defaultProfile(), ...JSON.parse(saved) };
    } catch { /* corrupt local profile falls back */ }
    return defaultProfile();
  });
  const [editing, setEditing] = useState(false);
  const [editedName, setEditedName] = useState(profile.name);
  const [editedAvatar, setEditedAvatar] = useState(AVATARS.includes(profile.avatar) ? profile.avatar : '📚');
  const [tab, setTab] = useState<LibraryTab>(props.initialLibraryTab || 'continue');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LibrarySort>('progress');
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(() => {
    try { return (localStorage.getItem('reader_theme') as ReaderTheme) || 'light'; } catch { return 'light'; }
  });
  const [readerFont, setReaderFont] = useState<'sm' | 'base' | 'lg'>(() => {
    try { return (localStorage.getItem('reader_font_size') as 'sm' | 'base' | 'lg') || 'base'; } catch { return 'base'; }
  });
  const [message, setMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmCloudDelete, setConfirmCloudDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => readingStats(books, notes, highlights), [books, notes, highlights]);
  const counts: Record<LibraryTab, number> = {
    continue: summary.inProgress, favorites: summary.favorites, want: summary.want,
    read: summary.read, offline: summary.offline, notes: summary.notes, highlights: summary.highlights,
  };
  const visibleBooks = useMemo(() => filterLibraryBooks(libraryBooks(books, tab), query, sort), [books, tab, query, sort]);
  const q = normalizeFa(query);
  const visibleNotes = notes.filter((n) => !q || normalizeFa(`${n.text} ${n.bookTitle} ${n.chapterTitle || ''}`).includes(q));
  const visibleHighlights = highlights.filter((h) => !q || normalizeFa(`${h.text} ${h.bookTitle} ${h.chapterTitle || ''}`).includes(q));
  const goalPercent = Math.min(100, Math.round((stats.todayMinutesRead / Math.max(1, stats.dailyGoalMinutes)) * 100));
  const continueBook = libraryBooks(books, 'continue')[0];
  const isNewUser = stats.todayMinutesRead === 0 && stats.streakDays === 0 && stats.xpPoints === 0 && summary.read === 0;
  const card = isDarkMode ? 'bg-neutral-850/90 border-neutral-700/80 text-white' : 'bg-white border-neutral-200/80 text-neutral-900';
  const muted = 'text-neutral-500 dark:text-neutral-400';

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = { ...profile, name: editedName.trim() || profile.name, avatar: editedAvatar, email: '' };
    setProfile(updated);
    try { localStorage.setItem('user_profile', JSON.stringify(updated)); } catch { /* storage unavailable */ }
    setEditing(false);
    setMessage('پروفایلت در همین مرورگر ذخیره شد.');
  };

  const setReaderSetting = (theme: ReaderTheme, font: 'sm' | 'base' | 'lg') => {
    setReaderTheme(theme); setReaderFont(font);
    try {
      localStorage.setItem('reader_theme', theme);
      localStorage.setItem('reader_font_size', font);
    } catch { /* ignore */ }
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    if (!window.confirm('پشتیبان انتخاب‌شده جای اطلاعات فعلی این مرورگر را بگیرد؟')) return;
    const ok = props.onImportBackup(await file.text());
    setMessage(ok ? 'پشتیبان بازیابی شد؛ اطلاعاتت برگشت.' : 'این فایل پشتیبان دیباچه نیست یا خراب است؛ چیزی تغییر نکرد.');
  };

  const removeFromTab = (book: Book) => {
    if (tab === 'favorites') props.onToggleFavorite(book.id);
    else if (tab === 'want') props.onToggleWantToRead(book.id);
    else if (tab === 'read') props.onToggleRead(book.id);
    else if (tab === 'offline') props.onToggleDownload(book.id);
  };

  const librarySection = (
      <section className={`p-4 rounded-3xl border shadow-xs space-y-4 ${card}`} aria-labelledby="my-library-title">
        <div className="flex items-center justify-between gap-3">
          <div><h3 id="my-library-title" className="font-black flex items-center gap-2"><Library className="w-5 h-5 text-blue-500" /> کتابخانه من</h3>
          <p className={`text-[11px] mt-0.5 ${muted}`}>همه کتاب‌ها، یادداشت‌ها و هایلایت‌هایت یکجا</p></div>
          <span className="text-xs font-bold rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2.5 py-1">{counts[tab]} مورد</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="بخش‌های کتابخانه">
          {TABS.map((item) => (
            <button key={item.id} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold border transition ${tab === item.id ? 'bg-blue-600 border-blue-600 text-white' : 'border-neutral-200 dark:border-neutral-700 hover:border-blue-400'}`}>
              {item.label} <span className="opacity-75">({counts[item.id]})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <label className="flex-1 flex items-center gap-2 rounded-2xl border border-neutral-200 dark:border-neutral-700 px-3 py-2.5">
            <Search className="w-4 h-4 text-neutral-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="در کتابخانه‌ات دنبال چی می‌گردی؟" className="w-full bg-transparent outline-none text-sm" />
            {query && <button onClick={() => setQuery('')} className="text-xs text-blue-600 font-bold">پاک کن</button>}
          </label>
          {tab !== 'notes' && tab !== 'highlights' && (
            <select value={sort} onChange={(e) => setSort(e.target.value as LibrarySort)} aria-label="مرتب‌سازی کتابخانه"
              className="rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-3 py-2.5 text-xs font-bold">
              <option value="progress">بیشترین پیشرفت</option><option value="title">نام کتاب</option>
              <option value="author">نام نویسنده</option><option value="shortest">کوتاه‌ترین خواندن</option>
            </select>
          )}
        </div>

        {tab === 'notes' || tab === 'highlights' ? (
          <div className="space-y-2.5">
            {(tab === 'notes' ? visibleNotes : visibleHighlights).map((item) => (
              <article key={item.id} className="rounded-2xl border border-neutral-200 dark:border-neutral-700 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <button onClick={() => { const book = books.find((b) => b.id === item.bookId); if (book) props.onOpenBook(book); }} className="text-right min-w-0">
                    <span className="text-xs font-black text-blue-600 dark:text-blue-400 flex items-center gap-1">{tab === 'notes' ? <FileText className="w-3.5 h-3.5" /> : <Highlighter className="w-3.5 h-3.5" />}{item.bookTitle}</span>
                    {item.chapterTitle && <span className={`block text-[11px] mt-0.5 ${muted}`}>{item.chapterTitle}</span>}
                  </button>
                  <button onClick={() => tab === 'notes' ? props.onDeleteNote(item.id) : props.onDeleteHighlight(item.id)} className="p-1.5 text-neutral-400 hover:text-red-500" title="حذف"><Trash2 className="w-4 h-4" /></button>
                </div>
                <p className="text-sm leading-7 mt-2 whitespace-pre-wrap">{tab === 'highlights' ? `«${item.text}»` : item.text}</p>
                <p className="text-[10px] text-neutral-400 mt-2">{new Date(item.createdAt).toLocaleDateString('fa-IR')}</p>
              </article>
            ))}
            {(tab === 'notes' ? visibleNotes : visibleHighlights).length === 0 && <Empty text={query ? 'با این جست‌وجو چیزی پیدا نشد.' : TABS.find((t) => t.id === tab)!.empty} onGoHome={props.onGoHome} />}
          </div>
        ) : visibleBooks.length ? (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {visibleBooks.map((book) => (
              <div key={book.id} className="py-3 flex items-center gap-3">
                <button onClick={() => props.onOpenBook(book)} className="flex items-center gap-3 flex-1 min-w-0 text-right">
                  <BookCover book={book} className="w-11 h-16 rounded-xl  shadow shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-black truncate">{book.title}</span>
                    <span className={`block text-[11px] truncate ${muted}`}>{book.author} • {book.category} • {book.readTime}</span>
                    {book.progress > 0 && <span className="mt-2 flex items-center gap-2"><span className="h-1.5 flex-1 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden"><span className="block h-full bg-blue-600" style={{ width: `${Math.round(book.progress * 100)}%` }} /></span><span className="text-[10px] font-bold">{Math.round(book.progress * 100)}٪</span></span>}
                    <span className="mt-1 flex gap-2 text-[10px] text-neutral-400">
                      {book.isFavorite && <span className="flex items-center gap-0.5"><Heart className="w-3 h-3 fill-red-500 text-red-500" /> علاقه‌مندی</span>}
                      {book.isWantToRead && <span className="flex items-center gap-0.5"><Bookmark className="w-3 h-3" /> باید بخوانم</span>}
                      {book.isDownloaded && <span className="flex items-center gap-0.5"><HardDriveDownload className="w-3 h-3" /> آفلاین</span>}
                      {book.isRead && <span className="flex items-center gap-0.5"><CheckCircle2 className="w-3 h-3 text-emerald-500" /> تمام‌شده</span>}
                    </span>
                  </span>
                </button>
                <button onClick={() => props.onOpenReader(book)} className="shrink-0 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1">
                  {book.progress > 0 && !book.isRead ? 'ادامه بده' : 'بخوان'}<ChevronLeft className="w-3.5 h-3.5" />
                </button>
                {tab !== 'continue' && <button onClick={() => removeFromTab(book)} className="shrink-0 p-2 text-neutral-400 hover:text-red-500" title="برداشتن از این بخش"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
        ) : <Empty text={query ? 'با این جست‌وجو در این بخش چیزی پیدا نشد.' : TABS.find((t) => t.id === tab)!.empty} onGoHome={props.onGoHome} />}
      </section>
  );

  if (props.mode === 'library') {
    return <div className="px-4 sm:px-6 py-4 pb-24 sm:pb-10">{librarySection}</div>;
  }

  const shortcuts: Array<{ id: LibraryTab; label: string; icon: React.ReactNode }> = [
    { id: 'favorites', label: 'علاقه‌مندی‌ها', icon: <Heart className="w-4 h-4" /> },
    { id: 'want', label: 'باید بخوانم', icon: <Bookmark className="w-4 h-4" /> },
    { id: 'read', label: 'خوانده‌شده‌ها', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'offline', label: 'آفلاین', icon: <HardDriveDownload className="w-4 h-4" /> },
    { id: 'notes', label: 'یادداشت‌ها', icon: <FileText className="w-4 h-4" /> },
    { id: 'highlights', label: 'هایلایت‌ها', icon: <Highlighter className="w-4 h-4" /> },
  ];

  return (
    <div className="px-4 sm:px-6 py-4 pb-24 sm:pb-10">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
        <div className="space-y-5 min-w-0">
          <section className={`p-4 rounded-[20px] border shadow-xs ${card}`}>
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 shrink-0 rounded-full bg-blue-50 dark:bg-blue-950 border-2 border-blue-500 flex items-center justify-center text-2xl overflow-hidden">
                {AVATARS.includes(profile.avatar) ? profile.avatar : <img src={profile.avatar} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black truncate">{profile.name}</h2>
                  <span className="shrink-0 rounded-full bg-blue-50 dark:bg-blue-950 px-2 py-0.5 text-[11px] font-black text-blue-700 dark:text-blue-300">سطح {stats.level}</span>
                </div>
                <p className={`text-xs mt-1 truncate ${muted}`} dir={props.accountSync.session?.user.email ? 'ltr' : undefined}>
                  {props.accountSync.session?.user.email || 'مهمان · بدون حساب'}
                </p>
              </div>
              <button onClick={() => { setEditedName(profile.name); setEditedAvatar(AVATARS.includes(profile.avatar) ? profile.avatar : '📚'); setEditing(!editing); }} className="shrink-0 min-h-11 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold flex items-center gap-1.5"><Edit2 className="w-3.5 h-3.5" /> ویرایش</button>
            </div>
            {editing && (
              <form onSubmit={saveProfile} className="mt-4 space-y-3 border-t border-neutral-100 dark:border-neutral-800 pt-4">
                <label className="block text-xs font-bold">اسمی که دوست داری صدایت کنیم
                  <input value={editedName} onChange={(e) => setEditedName(e.target.value)} maxLength={40} className="mt-1 w-full text-sm font-bold p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800" />
                </label>
                <div className="flex flex-wrap gap-1.5" aria-label="انتخاب آواتار">
                  {AVATARS.map((avatar) => (
                    <button key={avatar} type="button" onClick={() => setEditedAvatar(avatar)} className={`w-10 h-10 rounded-full text-xl border ${editedAvatar === avatar ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-neutral-200 dark:border-neutral-700'}`}>{avatar}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button className="min-h-11 px-3 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1"><Save className="w-3.5 h-3.5" /> ذخیره</button>
                  <button type="button" onClick={() => setEditing(false)} className="min-h-11 px-3 rounded-xl bg-neutral-200 dark:bg-neutral-700 text-xs font-semibold">انصراف</button>
                </div>
              </form>
            )}
            {props.isAdmin && (
              <button onClick={props.onOpenAdmin} className="mt-4 w-full min-h-11 rounded-2xl bg-blue-600 px-3 text-sm font-black text-white flex items-center justify-between">
                <span className="flex items-center gap-2"><Library className="w-4 h-4" /> مدیریت کتاب‌ها</span>
                <span className="text-xs font-bold">{books.length} کتاب منتشرشده</span>
              </button>
            )}
            {message && <p role="status" className="mt-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold p-3">{message}</p>}
          </section>

          <section className={`p-4 rounded-[20px] border shadow-xs ${card}`} aria-labelledby="today-progress-title">
            <div className="flex items-center justify-between gap-3">
              <h3 id="today-progress-title" className="font-black flex items-center gap-2"><Target className="w-4 h-4 text-blue-500" /> امروز و پیشرفت</h3>
              <label className="text-[11px] font-bold text-neutral-500">تغییر هدف
                <select value={stats.dailyGoalMinutes} onChange={(e) => props.onUpdateDailyGoal(Number(e.target.value))} className="mr-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-transparent px-1.5 py-1 text-[11px] font-bold" aria-label="تغییر هدف روزانه">
                  {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} دقیقه</option>)}
                </select>
              </label>
            </div>
            {isNewUser ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-neutral-500 dark:text-neutral-400">اولین خلاصه را شروع کن؛ پیشرفتت اینجا دیده می‌شود.</p>
                <button onClick={props.onGoHome} className="min-h-11 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold">دیدن کتاب‌ها</button>
              </div>
            ) : (
              <>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <p className="text-sm"><b className="text-xl font-black">{stats.todayMinutesRead}</b> از {stats.dailyGoalMinutes} دقیقه امروز</p>
                  <span className="text-xs font-black text-blue-600 dark:text-blue-400">{goalPercent}٪</span>
                </div>
                <div className="h-2.5 rounded-full bg-neutral-200 dark:bg-neutral-800 mt-2 overflow-hidden"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${goalPercent}%` }} /></div>
                <div className="mt-4 grid grid-cols-3 divide-x divide-x-reverse divide-neutral-100 dark:divide-neutral-800 text-center">
                  <div className="px-2"><p className="font-black flex items-center justify-center gap-1"><Flame className="w-4 h-4 text-orange-500" />{stats.streakDays} روز</p><p className={`text-[11px] mt-0.5 ${muted}`}>زنجیره مطالعه</p></div>
                  <div className="px-2"><p className="font-black">{summary.read} کتاب</p><p className={`text-[11px] mt-0.5 ${muted}`}>تمام‌شده · {summary.chaptersRead} بخش</p></div>
                  <div className="px-2"><p className="font-black flex items-center justify-center gap-1"><Zap className="w-4 h-4 text-amber-500" />{stats.xpPoints} XP</p><p className={`text-[11px] mt-0.5 ${muted}`}>سطح {stats.level}</p></div>
                </div>
              </>
            )}
          </section>

          <section className={`p-4 rounded-[20px] border shadow-xs ${card}`} aria-labelledby="library-shortcuts-title">
            <div className="flex items-center justify-between gap-3">
              <h3 id="library-shortcuts-title" className="font-black flex items-center gap-2"><Library className="w-4 h-4 text-blue-500" /> کتابخانه من</h3>
              <button onClick={() => props.onOpenLibrary('continue')} className="text-xs font-black text-blue-600 dark:text-blue-400">باز کردن کتابخانه</button>
            </div>
            {continueBook && (
              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 p-3">
                <BookCover book={continueBook} className="w-11 h-16 rounded-xl shadow shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400">ادامه مطالعه</p>
                  <p className="text-sm font-black truncate mt-0.5">{continueBook.title}</p>
                  <div className="mt-2 flex items-center gap-2"><span className="h-1.5 flex-1 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden"><span className="block h-full bg-blue-600" style={{ width: `${Math.round(continueBook.progress * 100)}%` }} /></span><span className="text-[11px] font-bold">{Math.round(continueBook.progress * 100)}٪</span></div>
                </div>
                <button onClick={() => props.onOpenReader(continueBook)} className="shrink-0 min-h-11 px-3 rounded-xl bg-blue-600 text-white text-xs font-bold">ادامه بده</button>
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {shortcuts.map((item) => (
                <button key={item.id} onClick={() => props.onOpenLibrary(item.id)} className="min-h-11 rounded-2xl border border-neutral-200 dark:border-neutral-700 px-3 py-2.5 text-right hover:border-blue-400 transition">
                  <span className="flex items-center justify-between gap-2 text-xs font-black"><span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">{item.icon}{item.label}</span><span>{counts[item.id]}</span></span>
                </button>
              ))}
            </div>
          </section>

          <UserAchievementsSection stats={stats} books={books} notesCount={notes.length} highlightsCount={highlights.length} isDarkMode={isDarkMode} />
        </div>

        <div className="space-y-5 min-w-0">
          <AccountSyncPanel account={props.accountSync} card={card} />
      <section className={`p-4 rounded-3xl border shadow-xs space-y-4 ${card}`}>
        <h3 className="font-black">تنظیمات مطالعه</h3>
        <SettingRow icon={isDarkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />} title="تم برنامه" sub={isDarkMode ? 'حالت تیره فعال است' : 'حالت روشن فعال است'}
          action={<button onClick={props.onToggleDarkMode} className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold">{isDarkMode ? 'روشن کن' : 'تیره کن'}</button>} />
        <SettingRow icon={<BookOpen className="w-4 h-4" />} title="تم و فونت ریدر" sub="دفعه بعد که کتابی باز کنی با همین تنظیم می‌آید"
          action={<div className="flex gap-1.5">
            <select value={readerTheme} onChange={(e) => setReaderSetting(e.target.value as ReaderTheme, readerFont)} className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-2 text-xs font-bold" aria-label="تم ریدر">
              <option value="light">روشن</option><option value="yellow">زرد</option><option value="sepia">سپیا</option><option value="dark">تیره</option><option value="amoled">AMOLED</option>
            </select>
            <select value={readerFont} onChange={(e) => setReaderSetting(readerTheme, e.target.value as 'sm' | 'base' | 'lg')} className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-2 text-xs font-bold" aria-label="اندازه فونت ریدر">
              <option value="sm">فونت کوچک</option><option value="base">فونت عادی</option><option value="lg">فونت بزرگ</option>
            </select></div>} />
        <SettingRow icon={<Target className="w-4 h-4" />} title="هدف مطالعه روزانه" sub="هر روز چقدر می‌خوای بخونی؟"
          action={<select value={stats.dailyGoalMinutes} onChange={(e) => props.onUpdateDailyGoal(Number(e.target.value))} className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent px-2 py-2 text-xs font-bold" aria-label="هدف روزانه">
            {[5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} دقیقه</option>)}
          </select>} />
        <SettingRow icon={<Bell className="w-4 h-4" />} title="یادآور مطالعه" sub={props.dailyReminderSettings?.enabled ? `فعال، ساعت ${props.dailyReminderSettings.time}` : 'خاموش است؛ فقط با انتخاب خودت فعال می‌شود'}
          action={<button onClick={props.onOpenDailyReminder} className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold">تنظیم یادآور</button>} />
      </section>

      <section className={`p-4 rounded-3xl border shadow-xs space-y-3 ${card}`}>
        <h3 className="font-black flex items-center gap-2"><Shield className="w-4 h-4 text-emerald-500" /> حریم خصوصی و پشتیبان</h3>
        <p className={`text-xs leading-6 ${muted}`}>{props.accountSync.session ? 'همگام‌سازی دستی است؛ فقط وقتی دکمه‌اش را بزنی اطلاعات به حسابت منتقل می‌شود و فقط خودت به آن دسترسی داری.' : 'تا وقتی حساب نساخته‌ای، اطلاعاتت فقط در همین مرورگر است. برای انتقال، حساب بساز یا فایل پشتیبان بگیر.'}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={props.onExportBackup} className="px-3 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"><Download className="w-4 h-4" /> گرفتن پشتیبان</button>
          <button onClick={() => fileRef.current?.click()} className="px-3 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold flex items-center gap-1.5"><Upload className="w-4 h-4" /> بازیابی پشتیبان</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <details className="rounded-2xl border border-red-200 dark:border-red-900/70 p-3">
          <summary className="cursor-pointer text-xs font-black text-red-600">کارهای حساس</summary>
          <div className="mt-3 space-y-3">
        {props.accountSync.session && (!confirmCloudDelete ? (
          <button onClick={() => setConfirmCloudDelete(true)} className="text-xs font-bold text-red-600 flex items-center gap-1.5"><Trash2 className="w-3.5 h-3.5" /> پاک‌کردن داده ابری من</button>
        ) : (
          <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 space-y-2">
            <p className="text-xs font-bold text-red-700 dark:text-red-300">داده همگام‌شده از ابر پاک شود؟ نسخه این مرورگر می‌ماند.</p>
            <div className="flex gap-2">
              <button onClick={() => { void props.accountSync.deleteCloudData().catch(() => setMessage('پاک‌کردن داده ابری انجام نشد؛ دوباره تلاش کن.')); setConfirmCloudDelete(false); }} className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">آره، از ابر پاک کن</button>
              <button onClick={() => setConfirmCloudDelete(false)} className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 text-xs font-bold">انصراف</button>
            </div>
          </div>
        ))}
        {!confirmReset ? (
          <button onClick={() => setConfirmReset(true)} className="text-xs font-bold text-red-600 flex items-center gap-1.5 pt-1"><RotateCcw className="w-3.5 h-3.5" /> بازنشانی همه اطلاعات من</button>
        ) : (
          <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 space-y-2">
            <p className="text-xs font-bold text-red-700 dark:text-red-300">پروفایل، پیشرفت، علاقه‌مندی‌ها، یادداشت‌ها و تنظیمات این مرورگر پاک شود؟ این کار برگشت ندارد؛ اول پشتیبان بگیر.</p>
            <div className="flex gap-2">
              <button onClick={() => { props.onResetData(); setConfirmReset(false); setMessage('همه اطلاعات محلی پاک شد و از صفر شروع می‌کنی.'); }} className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold">آره، همه را پاک کن</button>
              <button onClick={() => setConfirmReset(false)} className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 text-xs font-bold">انصراف</button>
            </div>
          </div>
        )}
          </div>
        </details>
      </section>

      <section className={`p-4 rounded-3xl border shadow-xs ${card}`}>
        <h3 className="font-black">دیباچه و تو</h3>
        <p className={`text-xs leading-6 mt-1 ${muted}`}>درباره دیباچه بخوان، کتاب پیشنهاد بده یا نظرت را برای بهترشدن برنامه آماده کن.</p>
        <div className="grid sm:grid-cols-3 gap-2 mt-3">
          <button onClick={() => props.onOpenInfo('about')} className="px-3 py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold flex items-center justify-center gap-2"><Info className="w-4 h-4 text-blue-500" /> درباره دیباچه</button>
          <button onClick={() => props.onOpenInfo('suggest')} className="px-3 py-3 rounded-2xl bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2"><Lightbulb className="w-4 h-4" /> پیشنهاد کتاب</button>
          <button onClick={() => props.onOpenInfo('contact')} className="px-3 py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold flex items-center justify-center gap-2"><MessageCircle className="w-4 h-4 text-emerald-500" /> تماس و نظر</button>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
};

const Empty: React.FC<{ text: string; onGoHome: () => void }> = ({ text, onGoHome }) => (
  <div className="text-center py-10 border border-dashed border-neutral-200 dark:border-neutral-700 rounded-3xl space-y-3">
    <Library className="w-9 h-9 mx-auto text-neutral-300 dark:text-neutral-600" />
    <p className="text-sm text-neutral-500 dark:text-neutral-400 px-4">{text}</p>
    <button onClick={onGoHome} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">دیدن کتاب‌ها</button>
  </div>
);

const SettingRow: React.FC<{ icon: React.ReactNode; title: string; sub: string; action: React.ReactNode }> = ({ icon, title, sub, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-neutral-100 dark:border-neutral-800 pt-3 first:border-0 first:pt-0">
    <div className="flex items-center gap-2.5 min-w-0"><span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">{icon}</span>
      <span><span className="block text-sm font-bold">{title}</span><span className="block text-[11px] text-neutral-500 dark:text-neutral-400">{sub}</span></span></div>
    <div className="shrink-0">{action}</div>
  </div>
);
