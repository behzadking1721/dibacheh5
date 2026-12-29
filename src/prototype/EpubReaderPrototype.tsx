import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createReader, type Manifest } from '@prose-reader/core';
import { Streamer } from '@prose-reader/streamer';
import { createArchiveFromJszip } from '@prose-reader/archive-reader/archives/createArchiveFromJszip';
import { annotationsEnhancer, type Annotation } from '@prose-reader/enhancer-annotations';
import { searchEnhancer } from '@prose-reader/enhancer-search';
import JSZip from 'jszip';
import { BehaviorSubject, Subscription } from 'rxjs';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Highlighter,
  ListTree,
  LoaderCircle,
  NotebookPen,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { generateSampleEpub, SAMPLE_EPUB, sha256Hex } from './epub/sampleBook';
import {
  prototypeStorageKey,
  readJson,
  writeJson,
  type PrototypeAnnotationRecord,
  type PrototypeReaderSettings,
  type PrototypeReadingPosition,
} from './storage';

const createPrototypeReader = annotationsEnhancer(searchEnhancer(createReader));
type PrototypeReader = ReturnType<typeof createPrototypeReader>;
type TocItem = NonNullable<Manifest['nav']>['toc'][number];
type Panel = 'toc' | 'search' | 'settings' | 'annotations' | null;
type PendingSelection = { itemIndex: number; selection: Selection; text: string };

const defaultSettings: PrototypeReaderSettings = {
  fontScale: 1.05,
  theme: 'bright',
  pageTurnMode: 'controlled',
};

const toProseAnnotation = (record: PrototypeAnnotationRecord): Annotation => ({
  id: record.id,
  cfi: record.cfi,
  highlightedText: record.highlightedText,
  highlightColor: record.highlightColor,
  notes: record.note,
});

