import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createReader, type Manifest } from '@prose-reader/core';
import { Streamer } from '@prose-reader/streamer';
import { createArchiveFromJszip } from '@prose-reader/archive-reader/archives/createArchiveFromJszip';
import { annotationsEnhancer, type Annotation } from '@prose-reader/enhancer-annotations';
import { searchEnhancer } from '@prose-reader/enhancer-search';
import { gesturesEnhancer } from '@prose-reader/enhancer-gestures';
import JSZip from 'jszip';
import { BehaviorSubject, Subscription, of } from 'rxjs';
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
import { sha256Hex } from './epub/builder';
import { PROTOTYPE_BOOKS, resolvePrototypeBook, type PrototypeBookKey } from './books';
import { decideSwipe, swipeSurfaceOffset, SWIPE_EARLY_COMMIT_RATIO, type SwipeDecision } from './swipe';
import {
  prototypeStorageKey,
  readJson,
  writeJson,
  type PrototypeAnnotationRecord,
  type PrototypeReaderSettings,
  type PrototypeReadingPosition,
} from './storage';

const createPrototypeReader = annotationsEnhancer(searchEnhancer(gesturesEnhancer(createReader)));
type PrototypeReader = ReturnType<typeof createPrototypeReader>;
type TocItem = NonNullable<Manifest['nav']>['toc'][number];
type Panel = 'toc' | 'search' | 'settings' | 'annotations' | null;
type PendingSelection = { itemIndex: number; selection: Selection; text: string };

const defaultSettings: PrototypeReaderSettings = {
  fontScale: 1.05,
  theme: 'bright',
  pageTurnMode: 'controlled',
  lineHeight: 2,
  pageMargin: 16,
};

