import { isSyncSnapshot, type DibachehSyncSnapshot } from './syncLogic';

export interface SupabaseConfig { url: string; anonKey: string }
export interface AuthUser { id: string; email?: string }
export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch seconds
  user: AuthUser;
}

const SESSION_KEY = 'dibacheh_auth_session';
const PENDING_KEY = 'dibacheh_sync_pending';

export const supabaseConfig = (): SupabaseConfig | null => {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const url = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = env.VITE_SUPABASE_ANON_KEY || '';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || anonKey.length < 20) return null;
  return { url, anonKey };
};

export const loadSession = (): AuthSession | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.accessToken && parsed?.refreshToken && parsed?.user?.id ? parsed : null;
  } catch { return null; }
};

export const saveSession = (session: AuthSession | null) => {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* storage unavailable */ }
};

export const savePendingSnapshot = (snapshot: DibachehSyncSnapshot | null) => {
  try {
    if (snapshot) localStorage.setItem(PENDING_KEY, JSON.stringify(snapshot));
    else localStorage.removeItem(PENDING_KEY);
  } catch { /* storage unavailable */ }
};

export const loadPendingSnapshot = (): DibachehSyncSnapshot | null => {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isSyncSnapshot(parsed) ? parsed : null;
  } catch { return null; }
};

/** Parse magic-link tokens Supabase puts in the URL hash after email login. */
export const sessionFromUrlHash = (): AuthSession | null => {
  if (typeof window === 'undefined' || !window.location.hash.includes('access_token=')) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;
  try {
    const payload = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: string; email?: string; exp?: number };
    if (!payload.sub) return null;
    return {
      accessToken,
      refreshToken,
      expiresAt: payload.exp || Math.floor(Date.now() / 1000) + 3600,
      user: { id: payload.sub, email: payload.email },
    };
  } catch { return null; }
};

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  expires_in?: number;
  user?: { id: string; email?: string };
  msg?: string;
  message?: string;
  error_description?: string;
}

const toSession = (data: AuthResponse): AuthSession => {
  if (!data.access_token || !data.refresh_token || !data.user?.id) {
    throw new Error(data.msg || data.message || data.error_description || 'ورود کامل نشد.');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    user: { id: data.user.id, email: data.user.email },
  };
};

export interface SupabaseRequestError extends Error { status?: number; code?: string }

export const supabaseRequest = async <T>(config: SupabaseConfig, path: string, init: RequestInit, accessToken?: string): Promise<T> => {
  const response = await fetch(`${config.url}${path}`, {
    ...init,
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${accessToken || config.anonKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  let data = {} as T & AuthResponse & { code?: string; details?: string; hint?: string };
  try { data = text ? JSON.parse(text) as typeof data : data; } catch { /* non-JSON error body */ }
  if (!response.ok) {
    const error = new Error(data.msg || data.message || data.error_description || data.details || data.hint || `خطای سرور (${response.status})`) as SupabaseRequestError;
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
};

export const signUp = async (config: SupabaseConfig, email: string, password: string): Promise<AuthSession | 'confirm-email'> => {
  const data = await supabaseRequest<AuthResponse>(config, '/auth/v1/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_redirect_to: window.location.origin }),
  });
  return data.access_token ? toSession(data) : 'confirm-email';
};

export const signInWithPassword = async (config: SupabaseConfig, email: string, password: string): Promise<AuthSession> =>
  toSession(await supabaseRequest<AuthResponse>(config, '/auth/v1/token?grant_type=password', {
    method: 'POST', body: JSON.stringify({ email, password }),
  }));

export const sendMagicLink = async (config: SupabaseConfig, email: string): Promise<void> => {
  await supabaseRequest(config, '/auth/v1/otp', {
    method: 'POST',
    body: JSON.stringify({ email, create_user: true, email_redirect_to: window.location.origin }),
  });
};

export const refreshSession = async (config: SupabaseConfig, session: AuthSession): Promise<AuthSession> =>
  toSession(await supabaseRequest<AuthResponse>(config, '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', body: JSON.stringify({ refresh_token: session.refreshToken }),
  }));

export const signOut = async (config: SupabaseConfig, session: AuthSession): Promise<void> => {
  try {
    await supabaseRequest(config, '/auth/v1/logout', { method: 'POST', body: '{}' }, session.accessToken);
  } catch { /* local sign-out still proceeds */ }
};

export const fetchRemoteSnapshot = async (config: SupabaseConfig, session: AuthSession): Promise<DibachehSyncSnapshot | null> => {
  const rows = await supabaseRequest<Array<{ payload: unknown }>>(
    config,
    `/rest/v1/user_state?user_id=eq.${encodeURIComponent(session.user.id)}&select=payload`,
    { method: 'GET' },
    session.accessToken,
  );
  const payload = rows[0]?.payload;
  return isSyncSnapshot(payload) ? payload : null;
};

export const pushRemoteSnapshot = async (config: SupabaseConfig, session: AuthSession, snapshot: DibachehSyncSnapshot): Promise<void> => {
  await supabaseRequest(config, '/rest/v1/user_state?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: session.user.id,
      payload: snapshot,
      schema_version: snapshot.version,
      updated_at: snapshot.updatedAt,
    }),
  }, session.accessToken);
};

/** Deletes synced data rows. Full auth-user deletion needs a server-side function (next slice). */
export const deleteRemoteData = async (config: SupabaseConfig, session: AuthSession): Promise<void> => {
  await supabaseRequest(config, '/rest/v1/rpc/delete_my_dibacheh_data', {
    method: 'POST', body: '{}',
  }, session.accessToken);
};