function TocList({ items, onSelect }: { items: TocItem[]; onSelect: (item: TocItem) => void }) {
  return (
    <ol className="space-y-1">
      {items.map((item) => (
        <li key={`${item.href}-${item.title}`}>
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="w-full rounded-xl px-3 py-2 text-right text-sm font-bold text-neutral-800 hover:bg-blue-50 dark:text-neutral-100 dark:hover:bg-neutral-800"
          >
            {item.title}
          </button>
          {item.contents.length > 0 && (
            <div className="pr-4">
              <TocList items={item.contents} onSelect={onSelect} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export default function EpubReaderPrototype() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const readerRef = useRef<PrototypeReader | null>(null);
  const annotationsSubjectRef = useRef<BehaviorSubject<Annotation[]> | null>(null);
  const startedAtRef = useRef(performance.now());

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [epubSha256, setEpubSha256] = useState('');
  const [epubBytes, setEpubBytes] = useState(0);
  const [loadMs, setLoadMs] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [settings, setSettings] = useState<PrototypeReaderSettings>(defaultSettings);
  const [annotations, setAnnotations] = useState<PrototypeAnnotationRecord[]>([]);
  const [position, setPosition] = useState<PrototypeReadingPosition | null>(null);
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('چراغ‌راه');
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState('در حال ساخت EPUB نمونه و بارگذاری کتابخوان…');
  const [diagnostics, setDiagnostics] = useState<string[]>([]);
  const [readerReady, setReaderReady] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const storageKeys = useMemo(() => {
    if (!epubSha256) return null;
    return {
      annotations: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, epubSha256, 'annotations'),
      position: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, epubSha256, 'position'),
      settings: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, epubSha256, 'settings'),
    };
  }, [epubSha256]);

  const persistAnnotations = useCallback(
    (next: PrototypeAnnotationRecord[], keys = storageKeys) => {
      setAnnotations(next);
      annotationsSubjectRef.current?.next(next.map(toProseAnnotation));
      if (keys) writeJson(keys.annotations, next);
    },
    [storageKeys],
  );

  useEffect(() => {
    let cancelled = false;
    let reader: PrototypeReader | undefined;
    let streamer: Streamer | undefined;
    const subscriptions = new Subscription();
    const cleanups: Array<() => void> = [];
    const diagnostic = (message: string) => {
      if (cancelled) return;
      setDiagnostics((current) => {
        const line = `${new Date().toISOString().slice(11, 19)} ${message}`;
        return current.includes(line) ? current : [...current.slice(-24), line];
      });
    };
    const onWindowError = (event: ErrorEvent) => diagnostic(`window error: ${event.message}`);
    const onUnhandledRejection = (event: PromiseRejectionEvent) =>
      diagnostic(`unhandled rejection: ${event.reason instanceof Error ? event.reason.message : String(event.reason)}`);
    const onCspViolation = (event: SecurityPolicyViolationEvent) =>
      diagnostic(`CSP ${event.violatedDirective}: ${event.blockedURI || 'inline'}`);
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    document.addEventListener('securitypolicyviolation', onCspViolation);
    cleanups.push(() => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      document.removeEventListener('securitypolicyviolation', onCspViolation);
    });
    startedAtRef.current = performance.now();
    setReaderReady(false);
    setLoadTimedOut(false);
    setError('');
    setManifest(null);
    setLoadMs(null);
    setDiagnostics([]);
    diagnostic(`start ua=${navigator.userAgent}`);
    diagnostic(`viewport=${window.innerWidth}x${window.innerHeight} dpr=${window.devicePixelRatio}`);
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        setLoadTimedOut(true);
        setStatus('بارگذاری کتاب بیش از حد طول کشید؛ می‌توانی دوباره تلاش کنی یا جزئیات را در تنظیمات ببینی.');
        diagnostic('timeout: reader did not settle within 12s');
      }
    }, 12000);
    cleanups.push(() => window.clearTimeout(timeout));

    const init = async () => {
      try {
        if ('serviceWorker' in navigator) {
          diagnostic(`serviceWorker controller=${navigator.serviceWorker.controller?.scriptURL || 'none'}`);
          const registrations = await Promise.race([
            navigator.serviceWorker.getRegistrations(),
            new Promise<ServiceWorkerRegistration[]>((resolve) => window.setTimeout(() => resolve([]), 1500)),
          ]);
          await Promise.allSettled(registrations.map((registration) => registration.unregister()));
          diagnostic(`serviceWorker registrations unregistered=${registrations.length}`);
        } else {
          diagnostic('serviceWorker unsupported');
        }
        if (cancelled) return;
        const bytes = await generateSampleEpub();
        const hash = await sha256Hex(bytes);
        if (cancelled) return;
        setEpubSha256(hash);
        setEpubBytes(bytes.byteLength);

        const keys = {
          annotations: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, hash, 'annotations'),
          position: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, hash, 'position'),
          settings: prototypeStorageKey(SAMPLE_EPUB.bookId, SAMPLE_EPUB.version, hash, 'settings'),
        };
        const savedAnnotations = readJson<PrototypeAnnotationRecord[]>(keys.annotations, []).filter(
          (record) => record.bookId === SAMPLE_EPUB.bookId && record.epubVersion === SAMPLE_EPUB.version && record.epubSha256 === hash,
        );
        const savedPosition = readJson<PrototypeReadingPosition | null>(keys.position, null);
        const validPosition =
          savedPosition?.bookId === SAMPLE_EPUB.bookId &&
          savedPosition.epubVersion === SAMPLE_EPUB.version &&
          savedPosition.epubSha256 === hash
            ? savedPosition
            : null;
        const savedSettings = { ...defaultSettings, ...readJson<Partial<PrototypeReaderSettings>>(keys.settings, {}) };
        setAnnotations(savedAnnotations);
        setPosition(validPosition);
        setSettings(savedSettings);

        const annotations$ = new BehaviorSubject<Annotation[]>(savedAnnotations.map(toProseAnnotation));
        annotationsSubjectRef.current = annotations$;

        streamer = new Streamer({
          getArchive: async () => createArchiveFromJszip(await JSZip.loadAsync(bytes)),
          cleanArchiveAfter: 5 * 60 * 1000,
        });
        diagnostic(`epub generated bytes=${bytes.byteLength}`);
        const manifestResponse = await streamer.fetchManifest();
        if (!manifestResponse.ok) throw new Error(`خواندن مشخصات EPUB ناموفق بود (${manifestResponse.status})`);
        const rawManifest = (await manifestResponse.json()) as Manifest;
        // Prose only uses a direct iframe src when both the returned URL and
        // manifest href are same-origin; otherwise it fetches and re-blobs
        // the document. Rewrite the streamer's book.invalid hrefs to the
        // same-origin generated resources.
        const toSameOrigin = (href: string) =>
          new URL(`/prototype-epub${new URL(href).pathname}`, window.location.origin).href;
        const nextManifest: Manifest = {
          ...rawManifest,
          spineItems: rawManifest.spineItems.map((item) => ({ ...item, href: toSameOrigin(item.href) })),
          items: rawManifest.items.map((item) => ({ ...item, href: toSameOrigin(item.href) })),
          nav: rawManifest.nav
            ? {
                ...rawManifest.nav,
                toc: rawManifest.nav.toc.map((item) => ({ ...item, href: toSameOrigin(item.href) })),
              }
            : rawManifest.nav,
        };
        if (cancelled) return;
        setManifest(nextManifest);
        diagnostic(`manifest loaded spine=${nextManifest.spineItems.map((item) => item.id).join(',')}`);

        reader = createPrototypeReader({
          manifest: nextManifest,
          // Android in-app browsers can stall on Prose's blob: iframe
          // documents. The sample resources are generated from the same EPUB
          // source and served same-origin, so Prose sets an https iframe src
          // and leaves stylesheet/image URLs as https instead of blob:.
          getResource: async (item) => {
            return new URL(item.href);
          },
          annotations: { annotations$ },
          target: validPosition ? { type: 'cfi', value: validPosition.cfi } : undefined,
          spreadMode: 'never',
          pageTurnMode: savedSettings.pageTurnMode,
          pageTurnDirection: 'horizontal',
          fontScale: savedSettings.fontScale,
          lineHeight: 2,
          theme: savedSettings.theme,
          pageMarginTop: 16,
          pageMarginRight: 16,
          pageMarginBottom: 16,
          pageMarginLeft: 16,
        });
        readerRef.current = reader;

        subscriptions.add(
          reader.navigation.readingPosition$.subscribe((nextPosition) => {
            const record: PrototypeReadingPosition = {
              userId: null,
              bookId: SAMPLE_EPUB.bookId,
              epubVersion: SAMPLE_EPUB.version,
              epubSha256: hash,
              cfi: nextPosition.cfi,
              percentageEstimateOfBook: nextPosition.percentageEstimateOfBook,
              status: nextPosition.status,
              updatedAt: new Date().toISOString(),
            };
            setPosition(record);
            if (nextPosition.status === 'success') writeJson(keys.position, record);
          }),
        );
        subscriptions.add(
          reader.selection.selectionOver$.subscribe(({ itemIndex, selection }) => {
            const text = selection.toString().trim();
            if (text) {
              setPendingSelection({ itemIndex, selection, text });
              setStatus('متن انتخاب شد؛ می‌توانی هایلایت یا یادداشت اضافه کنی.');
            }
          }),
        );
        subscriptions.add(
          reader.annotations.highlightTap$.subscribe(({ annotation }) => {
            setPanel('annotations');
            setStatus(`هایلایت انتخاب شد: ${annotation.highlightedText || annotation.cfi}`);
          }),
        );
        subscriptions.add(
          reader.pagination.state$.subscribe((state) => {
            if (state.isSettled) {
              setReaderReady(true);
              setLoadTimedOut(false);
              diagnostic('pagination settled');
              setLoadMs((current) => current ?? Math.round(performance.now() - startedAtRef.current));
              setStatus(validPosition ? 'کتاب از موقعیت قبلی باز شد.' : 'کتاب نمونه آمادهٔ مطالعه است.');
            }
          }),
        );

        const loadedItems = new Set<string>();
        const watchdogs = new Map<string, number>();
        const stopWatchdog = (itemId: string) => {
          const timer = watchdogs.get(itemId);
          if (timer) window.clearInterval(timer);
          watchdogs.delete(itemId);
        };
        cleanups.push(() => watchdogs.forEach((timer) => window.clearInterval(timer)));
        cleanups.push(
          reader.hookManager.register('item.onDocumentCreated', ({ itemId, documentContainer }) => {
            if (!(documentContainer instanceof HTMLIFrameElement)) return;
            const frame = documentContainer;
            frame.loading = 'eager';
            diagnostic(`iframe created item=${itemId} sandbox=${frame.getAttribute('sandbox') || 'none'}`);
            let ticks = 0;
            let resets = 0;
            let dispatched = false;
            const timer = window.setInterval(() => {
              ticks += 1;
              if (cancelled || loadedItems.has(itemId) || ticks > 75) {
                stopWatchdog(itemId);
                return;
              }
              const src = frame.getAttribute('src') || '';
              const doc = frame.contentDocument;
              const readyState = doc?.readyState || 'none';
              const bodyLength = doc?.body?.textContent?.trim().length || 0;
              if (ticks === 1 || ticks % 10 === 0) {
                diagnostic(
                  `iframe item=${itemId} src=${src ? new URL(src, window.location.href).protocol : 'none'} attached=${frame.isConnected} readyState=${readyState} body=${bodyLength} visibility=${frame.style.visibility || 'visible'}`,
                );
              }
              // Prose subscribes to iframe load after setting src and
              // attaching it. Some Android WebViews fire (or defer) that
              // load differently, leaving the placeholder forever even
              // though the document is complete. Replay load only when the
              // real document is demonstrably ready.
              if (src && doc?.body && (readyState === 'complete' || readyState === 'interactive') && bodyLength > 0) {
                frame.dispatchEvent(new Event('load'));
                if (!dispatched) {
                  dispatched = true;
                  diagnostic(`iframe watchdog replayed load item=${itemId}`);
                }
              } else if (src && frame.isConnected && ticks >= 10 && ticks % 10 === 0 && resets < 2) {
                resets += 1;
                diagnostic(`iframe watchdog resetting src item=${itemId} attempt=${resets}`);
                frame.src = src;
              }
            }, 400);
            watchdogs.set(itemId, timer);
          }),
        );
        cleanups.push(
          reader.hookManager.register('item.onDocumentLoad', async ({ itemId }) => {
            loadedItems.add(itemId);
            stopWatchdog(itemId);
            diagnostic(`document loaded item=${itemId}`);
          }),
        );
        cleanups.push(
          reader.hookManager.register('item.onDocumentUnload', ({ itemId }) => {
            loadedItems.delete(itemId);
            stopWatchdog(itemId);
          }),
        );

        const container = containerRef.current;
        if (!container) throw new Error('محل نمایش کتابخوان پیدا نشد.');
        await new Promise<void>((resolve) => {
          const started = performance.now();
          const check = () => {
            const rect = container.getBoundingClientRect();
            if ((rect.width > 0 && rect.height > 0) || performance.now() - started > 3000 || cancelled) {
              diagnostic(`container size=${Math.round(rect.width)}x${Math.round(rect.height)}`);
              resolve();
            } else {
              requestAnimationFrame(check);
            }
          };
          check();
        });
        if (cancelled) return;
        diagnostic('reader mount');
        reader.mount(container);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'بارگذاری کتابخوان ناموفق بود.');
          setStatus('بارگذاری کتابخوان ناموفق بود.');
        }
      }
    };

    void init();
    return () => {
      cancelled = true;
      cleanups.forEach((cleanup) => cleanup());
      subscriptions.unsubscribe();
      reader?.destroy();
      streamer?.prune();
      if (readerRef.current === reader) readerRef.current = null;
      annotationsSubjectRef.current = null;
    };
  }, [retryKey]);

  const updateSettings = (next: PrototypeReaderSettings) => {
    setSettings(next);
    if (storageKeys) writeJson(storageKeys.settings, next);
    readerRef.current?.settings.update({
      fontScale: next.fontScale,
      theme: next.theme,
      pageTurnMode: next.pageTurnMode,
      lineHeight: 2,
    });
  };

  const addSelectionAnnotation = (withNote: boolean) => {
    const reader = readerRef.current;
    if (!reader || !pendingSelection || !epubSha256) return;
    const created = reader.annotations.createAnnotation({
      itemIndex: pendingSelection.itemIndex,
      selection: pendingSelection.selection,
    });
    if (!created) {
      setStatus('ساخت هایلایت از متن انتخاب‌شده ممکن نشد؛ متن را دوباره انتخاب کن.');
      return;
    }
    const now = new Date().toISOString();
    const record: PrototypeAnnotationRecord = {
      id: crypto.randomUUID(),
      userId: null,
      bookId: SAMPLE_EPUB.bookId,
      epubVersion: SAMPLE_EPUB.version,
      epubSha256,
      kind: 'highlight',
      cfi: created.cfi,
      highlightedText: created.highlightedText || pendingSelection.text,
      highlightColor: '#fde68a',
      note: withNote ? noteDraft.trim() || undefined : undefined,
      createdAt: now,
      updatedAt: now,
    };
    persistAnnotations([record, ...annotations]);
    setPendingSelection(null);
    setNoteDraft('');
    setPanel('annotations');
    setStatus(withNote ? 'هایلایت و یادداشت در همین مرورگر ذخیره شد.' : 'هایلایت در همین مرورگر ذخیره شد.');
  };

  const addBookmark = () => {
    const reader = readerRef.current;
    const absolutePageIndex = reader?.pagination.state.begin.absolutePageIndex;
    if (!reader || absolutePageIndex === undefined || !epubSha256) {
      setStatus('هنوز موقعیت صفحه آماده نیست؛ چند لحظه بعد دوباره تلاش کن.');
      return;
    }
    const created = reader.annotations.createAnnotation({ absolutePageIndex });
    if (!created) {
      setStatus('ساخت نشانک برای این صفحه ممکن نشد.');
      return;
    }
    const now = new Date().toISOString();
    const record: PrototypeAnnotationRecord = {
      id: crypto.randomUUID(),
      userId: null,
      bookId: SAMPLE_EPUB.bookId,
      epubVersion: SAMPLE_EPUB.version,
      epubSha256,
      kind: 'bookmark',
      cfi: created.cfi,
      highlightedText: created.highlightedText,
      highlightColor: '#bfdbfe',
      createdAt: now,
      updatedAt: now,
    };
    persistAnnotations([record, ...annotations]);
    setPanel('annotations');
    setStatus('نشانک در همین مرورگر ذخیره شد.');
  };

  const runSearch = () => {
    const reader = readerRef.current;
    const query = searchQuery.trim();
    if (!reader || !query) return;
    setSearching(true);
    setSearchResults([]);
    reader.search.search(query).subscribe({
      next: (results) => {
        setSearchResults(results.map((result) => result.cfi));
        setSearching(false);
        setStatus(results.length ? `${results.length.toLocaleString('fa-IR')} نتیجه برای «${query}» پیدا شد.` : `نتیجه‌ای برای «${query}» پیدا نشد.`);
      },
      error: () => {
        setSearching(false);
        setStatus('جست‌وجو ناموفق بود.');
      },
    });
  };

  const progress = Math.round((position?.percentageEstimateOfBook || 0) * 100);

  return (
    <main dir="rtl" data-testid="epub-reader-fullscreen" className="fixed inset-0 flex h-dvh flex-col overflow-hidden bg-neutral-100 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="relative z-30 shrink-0 border-b border-neutral-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-2 py-2 sm:px-4">
          <div className="min-w-0 flex-1">
            {/* Title stays on its own row on mobile so controls do not crush it. */}
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-black sm:text-base">{manifest?.title || SAMPLE_EPUB.title}</h1>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">آزمایشی</span>
            </div>
            <p role="status" className="mt-0.5 truncate text-[11px] text-neutral-500">
              پیشرفت {progress.toLocaleString('fa-IR')}٪ · {status}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button type="button" aria-label="فهرست کتاب" title="فهرست کتاب" onClick={() => setPanel(panel === 'toc' ? null : 'toc')} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
            <ListTree className="h-5 w-5" />
          </button>
          <button type="button" aria-label="جست‌وجو در کتاب" title="جست‌وجو در کتاب" onClick={() => setPanel(panel === 'search' ? null : 'search')} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
            <Search className="h-5 w-5" />
          </button>
          <button type="button" aria-label="نشانک و یادداشت‌ها" title="نشانک و یادداشت‌ها" onClick={() => setPanel(panel === 'annotations' ? null : 'annotations')} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
            <Bookmark className="h-5 w-5" />
          </button>
          <button type="button" aria-label="تنظیمات مطالعه" title="تنظیمات مطالعه" onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className="rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
            <Settings2 className="h-5 w-5" />
          </button>
          <a href="/" aria-label="بازگشت به دیباچه" title="بازگشت به دیباچه" className="rounded-xl bg-blue-600 p-2 text-white"><ArrowRight className="h-5 w-5" /></a>
          </div>
        </div>
        <div className="h-1 bg-neutral-200 dark:bg-neutral-800">
          <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        {panel && (
          <section className="absolute inset-x-2 bottom-2 top-2 z-40 overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-4 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 sm:inset-x-auto sm:left-4 sm:w-[26rem]">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-black">
                {panel === 'toc' ? 'فهرست کتاب' : panel === 'search' ? 'جست‌وجو در کتاب' : panel === 'settings' ? 'تنظیمات مطالعه' : 'هایلایت‌ها، یادداشت‌ها و نشانک‌ها'}
              </h2>
              <button type="button" aria-label="بستن" onClick={() => setPanel(null)} className="rounded-lg p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {panel === 'toc' && (manifest?.nav?.toc?.length ? (
              <TocList items={manifest.nav.toc} onSelect={(item) => { readerRef.current?.navigation.goToUrl(item.href); setPanel(null); }} />
            ) : <p className="text-sm text-neutral-500">فهرست هنوز آماده نیست.</p>)}

            {panel === 'search' && (
              <div>
                <div className="flex gap-2">
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') runSearch(); }}
                    className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm dark:border-neutral-700 dark:bg-neutral-950"
                    placeholder="عبارت دقیق را بنویس؛ مثلاً چراغ‌راه"
                  />
                  <button type="button" onClick={runSearch} disabled={searching} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-60">
                    {searching ? 'در حال جست‌وجو…' : 'جست‌وجو'}
                  </button>
                </div>
                <p className="mt-2 text-xs leading-6 text-neutral-500">جست‌وجوی فعلی دقیق است؛ نیم‌فاصله و شکل ی/ک باید مثل متن کتاب باشد.</p>
                <div className="mt-3 space-y-2">
                  {searchResults.map((cfi, index) => (
                    <button key={`${cfi}-${index}`} type="button" onClick={() => { readerRef.current?.navigation.goToCfi(cfi); setPanel(null); }} className="block w-full rounded-xl bg-neutral-50 px-3 py-2 text-right text-sm font-bold hover:bg-blue-50 dark:bg-neutral-800 dark:hover:bg-neutral-700">
                      نتیجهٔ {(index + 1).toLocaleString('fa-IR')} — رفتن به متن
                    </button>
                  ))}
                </div>
              </div>
            )}

            {panel === 'settings' && (
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-sm font-bold">
                  اندازهٔ قلم: {Math.round(settings.fontScale * 100).toLocaleString('fa-IR')}٪
                  <input
                    type="range"
                    min="0.85"
                    max="1.45"
                    step="0.05"
                    value={settings.fontScale}
                    onChange={(event) => updateSettings({ ...settings, fontScale: Number(event.target.value) })}
                    className="mt-2 w-full"
                  />
                </label>
                <label className="text-sm font-bold">
                  تم مطالعه
                  <select value={settings.theme} onChange={(event) => updateSettings({ ...settings, theme: event.target.value as PrototypeReaderSettings['theme'] })} className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 dark:border-neutral-700 dark:bg-neutral-950">
                    <option value="bright">روشن</option>
                    <option value="sepia">کاغذی</option>
                    <option value="night">تیره</option>
                    <option value="publisher">ناشر</option>
                  </select>
                </label>
                <label className="text-sm font-bold">
                  شیوهٔ خواندن
                  <select value={settings.pageTurnMode} onChange={(event) => updateSettings({ ...settings, pageTurnMode: event.target.value as PrototypeReaderSettings['pageTurnMode'] })} className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 dark:border-neutral-700 dark:bg-neutral-950">
                    <option value="controlled">ورق‌زدن صفحه‌ای</option>
                    <option value="scrollable">اسکرول پیوسته</option>
                  </select>
                </label>
              </div>
            )}

            {panel === 'settings' && (
              <details className="mt-4 rounded-2xl bg-neutral-50 p-3 text-xs leading-6 text-neutral-500 dark:bg-neutral-800">
                <summary className="cursor-pointer font-black text-neutral-700 dark:text-neutral-200">اطلاعات نمونهٔ آزمایشی</summary>
                <p className="mt-2">دانلود EPUB خاموش است و دادهٔ مطالعه فعلاً فقط در همین مرورگر ذخیره می‌شود؛ اتصال به حساب و پایگاه داده در مرحلهٔ بعد است.</p>
                <p>نسخهٔ EPUB: {SAMPLE_EPUB.version} · حجم فایل: {epubBytes ? `${epubBytes.toLocaleString('fa-IR')} بایت` : '—'} · آماده‌شدن: {loadMs === null ? '—' : `${loadMs.toLocaleString('fa-IR')} میلی‌ثانیه`}</p>
                {epubSha256 && <p dir="ltr" className="truncate text-left">SHA-256: {epubSha256}</p>}
                {position && <p dir="ltr" className="truncate text-left">CFI: {position.cfi}</p>}
                <p>وضعیت آماده‌شدن: {readerReady ? 'آماده' : loadTimedOut ? 'timeout' : 'در حال بارگذاری'}</p>
                {diagnostics.length > 0 && (
                  <pre dir="ltr" className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-neutral-100 p-2 text-left text-[10px] leading-5 dark:bg-neutral-950">
                    {diagnostics.join('\n')}
                  </pre>
                )}
              </details>
            )}

            {panel === 'annotations' && (
              <div>
                <button type="button" onClick={addBookmark} className="mb-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white">
                  <Bookmark className="h-4 w-4" /> نشانک‌کردن همین صفحه
                </button>
                {annotations.length === 0 ? (
                  <p className="text-sm leading-7 text-neutral-500">هنوز چیزی ذخیره نشده است. یک جمله را در متن انتخاب کن یا همین صفحه را نشانک کن.</p>
                ) : (
                  <div className="space-y-2">
                    {annotations.map((record) => (
                      <article key={record.id} className="rounded-2xl bg-neutral-50 p-3 dark:bg-neutral-800">
                        <div className="flex items-start gap-2">
                          <button type="button" onClick={() => { readerRef.current?.navigation.goToCfi(record.cfi); setPanel(null); }} className="min-w-0 flex-1 text-right">
                            <span className="text-xs font-black text-blue-700 dark:text-blue-300">{record.kind === 'bookmark' ? 'نشانک' : 'هایلایت'}</span>
                            <span className="mt-1 block text-sm font-bold leading-7">{record.highlightedText || 'موقعیت ذخیره‌شده در کتاب'}</span>
                            {record.note && <span className="mt-1 block text-sm leading-7 text-neutral-600 dark:text-neutral-300">یادداشت: {record.note}</span>}
                            <span dir="ltr" className="mt-1 block truncate text-left text-[11px] text-neutral-400">{record.cfi}</span>
                          </button>
                          <button type="button" aria-label="حذف" onClick={() => persistAnnotations(annotations.filter((item) => item.id !== record.id))} className="rounded-lg p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {pendingSelection && (
          <section className="absolute inset-x-2 bottom-2 z-40 max-h-[70dvh] overflow-y-auto rounded-3xl border border-amber-200 bg-amber-50 p-4 shadow-2xl dark:border-amber-900 dark:bg-amber-950 sm:inset-x-auto sm:left-4 sm:w-[26rem]">
            <p className="text-sm font-black">متن انتخاب‌شده</p>
            <p className="mt-1 line-clamp-3 text-sm leading-7">{pendingSelection.text}</p>
            <textarea
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              placeholder="یادداشت اختیاری…"
              className="mt-3 min-h-20 w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm dark:border-amber-900 dark:bg-neutral-950"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => addSelectionAnnotation(false)} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white">
                <Highlighter className="h-4 w-4" /> هایلایت
              </button>
              <button type="button" onClick={() => addSelectionAnnotation(true)} className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-black text-white dark:bg-white dark:text-neutral-900">
                <NotebookPen className="h-4 w-4" /> هایلایت و یادداشت
              </button>
              <button type="button" onClick={() => setPendingSelection(null)} className="rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-black dark:border-neutral-700">لغو</button>
            </div>
          </section>
        )}

        <section className="relative min-h-0 flex-1 overflow-hidden bg-white dark:bg-neutral-900">
          {!manifest && !error && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-white/90 dark:bg-neutral-900/90">
              <div className="text-center">
                <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-blue-600" />
                <p className="mt-3 text-sm font-bold">در حال آماده‌کردن کتاب نمونه…</p>
              </div>
            </div>
          )}
          {error ? (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <BookOpen className="mx-auto h-10 w-10 text-red-500" />
                <p className="mt-3 font-black">کتابخوان باز نشد</p>
                <p className="mt-1 text-sm text-neutral-500">{error}</p>
              </div>
            </div>
          ) : (
            <div ref={containerRef} data-testid="epub-reader" className="absolute inset-0 h-full w-full" />
          )}
          {loadTimedOut && !readerReady && !error && (
            <div className="absolute inset-x-3 bottom-3 z-20 rounded-3xl border border-amber-200 bg-amber-50/95 p-4 text-center shadow-2xl dark:border-amber-900 dark:bg-amber-950/95">
              <p className="text-sm font-black">کتاب هنوز باز نشده است</p>
              <p className="mt-1 text-xs leading-6 text-neutral-600 dark:text-neutral-300">
                جزئیات فنی در تنظیمات ثبت شده است. یک بار دیگر تلاش کن؛ اگر باز هم نشد، از همان بخش عکس بگیر.
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" onClick={() => setRetryKey((key) => key + 1)} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-black text-white">
                  تلاش دوباره
                </button>
                <button type="button" onClick={() => setPanel('settings')} className="rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-black dark:border-neutral-700">
                  دیدن جزئیات
                </button>
              </div>
            </div>
          )}
        </section>

        <nav className="relative z-30 grid shrink-0 grid-cols-2 gap-2 border-t border-neutral-200 bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/95" aria-label="ورق‌زدن کتاب">
          <button type="button" onClick={() => readerRef.current?.navigation.turnRight()} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white px-4 py-2.5 font-black dark:border-neutral-800 dark:bg-neutral-900">
            <ChevronRight className="h-5 w-5" /> صفحهٔ قبل
          </button>
          <button type="button" onClick={() => readerRef.current?.navigation.turnLeft()} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 font-black text-white">
            صفحهٔ بعد <ChevronLeft className="h-5 w-5" />
          </button>
        </nav>
      </div>
    </main>
  );
}
