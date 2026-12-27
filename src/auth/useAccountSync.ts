import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteRemoteData, fetchRemoteSnapshot, isAuthError, loadPendingSnapshot, loadSession,
  pushRemoteSnapshot, refreshSession, savePendingSnapshot, saveSession, sendMagicLink,
  sessionFromUrlHash, signInWithPassword, signOut, signUp, supabaseConfig,
  validateSession, type AuthSession,
} from './supabase';
import { mergeSnapshots, snapshotHash, syncRetryDelayMs, type DibachehSyncSnapshot } from './syncLogic';

export type SyncStatus = 'disabled' | 'guest' | 'checking' | 'syncing' | 'synced' | 'offline-pending' | 'error';

export interface AccountSync {
  enabled: boolean;
  session: AuthSession | null;
  status: SyncStatus;
  message: string;
  lastSyncedAt: string | null;
  signUp: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  magicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  deleteCloudData: () => Promise<void>;
  getFreshSession: () => Promise<AuthSession>;
}

interface Options {
  getSnapshot: () => DibachehSyncSnapshot;
  applySnapshot: (snapshot: DibachehSyncSnapshot) => void;
  /** Changes whenever local user data changes; triggers debounced push. */
  dataVersion: string;
}

interface SyncOptions {
  initial?: boolean;
  force?: boolean;
}