type PageInfo = {
  chapterTitle: string;
  page: number | null;
  totalPages: number | null;
  chapterPage: number | null;
  chapterPages: number | null;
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

type EpubReaderPrototypeProps = { bookKey?: PrototypeBookKey; embedded?: boolean; onClose?: () => void };

export default function EpubReaderPrototype({ bookKey, embedded = false, onClose }: EpubReaderPrototypeProps) {
  const prototypeBook = useMemo(() => bookKey ? PROTOTYPE_BOOKS[bookKey] : resolvePrototypeBook(window.location.search), [bookKey]);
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
  const [searchQuery, setSearchQuery] = useState(prototypeBook.defaultSearch);
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState(`در حال ساخت EPUB «${prototypeBook.title}» و بارگذاری کتابخوان…`);
  const [diagnostics, setDiagnostics] = useState<string[]>([]);
  const [readerReady, setReaderReady] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [pageInfo, setPageInfo] = useState<PageInfo>({
    chapterTitle: '',
    page: null,
    totalPages: null,
    chapterPage: null,
    chapterPages: null,
  });
  const panelRef = useRef<Panel>(null);
  const pendingSelectionRef = useRef<PendingSelection | null>(null);

  // Android Back first dismisses transient reader UI; a second Back exits
  // the reader and lets the app restore the book-details screen.
  useEffect(() => {
    const handleAndroidBack = () => {
      if (pendingSelectionRef.current) {
        setPendingSelection(null);
        setControlsVisible(true);
        return;
      }
      if (panelRef.current) {
        setPanel(null);
        setControlsVisible(true);
        return;
      }
      onClose?.();
    };
    window.addEventListener('dibacheh:android-back', handleAndroidBack);
    return () => window.removeEventListener('dibacheh:android-back', handleAndroidBack);
  }, [onClose]);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const swipeEdgeRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<PrototypeReaderSettings>(defaultSettings);
  const readerReadyRef = useRef(false);
  const selectionActiveRef = useRef(false);
  const swipeStateRef = useRef<{ axis: 'unknown' | 'horizontal' | 'vertical' | 'ignored'; committed: boolean }>({
    axis: 'ignored',
    committed: false,
  });
  const lastSwipeTurnRef = useRef(0);
  const loadTimeoutRef = useRef<number | null>(null);

  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { readerReadyRef.current = readerReady; }, [readerReady]);

  useEffect(() => {
    panelRef.current = panel;
    if (panel) setControlsVisible(true);
  }, [panel]);

  useEffect(() => {
    pendingSelectionRef.current = pendingSelection;
    if (pendingSelection) setControlsVisible(true);
  }, [pendingSelection]);

  const storageKeys = useMemo(() => {
    if (!epubSha256) return null;
    return {
      annotations: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, epubSha256, 'annotations'),
      position: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, epubSha256, 'position'),
      settings: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, epubSha256, 'settings'),
    };
  }, [epubSha256, prototypeBook]);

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
      loadTimeoutRef.current = null;
      if (!cancelled) {
        setLoadTimedOut(true);
        setStatus('بارگذاری کتاب بیش از حد طول کشید؛ می‌توانی دوباره تلاش کنی یا جزئیات را در تنظیمات ببینی.');
        diagnostic('timeout: reader did not settle within 12s');
      }
    }, 12000);
    loadTimeoutRef.current = timeout;
    cleanups.push(() => window.clearTimeout(timeout));

    const init = async () => {
      try {
        if (!embedded && 'serviceWorker' in navigator) {
          diagnostic(`serviceWorker controller=${navigator.serviceWorker.controller?.scriptURL || 'none'}`);
          const registrations = await Promise.race([
            navigator.serviceWorker.getRegistrations(),
            new Promise<ServiceWorkerRegistration[]>((resolve) => window.setTimeout(() => resolve([]), 1500)),
          ]);
          await Promise.allSettled(registrations.map((registration) => registration.unregister()));
          diagnostic(`serviceWorker registrations unregistered=${registrations.length}`);
        } else {
          diagnostic(embedded ? 'embedded reader: preserving app service worker' : 'serviceWorker unsupported');
        }
        if (cancelled) return;
        const bytes = await prototypeBook.generate();
        const hash = await sha256Hex(bytes);
        if (cancelled) return;
        setEpubSha256(hash);
        setEpubBytes(bytes.byteLength);

        const keys = {
          annotations: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, hash, 'annotations'),
          position: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, hash, 'position'),
          settings: prototypeStorageKey(prototypeBook.bookId, prototypeBook.version, hash, 'settings'),
        };
        const savedAnnotations = readJson<PrototypeAnnotationRecord[]>(keys.annotations, []).filter(
          (record) => record.bookId === prototypeBook.bookId && record.epubVersion === prototypeBook.version && record.epubSha256 === hash,
        );
        const savedPosition = readJson<PrototypeReadingPosition | null>(keys.position, null);
        const validPosition =
          savedPosition?.bookId === prototypeBook.bookId &&
          savedPosition.epubVersion === prototypeBook.version &&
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
          new URL(`${prototypeBook.resourceBase}${new URL(href).pathname}`, window.location.origin).href;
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
          gestures: {
            // Prose's built-in swipe needs ~0.9 px/ms lift velocity, far
            // too hard on Android. Pan events are handled below with a
            // Moon+ Reader-like short-drag/flick decision instead; edge
            // and center taps stay Prose tap gestures. Pinch zoom stays
            // off so it cannot fight text selection.
            panNavigation: false,
            zoomMaxScale: 1,
          },
          target: validPosition ? { type: 'cfi', value: validPosition.cfi } : undefined,
          spreadMode: 'never',
          pageTurnMode: savedSettings.pageTurnMode,
          pageTurnDirection: 'horizontal',
          fontScale: savedSettings.fontScale,
          lineHeight: savedSettings.lineHeight,
          theme: savedSettings.theme,
          pageMarginTop: savedSettings.pageMargin,
          pageMarginRight: savedSettings.pageMargin,
          pageMarginBottom: savedSettings.pageMargin,
          pageMarginLeft: savedSettings.pageMargin,
        });
        readerRef.current = reader;

        subscriptions.add(
          reader.navigation.readingPosition$.subscribe((nextPosition) => {
            const record: PrototypeReadingPosition = {
              userId: null,
              bookId: prototypeBook.bookId,
              epubVersion: prototypeBook.version,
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
        cleanups.push(
          reader.gestures.hooks.register('beforeTapGesture', ({ event$ }) => {
            let allowed = true;
            event$.subscribe(({ event }) => {
              if (panelRef.current || pendingSelectionRef.current) {
                allowed = false;
                return;
              }
              const rect = containerRef.current?.getBoundingClientRect();
              if (!rect || rect.width <= 0) return;
              const ratio = (event.center.x - rect.left) / rect.width;
              // Prose's built-in edge zones are 15-20%. Narrow them to the
              // outer 12% and leave a quiet buffer before the center zone,
              // so selecting text near the margins does not turn the page.
              if ((ratio >= 0.12 && ratio < 0.2) || (ratio > 0.8 && ratio <= 0.88)) {
                allowed = false;
              }
            });
            return of(allowed);
          }),
        );
        subscriptions.add(
          reader.selection.selection$.subscribe((selection) => {
            const range = selection?.selection;
            selectionActiveRef.current = !!range && !range.isCollapsed && range.toString().trim().length > 0;
          }),
        );
        const resetSwipeSurface = (animate: boolean) => {
          // Visual feedback lives on an overlay strip, never on the iframe
          // surface itself: transforming the iframe shifts its rect and
          // shrinks the forwarded pointer delta, eating the swipe.
          const edge = swipeEdgeRef.current;
          if (!edge) return;
          edge.style.transition = animate ? 'opacity 180ms ease-out, transform 180ms ease-out' : 'none';
          edge.style.opacity = '0';
          edge.style.transform = '';
        };
        const commitSwipe = (decision: SwipeDecision) => {
          if (!decision) { resetSwipeSurface(true); return; }
          const now = performance.now();
          if (now - lastSwipeTurnRef.current < 320) { resetSwipeSurface(true); return; }
          lastSwipeTurnRef.current = now;
          swipeStateRef.current.committed = true;
          // RTL: swipe right = next page (turnLeft), swipe left = previous.
          if (decision === 'next') reader.navigation.turnLeft();
          else reader.navigation.turnRight();
          resetSwipeSurface(true);
        };
        subscriptions.add(
          reader.gestures.gestures$.subscribe((gesture) => {
            if (gesture.type === 'pan') {
              const event = gesture.gestureEvent;
              const state = swipeStateRef.current;
              if (event.type === 'panStart') {
                const blocked =
                  !!panelRef.current ||
                  !!pendingSelectionRef.current ||
                  selectionActiveRef.current ||
                  !readerReadyRef.current ||
                  settingsRef.current.pageTurnMode === 'scrollable' ||
                  event.pointers.length > 1;
                swipeStateRef.current = { axis: blocked ? 'ignored' : 'unknown', committed: false };
                resetSwipeSurface(false);
                return;
              }
              if (state.axis === 'ignored' || state.committed) return;
              if (selectionActiveRef.current || pendingSelectionRef.current || panelRef.current || event.pointers.length > 1) {
                state.axis = 'ignored';
                resetSwipeSurface(true);
                return;
              }
              const rect = containerRef.current?.getBoundingClientRect();
              const width = rect?.width || window.innerWidth;
              if (event.type === 'panMove') {
                if (state.axis === 'unknown' && Math.hypot(event.deltaX, event.deltaY) > 14) {
                  state.axis = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? 'vertical' : 'horizontal';
                }
                if (state.axis !== 'horizontal') return;
                const edge = swipeEdgeRef.current;
                if (edge) {
                  const offset = swipeSurfaceOffset(event.deltaX);
                  edge.style.transition = 'none';
                  edge.style.opacity = String(Math.min(1, Math.abs(event.deltaX) / 70));
                  edge.style.transform = `translateX(${offset}px)`;
                  edge.style.background =
                    event.deltaX > 0
                      ? 'linear-gradient(to left, transparent, rgba(37,99,235,0.28))'
                      : 'linear-gradient(to right, transparent, rgba(37,99,235,0.28))';
                  edge.style.left = event.deltaX > 0 ? '0' : 'auto';
                  edge.style.right = event.deltaX > 0 ? 'auto' : '0';
                }
                if (Math.abs(event.deltaX) >= width * SWIPE_EARLY_COMMIT_RATIO) {
                  commitSwipe(decideSwipe({ deltaX: event.deltaX, deltaY: event.deltaY, velocityX: event.velocityX, width }));
                }
                return;
              }
              if (event.type === 'panEnd') {
                const decision = state.axis === 'vertical'
                  ? null
                  : decideSwipe({ deltaX: event.deltaX, deltaY: event.deltaY, velocityX: event.velocityX, width });
                diagnostic(`swipe dx=${Math.round(event.deltaX)} dy=${Math.round(event.deltaY)} v=${event.velocityX.toFixed(2)} axis=${state.axis} decision=${decision || 'none'}`);
                commitSwipe(decision);
              }
              return;
            }
            if (gesture.type !== 'tap' || gesture.handled) return;
            if (panelRef.current || pendingSelectionRef.current) return;
            const rect = containerRef.current?.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return;
            const xRatio = (gesture.gestureEvent.center.x - rect.left) / rect.width;
            const yRatio = (gesture.gestureEvent.center.y - rect.top) / rect.height;
            if (xRatio >= 0.2 && xRatio <= 0.8 && yRatio >= 0.16 && yRatio <= 0.84) {
              setControlsVisible((visible) => !visible);
            }
          }),
        );
        subscriptions.add(
          reader.pagination.state$.subscribe((state) => {
            setPageInfo({
              chapterTitle: state.begin.chapterInfo?.title || '',
              page:
                typeof state.begin.absolutePageIndex === 'number'
                  ? state.begin.absolutePageIndex + 1
                  : null,
              totalPages: state.numberOfTotalPages || null,
              chapterPage:
                typeof state.begin.pageIndexInSpineItem === 'number'
                  ? state.begin.pageIndexInSpineItem + 1
                  : null,
              chapterPages: state.begin.numberOfPagesInSpineItem || null,
            });
            if (state.isSettled) {
              if (loadTimeoutRef.current) { window.clearTimeout(loadTimeoutRef.current); loadTimeoutRef.current = null; }
              setReaderReady(true);
              setLoadTimedOut(false);
              diagnostic('pagination settled');
              setLoadMs((current) => current ?? Math.round(performance.now() - startedAtRef.current));
              setStatus(validPosition ? 'کتاب از موقعیت قبلی باز شد.' : `«${prototypeBook.title}» آمادهٔ مطالعه است.`);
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
  }, [prototypeBook, retryKey]);

  const updateSettings = (next: PrototypeReaderSettings) => {
    setSettings(next);
    if (storageKeys) writeJson(storageKeys.settings, next);
    readerRef.current?.settings.update({
      fontScale: next.fontScale,
      theme: next.theme,
      pageTurnMode: next.pageTurnMode,
      lineHeight: next.lineHeight,
      pageMarginTop: next.pageMargin,
      pageMarginRight: next.pageMargin,
      pageMarginBottom: next.pageMargin,
      pageMarginLeft: next.pageMargin,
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
      bookId: prototypeBook.bookId,
      epubVersion: prototypeBook.version,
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
      bookId: prototypeBook.bookId,
      epubVersion: prototypeBook.version,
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
  const pageLabel =
    pageInfo.page && pageInfo.totalPages
      ? `صفحهٔ ${pageInfo.page.toLocaleString('fa-IR')} از حدود ${pageInfo.totalPages.toLocaleString('fa-IR')}`
      : pageInfo.chapterPage && pageInfo.chapterPages
        ? `صفحهٔ ${pageInfo.chapterPage.toLocaleString('fa-IR')} از ${pageInfo.chapterPages.toLocaleString('fa-IR')} فصل`
        : 'صفحهٔ —';
  const chapterLabel = pageInfo.chapterTitle || manifest?.title || prototypeBook.title;

  return (
    <main dir="rtl" data-testid="epub-reader-fullscreen" className={`fixed inset-0 flex h-dvh flex-col overflow-hidden text-neutral-900 dark:text-neutral-100 ${settings.theme === "night" ? "bg-[#202124]" : settings.theme === "sepia" ? "bg-[#f3ead7] text-[#45382a]" : settings.theme === "publisher" ? "bg-[#f7f4ed] text-[#38332a]" : "bg-[#fffefa]"}`}>
      <header data-testid="reader-top-controls" className={`absolute inset-x-0 top-0 z-30 border-b border-neutral-200 bg-white/92 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur transition-all duration-200 dark:border-neutral-800 dark:bg-neutral-900/92 ${controlsVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none invisible -translate-y-[110%] opacity-0'}`}>
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-2 py-2 sm:px-4">
          <div className="min-w-0 flex-1">
            {/* Title stays on its own row on mobile so controls do not crush it. */}
            <div className="flex flex-nowrap items-center gap-1.5">
              <h1 className="truncate text-[13px] font-black sm:text-base">{manifest?.title || prototypeBook.title}</h1>
              {!embedded && <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">آزمایشی</span>}
            </div>
            <p role="status" className="mt-0.5 truncate text-[11px] text-neutral-500">
              {chapterLabel} · {pageLabel} · {progress.toLocaleString('fa-IR')}٪ · {status}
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
          <button type="button" onClick={() => onClose ? onClose() : (window.location.href = '/')} aria-label="بازگشت به دیباچه" title="بازگشت به دیباچه" className="rounded-xl bg-blue-600 p-2 text-white"><ArrowRight className="h-5 w-5" /></button>
          </div>
        </div>
      </header>

      <div className="absolute inset-0">
        {panel && (
          <section className="absolute inset-x-2 bottom-24 top-[calc(env(safe-area-inset-top)+4.75rem)] z-40 overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-4 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 sm:inset-x-auto sm:left-4 sm:w-[26rem]">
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
                    placeholder={`عبارت دقیق را بنویس؛ مثلاً ${prototypeBook.defaultSearch}`}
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
                <label className="text-sm font-bold">
                  فاصلهٔ خط‌ها: {settings.lineHeight.toLocaleString('fa-IR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                  <input
                    type="range"
                    min="1.6"
                    max="2.4"
                    step="0.1"
                    value={settings.lineHeight}
                    onChange={(event) => updateSettings({ ...settings, lineHeight: Number(event.target.value) })}
                    className="mt-2 w-full"
                  />
                </label>
                <label className="text-sm font-bold">
                  حاشیهٔ صفحه: {settings.pageMargin.toLocaleString('fa-IR')} پیکسل
                  <input
                    type="range"
                    min="8"
                    max="36"
                    step="4"
                    value={settings.pageMargin}
                    onChange={(event) => updateSettings({ ...settings, pageMargin: Number(event.target.value) })}
                    className="mt-2 w-full"
                  />
                </label>
              </div>
            )}

            {panel === 'settings' && (
              <p className="mt-4 rounded-2xl bg-blue-50 p-3 text-xs font-bold leading-6 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100">
                وسط صفحه را بزن تا کنترل‌ها پنهان یا آشکار شوند. لبهٔ چپ صفحهٔ بعد و لبهٔ راست صفحهٔ قبل است؛ سوایپ هم صفحه را ورق می‌زند.
              </p>
            )}

            {!embedded && panel === 'settings' && (
              <div className="mt-4 grid grid-cols-2 gap-2" aria-label="انتخاب کتاب آزمایشی">
                <a href="?page=epub-reader-prototype&book=atomic-habits" className={`rounded-xl px-3 py-2.5 text-center text-sm font-black ${prototypeBook.key === 'atomic-habits' ? 'bg-blue-600 text-white' : 'border border-neutral-300 dark:border-neutral-700'}`}>خلاصهٔ عادات اتمی</a>
                <a href="?page=epub-reader-prototype" className={`rounded-xl px-3 py-2.5 text-center text-sm font-black ${prototypeBook.key === 'sample' ? 'bg-blue-600 text-white' : 'border border-neutral-300 dark:border-neutral-700'}`}>کتاب نمونه</a>
              </div>
            )}

            {panel === 'settings' && (
              <details className="mt-4 rounded-2xl bg-neutral-50 p-3 text-xs leading-6 text-neutral-500 dark:bg-neutral-800">
                <summary className="cursor-pointer font-black text-neutral-700 dark:text-neutral-200">اطلاعات کتاب آزمایشی</summary>
                <p className="mt-2">دانلود EPUB خاموش است و دادهٔ مطالعه فعلاً فقط در همین مرورگر ذخیره می‌شود؛ اتصال به حساب و پایگاه داده در مرحلهٔ بعد است.</p>
                <p>کتاب: {prototypeBook.title} · نسخهٔ EPUB: {prototypeBook.version} · حجم فایل: {epubBytes ? `${epubBytes.toLocaleString('fa-IR')} بایت` : '—'} · آماده‌شدن: {loadMs === null ? '—' : `${loadMs.toLocaleString('fa-IR')} میلی‌ثانیه`}</p>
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
          <section className="absolute inset-x-2 bottom-24 z-40 max-h-[70dvh] overflow-y-auto rounded-3xl border border-amber-200 bg-amber-50 p-4 shadow-2xl dark:border-amber-900 dark:bg-amber-950 sm:inset-x-auto sm:left-4 sm:w-[26rem]">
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

        <section className={`absolute inset-0 overflow-hidden ${settings.theme === "night" ? "bg-[#202124]" : settings.theme === "sepia" ? "bg-[#f3ead7]" : settings.theme === "publisher" ? "bg-[#f7f4ed]" : "bg-[#fffefa]"}`}>
          {!manifest && !error && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-white/90 dark:bg-neutral-900/90">
              <div className="text-center">
                <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-blue-600" />
                <p className="mt-3 text-sm font-bold">در حال آماده‌کردن کتاب…</p>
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
            <>
            <div ref={surfaceRef} data-testid="reader-swipe-surface" className="absolute inset-0">
              <div ref={containerRef} data-testid="epub-reader" className="absolute inset-0 h-full w-full" />
            </div>
            <div ref={swipeEdgeRef} data-testid="reader-swipe-edge" aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 opacity-0 will-change-transform" />
            </>
          )}
          {loadTimedOut && !readerReady && !error && (
            <div className="absolute inset-x-3 bottom-24 z-20 rounded-3xl border border-amber-200 bg-amber-50/95 p-4 text-center shadow-2xl dark:border-amber-900 dark:bg-amber-950/95">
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

        {controlsVisible && readerReady && !panel && !pendingSelection && (
          <p data-testid="reader-gesture-hint" className="pointer-events-none absolute bottom-24 left-1/2 z-20 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-neutral-950/72 px-3 py-1.5 text-center text-[11px] font-bold text-white shadow-lg backdrop-blur">
            وسط صفحه: کنترل‌ها · لبهٔ چپ: بعد · لبهٔ راست: قبل · سوایپ کوتاه: ورق‌زدن
          </p>
        )}

        {!controlsVisible && (
          <p data-testid="reader-status-pill" className="pointer-events-none absolute bottom-3 left-1/2 z-20 w-max max-w-[92vw] -translate-x-1/2 truncate rounded-full bg-neutral-950/58 px-3 py-1 text-center text-[11px] font-bold text-white backdrop-blur">
            {chapterLabel} · {pageLabel} · {progress.toLocaleString('fa-IR')}٪
          </p>
        )}

        <nav data-testid="reader-bottom-controls" className={`absolute inset-x-0 bottom-0 z-30 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-neutral-200 bg-white/92 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur transition-all duration-200 dark:border-neutral-800 dark:bg-neutral-900/92 ${controlsVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none invisible translate-y-[110%] opacity-0'}`} aria-label="ورق‌زدن کتاب">
          <button type="button" onClick={() => readerRef.current?.navigation.turnRight()} className="inline-flex items-center justify-center gap-1 rounded-2xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-black dark:border-neutral-800 dark:bg-neutral-900">
            <ChevronRight className="h-5 w-5" /> قبل
          </button>
          <div className="min-w-0 text-center">
            <p className="max-w-36 truncate text-[11px] font-black text-neutral-700 dark:text-neutral-200">{chapterLabel}</p>
            <p className="mt-0.5 whitespace-nowrap text-[11px] font-bold text-neutral-500">{pageLabel} · {progress.toLocaleString('fa-IR')}٪</p>
            <button type="button" onClick={addBookmark} aria-label="نشانک سریع همین صفحه" title="نشانک سریع همین صفحه" className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-black text-blue-700 dark:bg-blue-950/60 dark:text-blue-200">
              <Bookmark className="h-3.5 w-3.5" /> نشانک
            </button>
          </div>
          <button type="button" onClick={() => readerRef.current?.navigation.turnLeft()} className="inline-flex items-center justify-center gap-1 rounded-2xl bg-blue-600 px-3 py-2.5 text-sm font-black text-white">
            بعد <ChevronLeft className="h-5 w-5" />
          </button>
        </nav>

        <div data-testid="reader-slim-progress" className="pointer-events-none absolute inset-x-0 bottom-0 z-40 h-[3px] bg-neutral-950/12" aria-hidden="true">
          <div className="absolute bottom-0 right-0 h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </main>
  );
}
