import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen, CheckCircle2, Copy, Database, Eye, FilePlus2, ImagePlus, Loader2,
  Pencil, Plus, RefreshCw, Save, Search, Shield, Trash2, UploadCloud, X,
} from 'lucide-react';
import type { AccountSync } from '../auth/useAccountSync';
import type { Book } from '../types';
import {
  adminActivationSql,
  bookToDraft,
  draftToPreviewBook,
  emptyDraft,
  slugify,
  uniqueSlug,
  validateDraft,
  type AdminBook,
  type BookDraft,
  type BookStatus,
} from '../admin/adminLogic';
import {
  catalogConfig,
  checkAdminAccess,
  deleteAdminBook,
  fetchAdminBooks,
  fetchCatalogDiagnostics,
  importFallbackBooks,
  saveAdminBook,
  supabaseProjectRef,
  uploadBookCover,
  type AdminAccess,
  type CatalogDiagnostics,
} from '../admin/catalog';
import { BookCover } from './BookCover';

interface Props {
  account: AccountSync;
  fallbackBooks: Book[];
  isDarkMode: boolean;
  onGoProfile: () => void;
  onGoHome: () => void;
  onCatalogChanged: () => Promise<void>;
}

const inputClass = 'mt-1 w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2.5 text-sm outline-none focus:border-blue-500';
const labelClass = 'block text-xs font-black text-neutral-600 dark:text-neutral-300';
const cardClass = 'rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 shadow-xs';


