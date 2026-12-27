import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteRemoteData, fetchRemoteSnapshot, isAuthError, loadPendingSnapshot, loadSession,
  pushRemoteSnapshot, refreshSession, savePendingSnapshot, saveSession, sendMagicLink,
  sessionFromUrlHash, signInWithPassword, signOut, signUp, supabaseConfig,
  validateSession, type AuthSession,
} from './supabase';
import { mergeSnapshots, snapshotHash, type DibachehSyncSnapshot } from './syncLogic';

export type SyncStatus = 'disabled' | 'guest' | 'checking' | 'manual' | 'syncing' | 'synced' | 'error';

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
  refreshAccountSession: () => Promise<AuthSession>;
}

interface Options {
  getSnapshot: () => DibachehSyncSnapshot;
  applySnapshot: (snapshot: DibachehSyncSnapshot) => void;
}

interface SyncOptions {
  initial?: boolean;
  force?: boolean;
}

export const useAccountSync = ({ getSnapshot, applySnapshot }: Options): AccountSync => {
  // One stable config object; sync itself is manual-only below.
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
  const runSyncRef = useRef<(options?: SyncOptions) => Promise<void>>(async () => {});

  const clearInvalidSession = useCallback((text: string) => {
    validatedTokenRef.current = '';
    saveSession(null);
    sessionRef.current = null;
    setSession(null);
    setStatus('guest');
    setMessage(text);
  }, []);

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

  const runSync = useCallback(async ({ initial = false, force = false }: SyncOptions = {}) => {
    if (!config || !sessionRef.current || syncingRef.current) return;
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
      lastHashRef.current = snapshotHash(merged);
      setLastSyncedAt(new Date().toISOString());
      setStatus('synced');
      setMessage('همگام‌سازی دستی انجام شد؛ تا وقتی دوباره دکمه را نزنی، خودکار تکرار نمی‌شود.');
    } catch (error) {
      savePendingSnapshot(getRef.current());
      if (isAuthError(error)) {
        clearInvalidSession('نشست قبلی معتبر نبود و پاک شد؛ اطلاعات این مرورگر سر جایش است. دوباره با ایمیلت وارد شو.');
        return;
      }
      setStatus('error');
      setMessage(navigator.onLine
        ? `همگام‌سازی دستی نشد: ${error instanceof Error ? error.message : 'خطای نامشخص'} اطلاعاتت در همین مرورگر امن است و تلاش خودکار انجام نمی‌شود.`
        : 'آفلاینی؛ اطلاعاتت در همین مرورگر امن است. وقتی اینترنت وصل شد، خودت دکمه همگام‌سازی را بزن.');
    } finally {
      syncingRef.current = false;
    }
  }, [clearInvalidSession, config, ensureFresh]);
  runSyncRef.current = runSync;

  // Magic-link return + validate any stored session before calling it login.
  // IMPORTANT: no snapshot sync on mount. Sync is manual-only for now; the
  // previous data-change effect could re-trigger itself after applySnapshot
  // changed local state, producing a visible ~2 second sync loop.
  useEffect(() => {
    if (!config) return;
    let cancelled = false;
    const fromHash = sessionFromUrlHash(config);
    if (fromHash) {
      saveSession(fromHash); setSession(fromHash); sessionRef.current = fromHash;
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    const stored = sessionRef.current;
    if (!stored) {
      setStatus('guest');
      return;
    }
    setStatus('checking');
    void ensureFresh(stored)
      .then(() => {
        if (cancelled) return;
        setStatus('manual');
        setMessage('همگام‌سازی خودکار خاموش است؛ فقط وقتی دکمه «همگام‌سازی» را بزنی انجام می‌شود.');
      })
      .catch((error) => {
        if (cancelled) return;
        if (isAuthError(error)) {
          clearInvalidSession('نشست قبلی معتبر نبود و پاک شد؛ اطلاعات این مرورگر سر جایش است. دوباره با ایمیلت وارد شو.');
        } else {
          setStatus('manual');
          setMessage('حسابت در این مرورگر هست؛ بررسی سرور کامل نشد و همگام‌سازی خودکار هم خاموش است.');
        }
      });
    return () => { cancelled = true; };
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const adopt = async (next: AuthSession) => {
    if (!config) return;
    const validated = await validateSession(config, next);
    validatedTokenRef.current = validated.accessToken;
    saveSession(validated); setSession(validated); sessionRef.current = validated;
    setStatus('manual');
    setMessage('وارد شدی. همگام‌سازی خودکار خاموش است؛ برای انتقال اطلاعات، دکمه «همگام‌سازی» را بزن.');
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
    // Used by admin recheck: rotate/validate the session against the server
    // instead of trusting the copy already held by this browser tab.
    refreshAccountSession: async () => {
      if (!config || !sessionRef.current) throw new Error('برای بررسی مدیریت اول وارد حساب شو.');
      try {
        const refreshed = await refreshSession(config, sessionRef.current);
        const validated = await validateSession(config, refreshed);
        validatedTokenRef.current = validated.accessToken;
        saveSession(validated); setSession(validated); sessionRef.current = validated;
        setStatus('manual');
        return validated;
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
