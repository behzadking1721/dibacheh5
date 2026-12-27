import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteRemoteData, fetchRemoteSnapshot, loadPendingSnapshot, loadSession, pushRemoteSnapshot,
  refreshSession, savePendingSnapshot, saveSession, sendMagicLink, sessionFromUrlHash,
  signInWithPassword, signOut, signUp, supabaseConfig, type AuthSession,
} from './supabase';
import { mergeSnapshots, snapshotHash, type DibachehSyncSnapshot } from './syncLogic';

export type SyncStatus = 'disabled' | 'guest' | 'syncing' | 'synced' | 'offline-pending' | 'error';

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

export const useAccountSync = ({ getSnapshot, applySnapshot, dataVersion }: Options): AccountSync => {
  const config = supabaseConfig();
  const [session, setSession] = useState<AuthSession | null>(() => (config ? loadSession() : null));
  const [status, setStatus] = useState<SyncStatus>(config ? 'guest' : 'disabled');
  const [message, setMessage] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const getRef = useRef(getSnapshot); getRef.current = getSnapshot;
  const applyRef = useRef(applySnapshot); applyRef.current = applySnapshot;
  const sessionRef = useRef(session); sessionRef.current = session;
  const lastHashRef = useRef('');
  const syncingRef = useRef(false);

  const ensureFresh = useCallback(async (current: AuthSession): Promise<AuthSession> => {
    if (!config) return current;
    if (current.expiresAt > Math.floor(Date.now() / 1000) + 60) return current;
    const fresh = await refreshSession(config, current);
    saveSession(fresh); setSession(fresh); sessionRef.current = fresh;
    return fresh;
  }, [config]);

  const runSync = useCallback(async (initial = false) => {
    if (!config || !sessionRef.current || syncingRef.current) return;
    syncingRef.current = true;
    setStatus('syncing');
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
      setMessage(initial ? 'حسابت وصل شد و اطلاعات این مرورگر با ابر یکی شد.' : 'همه‌چیز همگام است.');
    } catch (error) {
      savePendingSnapshot(getRef.current());
      setStatus(navigator.onLine ? 'error' : 'offline-pending');
      setMessage(navigator.onLine
        ? `همگام‌سازی نشد: ${error instanceof Error ? error.message : 'خطای نامشخص'} اطلاعاتت در همین مرورگر امن است و دوباره تلاش می‌شود.`
        : 'آفلاینی؛ تغییراتت در صف ماند و با وصل‌شدن اینترنت ارسال می‌شود.');
    } finally {
      syncingRef.current = false;
    }
  }, [config, ensureFresh]);

  // Magic-link return + first sync.
  useEffect(() => {
    if (!config) return;
    const fromHash = sessionFromUrlHash();
    if (fromHash) {
      saveSession(fromHash); setSession(fromHash); sessionRef.current = fromHash;
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    if (sessionRef.current) void runSync(true);
    else setStatus('guest');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced push on local changes + retry when back online.
  useEffect(() => {
    if (!config || !session) return;
    if (snapshotHash(getRef.current()) === lastHashRef.current) return;
    savePendingSnapshot(getRef.current());
    const timer = window.setTimeout(() => { void runSync(); }, 1500);
    return () => window.clearTimeout(timer);
  }, [config, session, dataVersion, runSync]);

  useEffect(() => {
    const onOnline = () => { if (loadPendingSnapshot()) void runSync(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [runSync]);

  const adopt = async (next: AuthSession) => {
    saveSession(next); setSession(next); sessionRef.current = next;
    await runSync(true);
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
      saveSession(null); setSession(null); sessionRef.current = null;
      setStatus('guest'); setMessage('از حساب بیرون آمدی؛ اطلاعاتت در همین مرورگر می‌ماند.');
    },
    syncNow: () => runSync(),
    getFreshSession: async () => {
      if (!config || !sessionRef.current) throw new Error('برای این کار اول وارد حساب شو.');
      return ensureFresh(sessionRef.current);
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