export const AdminPanel: React.FC<Props> = ({
  account,
  fallbackBooks,
  isDarkMode: _isDarkMode,
  onGoProfile,
  onGoHome,
  onCatalogChanged,
}) => {
  const config = useMemo(() => catalogConfig(), []);
  const [access, setAccess] = useState<AdminAccess>(config ? 'guest' : 'disabled');
  const [accessMessage, setAccessMessage] = useState('');
  const [diagnostics, setDiagnostics] = useState<CatalogDiagnostics | null>(null);
  const [checkedAt, setCheckedAt] = useState('');
  const [checkedEmail, setCheckedEmail] = useState('');
  const [books, setBooks] = useState<AdminBook[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookStatus>('all');
  const [draft, setDraft] = useState<BookDraft | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminBook | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');
  const sessionId = account.session?.user.id || '';
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => () => {
    if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  const loadBooks = useCallback(async () => {
    if (!config || !account.session) return;
    setLoading(true);
    setError('');
    try {
      const session = await account.getFreshSession();
      const rows = await fetchAdminBooks(config, session);
      if (mountedRef.current) setBooks(rows);
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'فهرست کتاب‌ها خوانده نشد.');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [account, config]);

  const refreshAccess = useCallback(async (forceSessionRefresh = false) => {
    if (!config) {
      setAccess('disabled');
      setCheckedAt(new Date().toLocaleTimeString('fa-IR'));
      return;
    }
    if (!account.session) {
      setAccess('guest');
      setBooks([]);
      setCheckedEmail('');
      setCheckedAt(new Date().toLocaleTimeString('fa-IR'));
      try {
        setDiagnostics(await fetchCatalogDiagnostics(config, null));
      } catch {
        setDiagnostics(null);
      }
      return;
    }
    setLoading(true);
    setError('');
    try {
      const session = forceSessionRefresh
        ? await account.refreshAccountSession()
        : await account.getFreshSession();
      setCheckedEmail(session.user.email || '');
      const [result, catalogState] = await Promise.all([
        checkAdminAccess(config, session),
        fetchCatalogDiagnostics(config, session).catch(() => null),
      ]);
      if (!mountedRef.current) return;
      setDiagnostics(catalogState);
      setCheckedAt(new Date().toLocaleTimeString('fa-IR'));
      setAccess(result.access);
      setAccessMessage(result.message || '');
      if (result.access === 'admin') {
        const rows = await fetchAdminBooks(config, session);
        if (mountedRef.current) setBooks(rows);
        if (forceSessionRefresh) setMessage('دسترسی مدیریت تأیید شد؛ حالا دکمه واردات کتاب‌ها را بزن.');
      } else {
        setBooks([]);
        if (forceSessionRefresh && result.access === 'denied') {
          setMessage('دوباره بررسی شد: این حساب هنوز در جدول مدیرها نیست. اگر SQL یک ردیف برگردانده، پروژه Supabase یا ایمیل واردشده با این صفحه یکی نیست.');
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setCheckedAt(new Date().toLocaleTimeString('fa-IR'));
      setAccess('error');
      setAccessMessage(err instanceof Error ? err.message : 'بررسی دسترسی مدیریت انجام نشد.');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
    // sessionId is the stable trigger; account callbacks are recreated by App.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, sessionId]);

  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  const filtered = useMemo(() => {
    const q = query.trim();
    return books.filter((book) => {
      const matchesStatus = statusFilter === 'all' || book.status === statusFilter;
      const matchesQuery = !q || [book.title, book.author, book.category, book.slug, ...(book.tags || [])]
        .some((value) => value.includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [books, query, statusFilter]);

  const missingCount = fallbackBooks.filter((book) => !books.some((row) => row.id === book.id)).length;
  const publishedCount = books.filter((book) => book.status === 'published').length;
  const draftCount = books.length - publishedCount;

  const updateDraft = <K extends keyof BookDraft>(key: K, value: BookDraft[K]) => {
    setDraft((current) => current ? { ...current, [key]: value } : current);
  };

  const startNew = () => {
    const nextSort = books.reduce((max, book) => Math.max(max, book.sortOrder || 0), 0) + 1;
    setDraft(emptyDraft(nextSort));
    setCoverFile(null);
    setCoverPreview('');
    setShowPreview(false);
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startEdit = (book: AdminBook) => {
    setDraft(bookToDraft(book));
    setCoverFile(null);
    setCoverPreview('');
    setShowPreview(false);
    setMessage('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeEditor = () => {
    setDraft(null);
    setCoverFile(null);
    setCoverPreview('');
    setShowPreview(false);
  };

  const handleImport = async () => {
    if (!config || busy) return;
    if (!window.confirm(
      missingCount
        ? `${missingCount} کتاب فعلی که هنوز در دیتابیس نیست وارد شود؟ کتاب‌های موجود بازنویسی نمی‌شوند.`
        : 'هر ۲۰ کتاب فعلی در دیتابیس هست. کاتالوگ دیتابیس به‌عنوان منبع اصلی فعال شود؟',
    )) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const session = await account.getFreshSession();
      const result = await importFallbackBooks(config, session, fallbackBooks);
      await loadBooks();
      await onCatalogChanged();
      setMessage(result.imported
        ? `${result.imported} کتاب وارد دیتابیس شد و کاتالوگ دیتابیس فعال شد.`
        : 'کتاب تازه‌ای برای واردات نبود؛ کاتالوگ دیتابیس فعال است.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'واردات کتاب‌ها انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (status: BookStatus) => {
    if (!config || !draft || busy) return;
    const nextDraft: BookDraft = {
      ...draft,
      status,
      slug: uniqueSlug(
        draft.slug || slugify(draft.originalTitle || draft.title, draft.id ? `book-${draft.id}` : 'book'),
        books.map((book) => book.slug),
        books.find((book) => book.id === draft.id)?.slug || '',
      ),
    };
    const errors = validateDraft(nextDraft, status === 'published');
    if (errors.length) {
      setDraft(nextDraft);
      setError(errors.join(' '));
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const session = await account.getFreshSession();
      let toSave = nextDraft;
      if (coverFile) {
        const uploaded = await uploadBookCover(config, session, coverFile, nextDraft);
        toSave = { ...nextDraft, coverUrl: uploaded.url, coverPath: uploaded.path };
      }
      const id = await saveAdminBook(config, session, toSave);
      await loadBooks();
      await onCatalogChanged();
      setDraft({ ...toSave, id });
      setCoverFile(null);
      setCoverPreview('');
      setMessage(status === 'published'
        ? `کتاب «${toSave.title}» منتشر شد و در سایت دیده می‌شود.`
        : `پیش‌نویس «${toSave.title}» ذخیره شد و برای کاربران دیده نمی‌شود.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره کتاب انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!config || !deleteTarget || busy) return;
    setBusy(true);
    setError('');
    try {
      const session = await account.getFreshSession();
      await deleteAdminBook(config, session, deleteTarget.id);
      if (draft?.id === deleteTarget.id) closeEditor();
      setDeleteTarget(null);
      await loadBooks();
      await onCatalogChanged();
      setMessage(`کتاب «${deleteTarget.title}» حذف شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف کتاب انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  const projectRef = supabaseProjectRef(config);
  const currentEmail = checkedEmail || account.session?.user.email || '';
  const seedSql = account.session ? adminActivationSql(account.session.user) : '';

  const copySeed = async () => {
    if (!seedSql) return;
    try {
      await navigator.clipboard.writeText(seedSql);
      setMessage(`دستور آماده برای ${currentEmail || 'حساب فعلی'} کپی شد؛ هیچ ایمیلی را لازم نیست عوض کنی.`);
    } catch {
      setError('کپی خودکار نشد؛ متن دستور را دستی انتخاب و کپی کن.');
    }
  };

  const diagnosticsCard = (
    <div className="mt-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 p-3 text-xs leading-6">
      <p className="font-black">مشخصات همین صفحه</p>
      <dl className="mt-1 space-y-1 text-neutral-600 dark:text-neutral-300">
        <div className="flex flex-wrap gap-x-2"><dt className="font-bold">ایمیل واردشده:</dt><dd dir="ltr" className="font-mono">{currentEmail || 'وارد نشده‌ای'}</dd></div>
        <div className="flex flex-wrap gap-x-2"><dt className="font-bold">پروژه Supabase سایت:</dt><dd dir="ltr" className="font-mono">{projectRef || 'تنظیم نشده'}</dd></div>
        <div className="flex flex-wrap gap-x-2"><dt className="font-bold">وضعیت دیتابیس:</dt><dd>{diagnostics
          ? `${diagnostics.publishedBooks} کتاب منتشرشده، ${diagnostics.chapters} بخش، کاتالوگ ${diagnostics.initialized ? 'فعال' : 'هنوز فعال نشده'}`
          : 'خوانده نشد'}</dd></div>
        {checkedAt && <div className="flex flex-wrap gap-x-2"><dt className="font-bold">آخرین بررسی:</dt><dd>{checkedAt}</dd></div>}
      </dl>
    </div>
  );

  if (access !== 'admin') {
    return (
      <main className="px-3 sm:px-4 py-5 pb-10 space-y-4">
        <section className={cardClass}>
          <h2 className="text-lg font-black flex items-center gap-2"><Shield className="w-5 h-5 text-blue-600" /> پنل مدیریت دیباچه</h2>
          {loading ? (
            <p className="mt-3 text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> در حال بررسی دسترسی…</p>
          ) : access === 'guest' ? (
            <>
              <p className="mt-2 text-sm leading-7 text-neutral-500 dark:text-neutral-400">
                اول با همان ایمیلی که می‌خواهی مدیر شود وارد شو. دستور SQL آماده بعد از ورود، با ایمیل و شناسه همین حساب ساخته می‌شود؛ قبل از ورود چیزی برای اجرا نیست.
              </p>
              {diagnosticsCard}
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={onGoProfile} className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white">رفتن به ورود و پروفایل</button>
                <button onClick={() => void refreshAccess(true)} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-4 py-2.5 text-xs font-bold flex items-center gap-1.5"><RefreshCw className="w-4 h-4" /> بررسی دوباره</button>
              </div>
            </>
          ) : access === 'pending' || access === 'denied' ? (
            <div className="mt-3 space-y-3 text-sm leading-7">
              <p className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-3 text-amber-800 dark:text-amber-200">
                {access === 'pending'
                  ? 'کد پنل آماده و منتشر شده، ولی فعال‌سازی دیتابیس هنوز کامل نیست.'
                  : 'حساب فعلی هنوز مدیر دیباچه نیست.'}
              </p>
              {diagnosticsCard}
              {access === 'pending' ? (
                <ol className="list-decimal pr-5 space-y-1 text-neutral-600 dark:text-neutral-300">
                  <li>در Supabase پروژه‌ای را باز کن که شناسه‌اش دقیقاً <code dir="ltr" className="text-xs font-mono">{projectRef}</code> است.</li>
                  <li>در SQL Editor فایل <code dir="ltr" className="text-xs">supabase/migrations/20261227193800_dibacheh_admin_books.sql</code> را اجرا کن.</li>
                  <li>بعد دستور آماده زیر را اجرا کن؛ ایمیل و شناسه حسابت داخلش هست و چیزی را عوض نکن.</li>
                  <li>نتیجه درست باید <b>۱ ردیف</b> با ایمیل <span dir="ltr" className="font-mono">{currentEmail}</span> برگرداند.</li>
                </ol>
              ) : (
                <ol className="list-decimal pr-5 space-y-1 text-neutral-600 dark:text-neutral-300">
                  <li>جدول‌های مدیریت ساخته شده‌اند؛ فایل migration را دوباره اجرا نکن.</li>
                  <li>در Supabase پروژه‌ای را باز کن که شناسه‌اش دقیقاً <code dir="ltr" className="text-xs font-mono">{projectRef}</code> است.</li>
                  <li>دستور آماده زیر را در SQL Editor اجرا کن؛ ایمیل و شناسه حسابت داخلش هست و چیزی را عوض نکن.</li>
                  <li>نتیجه درست باید <b>۱ ردیف</b> با ایمیل <span dir="ltr" className="font-mono">{currentEmail}</span> برگرداند. اگر <b>۰ ردیف</b> شد، SQL در پروژه اشتباه اجرا شده یا این حساب در آن پروژه وجود ندارد.</li>
                  <li>برگرد و «بررسی دوباره» را بزن؛ نشستت از سرور تازه می‌شود و اگر مدیر شده باشی، دکمه واردات ۲۰ کتاب را می‌بینی.</li>
                </ol>
              )}
              <pre dir="ltr" className="overflow-x-auto rounded-2xl bg-neutral-950 p-3 text-left text-[11px] leading-5 text-neutral-100">{seedSql}</pre>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => void copySeed()} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2.5 text-xs font-bold flex items-center gap-1.5"><Copy className="w-4 h-4" /> کپی دستور آماده</button>
                <button onClick={() => void refreshAccess(true)} disabled={loading} className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> بررسی دوباره</button>
                <button onClick={onGoProfile} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2.5 text-xs font-bold">تغییر حساب</button>
              </div>
              <p className="text-xs text-neutral-400">تا قبل از فعال‌سازی، سایت مثل قبل با ۲۰ کتاب GitHub کار می‌کند و چیزی خراب نمی‌شود.</p>
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm leading-7 text-red-600">{accessMessage || 'پنل مدیریت در دسترس نیست.'}</p>
              {diagnosticsCard}
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => void refreshAccess(true)} className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white">بررسی دوباره</button>
                <button onClick={onGoProfile} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-4 py-2.5 text-xs font-bold">رفتن به پروفایل</button>
              </div>
            </>
          )}
          {message && <p role="status" className="mt-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 p-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">{message}</p>}
          {error && <p role="alert" className="mt-3 text-xs font-bold text-red-600">{error}</p>}
        </section>
      </main>
    );
  }

  const previewBook = draft ? draftToPreviewBook({
    ...draft,
    coverUrl: coverPreview || draft.coverUrl,
  }) : null;

  return (
    <main className="px-3 sm:px-4 py-5 pb-10 space-y-4">
      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2"><Shield className="w-5 h-5 text-blue-600" /> مدیریت کتاب‌ها</h2>
            <p className="mt-1 text-xs leading-6 text-neutral-500 dark:text-neutral-400">
              {books.length} کتاب در دیتابیس؛ {publishedCount} منتشرشده و {draftCount} پیش‌نویس.
              کتاب منتشرشده بلافاصله در سایت دیده می‌شود.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void loadBooks()} disabled={loading || busy} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2.5 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> تازه‌سازی
            </button>
            <button onClick={() => void handleImport()} disabled={busy} className="rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50">
              <Database className="w-4 h-4" /> {missingCount ? `وارد کردن ${missingCount} کتاب فعلی` : 'فعال‌سازی کاتالوگ دیتابیس'}
            </button>
            <button onClick={startNew} className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white flex items-center gap-1.5">
              <FilePlus2 className="w-4 h-4" /> کتاب تازه
            </button>
          </div>
        </div>
        {message && <p role="status" className="mt-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 p-3 text-xs font-bold text-emerald-700 dark:text-emerald-300">{message}</p>}
        {error && <p role="alert" className="mt-3 rounded-2xl bg-red-50 dark:bg-red-950/40 p-3 text-xs font-bold text-red-700 dark:text-red-300">{error}</p>}
      </section>

      {draft && previewBook && (
        <section className={cardClass} aria-labelledby="admin-editor-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="admin-editor-title" className="font-black flex items-center gap-2">
              <Pencil className="w-4 h-4 text-blue-600" /> {draft.id ? `ویرایش «${draft.title || 'کتاب'}»` : 'افزودن کتاب تازه'}
            </h3>
            <div className="flex gap-2">
              <button onClick={() => setShowPreview((value) => !value)} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2 text-xs font-bold flex items-center gap-1.5">
                <Eye className="w-4 h-4" /> {showPreview ? 'بستن پیش‌نمایش' : 'پیش‌نمایش'}
              </button>
              <button onClick={closeEditor} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2 text-xs font-bold flex items-center gap-1"><X className="w-4 h-4" /> بستن</button>
            </div>
          </div>

          {showPreview && (
            <div className="mt-4 grid gap-4 rounded-3xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 p-4 sm:grid-cols-[150px_1fr]">
              <BookCover book={previewBook} className="aspect-[3/4] w-36 rounded-2xl shadow-md" />
              <div className="space-y-2 text-sm leading-7">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-lg font-black">{previewBook.title}</h4>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${draft.status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {draft.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                  </span>
                </div>
                <p className="text-xs text-neutral-500">{previewBook.author} · {previewBook.category} · {previewBook.readTime} · {previewBook.chapters?.length || 0} بخش</p>
                <p>{previewBook.summary || 'خلاصه کوتاه هنوز نوشته نشده است.'}</p>
                {previewBook.mainIdea && <p><b>ایده اصلی:</b> {previewBook.mainIdea}</p>}
                {previewBook.suitableFor && <p><b>برای چه کسی؟</b> {previewBook.suitableFor}</p>}
                {!!previewBook.keyPoints.length && (
                  <ul className="list-disc pr-5">{previewBook.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
                )}
              </div>
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>نام کتاب *
              <input className={inputClass} value={draft.title} onChange={(e) => updateDraft('title', e.target.value)} />
            </label>
            <label className={labelClass}>نویسنده *
              <input className={inputClass} value={draft.author} onChange={(e) => updateDraft('author', e.target.value)} />
            </label>
            <label className={labelClass}>نام اصلی انگلیسی
              <input dir="ltr" className={`${inputClass} text-left`} value={draft.originalTitle}
                onChange={(e) => {
                  const value = e.target.value;
                  setDraft((current) => current ? {
                    ...current,
                    originalTitle: value,
                    slug: current.id ? current.slug : slugify(value || current.title, 'book'),
                  } : current);
                }} />
            </label>
            <label className={labelClass}>نشانی انگلیسی *
              <input dir="ltr" className={`${inputClass} text-left`} value={draft.slug} onChange={(e) => updateDraft('slug', slugify(e.target.value, ''))} />
            </label>
            <label className={labelClass}>دسته *
              <input className={inputClass} list="dibacheh-admin-categories" value={draft.category} onChange={(e) => updateDraft('category', e.target.value)} />
              <datalist id="dibacheh-admin-categories">
                {[...new Set([...fallbackBooks.map((book) => book.category), ...books.map((book) => book.category)])].map((category) => <option key={category} value={category} />)}
              </datalist>
            </label>
            <label className={labelClass}>برچسب‌ها با ویرگول
              <input className={inputClass} value={draft.tagsText} onChange={(e) => updateDraft('tagsText', e.target.value)} placeholder="تمرکز، عادت، رشد" />
            </label>
            <label className={labelClass}>سال انتشار اصلی
              <input type="number" className={inputClass} value={draft.publishYear} onChange={(e) => updateDraft('publishYear', Number(e.target.value))} />
            </label>
            <label className={labelClass}>ترتیب نمایش
              <input type="number" className={inputClass} value={draft.sortOrder} onChange={(e) => updateDraft('sortOrder', Number(e.target.value))} />
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-[150px_1fr]">
            <BookCover book={previewBook} className="aspect-[3/4] w-36 rounded-2xl shadow-md" />
            <div className="space-y-3">
              <label className={labelClass}>رنگ جلد ساخته‌شده
                <span className="mt-1 flex items-center gap-2">
                  <input type="color" value={draft.accentColor} onChange={(e) => updateDraft('accentColor', e.target.value)} className="h-10 w-14 cursor-pointer rounded-xl border border-neutral-300 bg-white p-1" />
                  <input dir="ltr" className={`${inputClass} mt-0 text-left`} value={draft.accentColor} onChange={(e) => updateDraft('accentColor', e.target.value)} />
                </span>
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-3 text-xs font-black text-blue-700 dark:text-blue-300">
                <ImagePlus className="w-4 h-4" /> {coverFile ? coverFile.name : 'آپلود جلد JPG / PNG / WebP'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setCoverFile(file);
                    setCoverPreview(file ? URL.createObjectURL(file) : '');
                  }} />
              </label>
              {(draft.coverUrl || coverFile) && (
                <button type="button" onClick={() => {
                  setCoverFile(null);
                  setCoverPreview('');
                  setDraft((current) => current ? { ...current, coverUrl: '', coverPath: '' } : current);
                }} className="text-xs font-bold text-red-600">حذف جلد آپلودشده و استفاده از جلد ساخته‌شده</button>
              )}
              <p className="text-[11px] leading-5 text-neutral-400">اگر جلد آپلود نکنی، دیباچه با رنگ انتخابی یک جلد هماهنگ می‌سازد.</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3">
            <label className={labelClass}>خلاصه کوتاه
              <textarea rows={3} className={inputClass} value={draft.summary} onChange={(e) => updateDraft('summary', e.target.value)} />
            </label>
            <label className={labelClass}>ایده اصلی
              <textarea rows={3} className={inputClass} value={draft.mainIdea} onChange={(e) => updateDraft('mainIdea', e.target.value)} />
            </label>
            <label className={labelClass}>برای چه کسی مناسب است؟
              <textarea rows={2} className={inputClass} value={draft.suitableFor} onChange={(e) => updateDraft('suitableFor', e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>نکته‌های کلیدی؛ هر نکته در یک خط
                <textarea rows={7} className={inputClass} value={draft.keyPointsText} onChange={(e) => updateDraft('keyPointsText', e.target.value)} />
              </label>
              <label className={labelClass}>اقدام‌های عملی؛ هر اقدام در یک خط
                <textarea rows={7} className={inputClass} value={draft.practicalActionsText} onChange={(e) => updateDraft('practicalActionsText', e.target.value)} />
              </label>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {([
              ['isEditorChoice', 'پیشنهاد دیباچه'],
              ['isClassic', 'کلاسیک ماندگار'],
              ['isNew', 'تازه'],
              ['isBookOfDay', 'کتاب روز'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 rounded-full border border-neutral-200 dark:border-neutral-700 px-3 py-2 text-xs font-bold">
                <input type="checkbox" checked={draft[key]} onChange={(e) => updateDraft(key, e.target.checked)} />
                {label}
              </label>
            ))}
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-black flex items-center gap-2"><BookOpen className="w-4 h-4 text-blue-600" /> بخش‌های خلاصه</h4>
              <button type="button" onClick={() => updateDraft('chapters', [
                ...draft.chapters,
                { id: draft.chapters.length + 1, title: `بخش ${draft.chapters.length + 1}`, content: '' },
              ])} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-2 text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> بخش تازه</button>
            </div>
            {draft.chapters.map((chapter, index) => (
              <div key={`${index}-${chapter.id}`} className="rounded-3xl border border-neutral-200 dark:border-neutral-800 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-50 dark:bg-blue-950 px-2 py-1 text-[10px] font-black text-blue-700 dark:text-blue-300">بخش {index + 1}</span>
                  <input aria-label={`عنوان بخش ${index + 1}`} className={`${inputClass} mt-0 flex-1 min-w-52`} value={chapter.title}
                    onChange={(e) => updateDraft('chapters', draft.chapters.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} />
                  <button type="button" disabled={index === 0} onClick={() => {
                    const chapters = [...draft.chapters];
                    [chapters[index - 1], chapters[index]] = [chapters[index], chapters[index - 1]];
                    updateDraft('chapters', chapters.map((item, i) => ({ ...item, id: i + 1 })));
                  }} className="rounded-lg bg-neutral-100 dark:bg-neutral-800 px-2 py-2 text-xs font-bold disabled:opacity-40">بالا</button>
                  <button type="button" disabled={index === draft.chapters.length - 1} onClick={() => {
                    const chapters = [...draft.chapters];
                    [chapters[index + 1], chapters[index]] = [chapters[index], chapters[index + 1]];
                    updateDraft('chapters', chapters.map((item, i) => ({ ...item, id: i + 1 })));
                  }} className="rounded-lg bg-neutral-100 dark:bg-neutral-800 px-2 py-2 text-xs font-bold disabled:opacity-40">پایین</button>
                  <button type="button" disabled={draft.chapters.length <= 1} onClick={() => updateDraft(
                    'chapters',
                    draft.chapters.filter((_, i) => i !== index).map((item, i) => ({ ...item, id: i + 1 })),
                  )} className="rounded-lg bg-red-50 dark:bg-red-950/40 px-2 py-2 text-xs font-bold text-red-600 disabled:opacity-40">حذف</button>
                </div>
                <textarea aria-label={`متن بخش ${index + 1}`} rows={8} className={inputClass} value={chapter.content}
                  onChange={(e) => updateDraft('chapters', draft.chapters.map((item, i) => i === index ? { ...item, content: e.target.value } : item))}
                  placeholder="متن این بخش را با زبان خودت بنویس؛ پاراگراف‌ها را با یک خط خالی جدا کن." />
              </div>
            ))}
          </div>

          <div className="sticky bottom-3 mt-5 flex flex-wrap gap-2 rounded-3xl border border-neutral-200 dark:border-neutral-700 bg-white/95 dark:bg-neutral-900/95 p-3 shadow-lg backdrop-blur">
            <button onClick={() => void handleSave('draft')} disabled={busy} className="rounded-xl bg-amber-500 px-4 py-3 text-xs font-black text-white flex items-center gap-1.5 disabled:opacity-50">
              <Save className="w-4 h-4" /> ذخیره پیش‌نویس
            </button>
            <button onClick={() => void handleSave('published')} disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3 text-xs font-black text-white flex items-center gap-1.5 disabled:opacity-50">
              <UploadCloud className="w-4 h-4" /> انتشار در سایت
            </button>
            <button onClick={() => setShowPreview(true)} className="rounded-xl bg-neutral-100 dark:bg-neutral-800 px-4 py-3 text-xs font-black flex items-center gap-1.5">
              <Eye className="w-4 h-4" /> پیش‌نمایش
            </button>
            {busy && <span className="flex items-center gap-1.5 text-xs font-bold"><Loader2 className="w-4 h-4 animate-spin" /> در حال ذخیره…</span>}
          </div>
        </section>
      )}

      <section className={cardClass}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جست‌وجو در کتاب‌های مدیریت…"
              className="w-full rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 py-3 pr-10 pl-3 text-sm outline-none focus:border-blue-500" />
          </label>
          <div className="flex gap-1.5">
            {([['all', 'همه'], ['published', 'منتشرشده'], ['draft', 'پیش‌نویس']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setStatusFilter(id)}
                className={`rounded-full px-3 py-2 text-xs font-bold border ${statusFilter === id ? 'bg-blue-600 border-blue-600 text-white' : 'border-neutral-200 dark:border-neutral-700'}`}>{label}</button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> در حال خواندن کتاب‌ها…</p>
        ) : filtered.length ? (
          <div className="mt-4 divide-y divide-neutral-100 dark:divide-neutral-800">
            {filtered.map((book) => (
              <article key={book.id} className="flex items-center gap-3 py-3">
                <BookCover book={book} className="aspect-[3/4] w-14 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-black">{book.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${book.status === 'published' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                      {book.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {book.author} · {book.category} · {book.chapters?.length || 0} بخش · شناسه {book.id}
                  </p>
                </div>
                <button onClick={() => startEdit(book)} className="rounded-xl bg-blue-50 dark:bg-blue-950/60 px-3 py-2.5 text-xs font-black text-blue-700 dark:text-blue-300 flex items-center gap-1">
                  <Pencil className="w-3.5 h-3.5" /> ویرایش
                </button>
                <button onClick={() => setDeleteTarget(book)} aria-label={`حذف ${book.title}`} className="rounded-xl bg-red-50 dark:bg-red-950/40 p-2.5 text-red-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center space-y-3">
            <Database className="mx-auto h-10 w-10 text-neutral-300" />
            <p className="text-sm font-bold text-neutral-500">
              {books.length ? 'کتابی با این جست‌وجو پیدا نشد.' : 'هنوز کتابی در دیتابیس نیست؛ اول ۲۰ کتاب فعلی را وارد کن.'}
            </p>
            {!books.length && (
              <button onClick={() => void handleImport()} disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
                وارد کردن ۲۰ کتاب فعلی
              </button>
            )}
          </div>
        )}
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-book-title">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-neutral-900 p-5 shadow-2xl">
            <h3 id="delete-book-title" className="font-black text-red-600">حذف کتاب؟</h3>
            <p className="mt-2 text-sm leading-7 text-neutral-500 dark:text-neutral-400">
              «{deleteTarget.title}» و همه بخش‌هایش از دیتابیس حذف می‌شود. اگر فقط نمی‌خواهی دیده شود، آن را ویرایش کن و «ذخیره پیش‌نویس» بزن.
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => void handleDelete()} disabled={busy} className="flex-1 rounded-xl bg-red-600 px-3 py-3 text-xs font-black text-white disabled:opacity-50">آره، حذف کن</button>
              <button onClick={() => setDeleteTarget(null)} disabled={busy} className="flex-1 rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3 py-3 text-xs font-black">انصراف</button>
            </div>
          </div>
        </div>
      )}

      <p className="text-center text-[11px] text-neutral-400 flex items-center justify-center gap-1">
        <CheckCircle2 className="w-3.5 h-3.5" /> فقط حساب مدیر می‌تواند کتاب‌ها را تغییر دهد؛ پیش‌نویس برای کاربران دیده نمی‌شود.
        <button onClick={onGoHome} className="font-bold text-blue-600">بازگشت به سایت</button>
      </p>
    </main>
  );
};
