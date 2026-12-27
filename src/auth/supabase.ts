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

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

interface JwtPayload {
  sub?: string;
  email?: string;
  exp?: number;
  iss?: string;
  ref?: string;
  aud?: string | string[];
  role?: string;
}

const decodeJwtPayload = (token: string): JwtPayload | null => {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch { return null; }
};

/**
 * A stored session is only trusted when its JWT was issued by the Supabase
 * project this build is configured for. This prevents an old session from a
 * different project (or an edited localStorage value) from making the UI
 * look logged in while auth.users in the current project has no such user.
 * The server still validates the token before sync/admin work.
 */
export const sessionMatchesConfig = (session: AuthSession, config: SupabaseConfig): boolean => {
  const payload = decodeJwtPayload(session.accessToken);
  if (!payload?.sub || payload.sub !== session.user.id) return false;
  const projectRef = new URL(config.url).hostname.split('.')[0];
  const issuerMatches = payload.iss === `${config.url}/auth/v1`;
  const refMatches = payload.ref === projectRef;
  if (!issuerMatches && !refMatches) return false;
  if (payload.email && session.user.email
    && normalizeEmail(payload.email) !== normalizeEmail(session.user.email)) return false;
  return true;
};

export const loadSession = (config?: SupabaseConfig | null): AuthSession | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || !parsed?.refreshToken || !parsed?.user?.id) return null;
    if (config && !sessionMatchesConfig(parsed, config)) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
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
export const sessionFromUrlHash = (config?: SupabaseConfig | null): AuthSession | null => {
  if (typeof window === 'undefined' || !window.location.hash.includes('access_token=')) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;
  const payload = decodeJwtPayload(accessToken);
  if (!payload?.sub) return null;
  const session: AuthSession = {
    accessToken,
    refreshToken,
    expiresAt: payload.exp || Math.floor(Date.now() / 1000) + 3600,
    user: { id: payload.sub, email: payload.email },
  };
  return !config || sessionMatchesConfig(session, config) ? session : null;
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

export const isAuthError = (error: unknown): boolean => {
  const err = error as SupabaseRequestError;
  return err?.status === 401 || err?.status === 403
    || ['invalid_grant', 'invalid_token', 'session_not_found', 'user_not_found'].includes(err?.code || '')
    || /invalid.*(token|grant|session)|session.*(missing|not found|expired)|jwt expired/i.test(err?.message || '');
};

/** Ask GoTrue who this token belongs to; a localStorage value alone is not proof of login. */
export const validateSession = async (config: SupabaseConfig, session: AuthSession): Promise<AuthSession> => {
  if (!sessionMatchesConfig(session, config)) {
    const error = new Error('نشست ذخیره‌شده مربوط به این پروژه نیست.') as SupabaseRequestError;
    error.status = 401;
    error.code = 'invalid_token';
    throw error;
  }
  const user = await supabaseRequest<{ id: string; email?: string }>(
    config,
    '/auth/v1/user',
    { method: 'GET' },
    session.accessToken,
  );
  if (!user?.id || user.id !== session.user.id) {
    const error = new Error('نشست کاربر در سرور پیدا نشد.') as SupabaseRequestError;
    error.status = 401;
    error.code = 'session_not_found';
    throw error;
  }
  return { ...session, user: { id: user.id, email: user.email || session.user.email } };
};

const redirectQuery = (): string => `?redirect_to=${encodeURIComponent(window.location.origin)}`;

export const signUp = async (config: SupabaseConfig, email: string, password: string): Promise<AuthSession | 'confirm-email'> => {
  const data = await supabaseRequest<AuthResponse>(config, `/auth/v1/signup${redirectQuery()}`, {
    method: 'POST',
    body: JSON.stringify({ email: normalizeEmail(email), password }),
  });
  return data.access_token ? toSession(data) : 'confirm-email';
};

export const signInWithPassword = async (config: SupabaseConfig, email: string, password: string): Promise<AuthSession> =>
  toSession(await supabaseRequest<AuthResponse>(config, '/auth/v1/token?grant_type=password', {
    method: 'POST', body: JSON.stringify({ email: normalizeEmail(email), password }),
  }));

export const sendMagicLink = async (config: SupabaseConfig, email: string): Promise<void> => {
  await supabaseRequest(config, `/auth/v1/otp${redirectQuery()}`, {
    method: 'POST',
    body: JSON.stringify({ email: normalizeEmail(email), create_user: true }),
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