export const useAccountSync = ({ getSnapshot, applySnapshot, dataVersion }: Options): AccountSync => {
  // One stable config object. Recreating it on every render used to recreate
  // runSync, retrigger the debounce effect after every status render, and —
  // after any sync error — retry forever about every 1.5 seconds.
  const config = useMemo(() => supabaseConfig(), []);
  const [session, setSession] = useState<AuthSession | null>(() => (config ? loadSession(config) : null));
  const [status, setStatus] = useState<SyncStatus>(config ? (session ? 'checking' : 'guest') : 'disabled');
  const [message, setMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const getRef = useRef(getSnapshot); getRef.current = getSnapshot;
  const applyRef = useRef(applySnapshot); applyRef.current = applySnapshot;
  const sessionRef = useRef(session); sessionRef.current = session;
  const lastHashRef = useRef('');
  const syncingRef = useRef(false);
  const validatedTokenRef = useRef('');
  const failureCountRef = useRef(0);
  const nextRetryAtRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const runSyncRef = useRef<(options?: SyncOptions) => Promise<void>>(async () => {});

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }, []);

  const clearInvalidSession = useCallback((text: string) => {
    clearRetryTimer();
    failureCountRef.current = 0;
    nextRetryAtRef.current = 0;
    validatedTokenRef.current = '';
    saveSession(null);
    sessionRef.current = null;
    setSession(null);
    setStatus('guest');
    setMessage(text);
  }, [clearRetryTimer]);

  const ensureFresh = useCallback(async (current: AuthSession): Promise<AuthSession> => {
    if (!config) return current;
    let active = current;
    if (active.expiresAt <= Math.floor(Date.now() / 1000) + 60) {
      active = await refreshSession(config, active);
      saveSession(active); setSession(active); sessionRef.current = active;
    }
    if (validatedTokenRef.current !== active.accessToken) {
      active = await validateSession(config, active);
      validatedTokenRef.current = active.accessToken;
      if (active.user.email !== current.user.email) {
        saveSession(active); setSession(active); sessionRef.current = active;
      }
    }
    return active;
  }, [config]);

  const scheduleRetry = useCallback((delayMs: number) => {
    clearRetryTimer();
    nextRetryAtRef.current = Date.now() + delayMs;
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      nextRetryAtRef.current = 0;
      void runSyncRef.current();
    }, delayMs);
  }, [clearRetryTimer]);

  const runSync = useCallback(async ({ initial = false, force = false }: SyncOptions = {}) => {
    if (!config || !sessionRef.current || syncingRef.current) return;
    if (!force && Date.now() < nextRetryAtRef.current) return;
    syncingRef.current = true;
    setStatus(initial ? 'checking' : 'syncing');
    try {
      const active = await ensureFresh(sessionRef.current);
      const local = loadPendingSnapshot() || getRef.current();
      const remote = await fetchRemoteSnapshot(config, active);
      const merged = mergeSnapshots(local, remote);
      if (snapshotHash(merged) !== snapshotHash(getRef.current())) applyRef.current(merged);
      await pushRemoteSnapshot(config, active, merged);
      savePendingSnapshot(null);
      clearRetryTimer();
      failureCountRef.current = 0;
      nextRetryAtRef.current = 0;
      lastHashRef.current = snapshotHash(merged);
      setLastSyncedAt(new Date().toISOString());
      setStatus('synced');
      setMessage(initial ? 'حسابت وصل شد و اطلاعات این مرورگر با ابر یکی شد.' : 'همه‌چیز همگام است.');
    } catch (error) {
      savePendingSnapshot(getRef.current());
      if (isAuthError(error)) {
        clearInvalidSession('نشست قبلی معتبر نبود و پاک شد؛ اطلاعات این مرورگر سر جایش است. دوباره با ایمیلت وارد شو.');
        return;
      }
      failureCountRef.current += 1;
      const delayMs = syncRetryDelayMs(failureCountRef.current);
      scheduleRetry(delayMs);
      const retryText = delayMs < 60_000
        ? `${Math.round(delayMs / 1000).toLocaleString('fa-IR')} ثانیه دیگر`
        : `${Math.round(delayMs / 60_000).toLocaleString('fa-IR')} دقیقه دیگر`;
      setStatus(navigator.onLine ? 'error' : 'offline-pending');
      setMessage(navigator.onLine
        ? `همگام‌سازی نشد: ${error instanceof Error ? error.message : 'خطای نامشخص'} اطلاعاتت در همین مرورگر امن است؛ تلاش بعدی ${retryText} است، نه پشت سر هم.`
        : `آفلاینی؛ تغییراتت در صف ماند و تلاش بعدی ${retryText} است.`);
    } finally {
      syncingRef.current = false;
    }
  }, [clearInvalidSession, clearRetryTimer, config, ensureFresh, scheduleRetry]);
  runSyncRef.current = runSync;

  // Magic-link return + validate any stored session before calling it login.
  useEffect(() => {
    if (!config) return;
    const fromHash = sessionFromUrlHash(config);
    if (fromHash) {
      saveSession(fromHash); setSession(fromHash); sessionRef.current = fromHash;
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    if (sessionRef.current) void runSyncRef.current({ initial: true, force: true });
    else setStatus('guest');
    return clearRetryTimer;
    // Run once on mount; runSync itself is stable and read through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  // Debounced push only when user data actually changes. Status/message
  // renders and a new config object must not retrigger this effect.
  useEffect(() => {
    if (!config || !session) return;
    if (snapshotHash(getRef.current()) === lastHashRef.current) return;
    if (Date.now() < nextRetryAtRef.current) return;
    savePendingSnapshot(getRef.current());
    const timer = window.setTimeout(() => { void runSyncRef.current(); }, 1500);
    return () => window.clearTimeout(timer);
  }, [config, session?.user.id, dataVersion]);

  useEffect(() => {
    const onOnline = () => {
      if (!loadPendingSnapshot()) return;
      failureCountRef.current = 0;
      nextRetryAtRef.current = 0;
      clearRetryTimer();
      void runSyncRef.current({ force: true });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [clearRetryTimer]);

  const adopt = async (next: AuthSession) => {
    if (!config) return;
    const validated = await validateSession(config, next);
    validatedTokenRef.current = validated.accessToken;
    failureCountRef.current = 0;
    nextRetryAtRef.current = 0;
    clearRetryTimer();
    saveSession(validated); setSession(validated); sessionRef.current = validated;
    await runSyncRef.current({ initial: true, force: true });
  };

  return {
    enabled: !!config,
    session,
    status,
    message,
    lastSyncedAt,
    signUp: async (email, password) => {
      if (!config) return;
      const result = await signUp(config, email, password);
      if (result === 'confirm-email') setMessage('ثبت‌نام انجام شد؛ ایمیلت را باز کن و لینک تأیید را بزن، بعد برگرد و وارد شو.');
      else await adopt(result);
    },
    signIn: async (email, password) => { if (config) await adopt(await signInWithPassword(config, email, password)); },
    magicLink: async (email) => {
      if (!config) return;
      await sendMagicLink(config, email);
      setMessage('لینک ورود به ایمیلت فرستاده شد؛ رویش بزن تا وارد شوی.');
    },
    signOut: async () => {
      if (config && sessionRef.current) await signOut(config, sessionRef.current);
      clearRetryTimer();
      failureCountRef.current = 0;
      nextRetryAtRef.current = 0;
      validatedTokenRef.current = '';
      saveSession(null); setSession(null); sessionRef.current = null;
      setStatus('guest'); setMessage('از حساب بیرون آمدی؛ اطلاعاتت در همین مرورگر می‌ماند.');
    },
    syncNow: () => runSyncRef.current({ force: true }),
    getFreshSession: async () => {
      if (!config || !sessionRef.current) throw new Error('برای این کار اول وارد حساب شو.');
      try {
        return await ensureFresh(sessionRef.current);
      } catch (error) {
        if (isAuthError(error)) {
          clearInvalidSession('نشست قبلی معتبر نبود و پاک شد؛ دوباره با ایمیلت وارد شو.');
        }
        throw error;
      }
    },
    deleteCloudData: async () => {
      if (!config || !sessionRef.current) return;
      const active = await ensureFresh(sessionRef.current);
      await deleteRemoteData(config, active);
      savePendingSnapshot(null);
      setMessage('داده همگام‌شده‌ات از ابر پاک شد؛ نسخه این مرورگر دست‌نخورده ماند. حذف کامل خود حساب در مرحله بعد اضافه می‌شود.');
    },
  };
};
