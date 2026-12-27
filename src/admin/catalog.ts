import {
  supabaseConfig,
  supabaseRequest,
  type AuthSession,
  type SupabaseConfig,
  type SupabaseRequestError,
} from '../auth/supabase';
import type { Book } from '../types';
import {
  bookToDraft,
  dbBookToBook,
  draftToRpc,
  missingImportBooks,
  type AdminBook,
  type BookDraft,
  type DbBookRow,
} from './adminLogic';

export type AdminAccess = 'disabled' | 'guest' | 'pending' | 'denied' | 'admin' | 'error';

export interface CatalogResult {
  initialized: boolean;
  books: AdminBook[];
}

const BOOK_SELECT = [
  'id', 'slug', 'title', 'author', 'original_title', 'category', 'tags',
  'publish_year', 'summary', 'main_idea', 'suitable_for', 'key_points',
  'practical_actions', 'accent_color', 'cover_url', 'cover_path', 'status',
  'is_editor_choice', 'is_classic', 'is_new', 'is_book_of_day', 'sort_order',
  'updated_at', 'book_chapters(id,chapter_number,title,content)',
].join(',');

const isMissingTable = (error: unknown): boolean => {
  const err = error as SupabaseRequestError;
  return err?.code === '42P01'
    || err?.code === 'PGRST205'
    || err?.code === 'PGRST202'
    || /relation .* does not exist|Could not find the table|Could not find the function/i.test(err?.message || '');
};

export const catalogConfig = (): SupabaseConfig | null => supabaseConfig();

export const supabaseProjectRef = (config: SupabaseConfig | null): string => {
  if (!config) return '';
  try { return new URL(config.url).hostname.split('.')[0] || ''; } catch { return ''; }
};

export interface CatalogDiagnostics {
  initialized: boolean;
  publishedBooks: number;
  chapters: number;
}

/** Public, read-only activation state shown in the admin diagnostics card. */
export const fetchCatalogDiagnostics = async (
  config: SupabaseConfig,
  session?: AuthSession | null,
): Promise<CatalogDiagnostics> => {
  const [meta, books, chapters] = await Promise.all([
    supabaseRequest<Array<{ initialized: boolean }>>(
      config,
      '/rest/v1/dibacheh_catalog_meta?id=eq.1&select=initialized',
      { method: 'GET' },
      session?.accessToken,
    ),
    supabaseRequest<Array<{ id: number }>>(
      config,
      '/rest/v1/books?select=id&status=eq.published',
      { method: 'GET' },
      session?.accessToken,
    ),
    supabaseRequest<Array<{ id: number }>>(
      config,
      '/rest/v1/book_chapters?select=id',
      { method: 'GET' },
      session?.accessToken,
    ),
  ]);
  return {
    initialized: !!meta[0]?.initialized,
    publishedBooks: books.length,
    chapters: chapters.length,
  };
};

/**
 * Public catalog read. Before the admin migration/import is activated this
 * returns initialized=false and the app keeps using the GitHub catalog.
 */
export const fetchDatabaseCatalog = async (
  config: SupabaseConfig,
  session?: AuthSession | null,
): Promise<CatalogResult> => {
  const meta = await supabaseRequest<Array<{ initialized: boolean }>>(
    config,
    '/rest/v1/dibacheh_catalog_meta?id=eq.1&select=initialized',
    { method: 'GET' },
    session?.accessToken,
  );
  const initialized = !!meta[0]?.initialized;
  if (!initialized) return { initialized: false, books: [] };

  const rows = await supabaseRequest<DbBookRow[]>(
    config,
    `/rest/v1/books?select=${encodeURIComponent(BOOK_SELECT)}&status=eq.published&order=sort_order.asc,id.asc`,
    { method: 'GET' },
    session?.accessToken,
  );
  return { initialized: true, books: rows.map(dbBookToBook) };
};

export const checkAdminAccess = async (
  config: SupabaseConfig | null,
  session: AuthSession | null,
): Promise<{ access: AdminAccess; message?: string }> => {
  if (!config) return { access: 'disabled', message: 'اتصال Supabase در این نسخه تنظیم نشده است.' };
  if (!session) return { access: 'guest' };
  try {
    const rows = await supabaseRequest<Array<{ user_id: string }>>(
      config,
      `/rest/v1/admin_users?user_id=eq.${encodeURIComponent(session.user.id)}&select=user_id`,
      { method: 'GET' },
      session.accessToken,
    );
    return { access: rows.length ? 'admin' : 'denied' };
  } catch (error) {
    if (isMissingTable(error)) return { access: 'pending' };
    return {
      access: 'error',
      message: error instanceof Error ? error.message : 'بررسی دسترسی مدیریت انجام نشد.',
    };
  }
};

export const fetchAdminBooks = async (
  config: SupabaseConfig,
  session: AuthSession,
): Promise<AdminBook[]> => {
  const rows = await supabaseRequest<DbBookRow[]>(
    config,
    `/rest/v1/books?select=${encodeURIComponent(BOOK_SELECT)}&order=sort_order.asc,id.asc`,
    { method: 'GET' },
    session.accessToken,
  );
  return rows.map(dbBookToBook);
};

export const saveAdminBook = async (
  config: SupabaseConfig,
  session: AuthSession,
  draft: BookDraft,
): Promise<number> => {
  const result = await supabaseRequest<number | Array<{ save_dibacheh_book: number }>>(
    config,
    '/rest/v1/rpc/save_dibacheh_book',
    { method: 'POST', body: JSON.stringify(draftToRpc(draft)) },
    session.accessToken,
  );
  const id = Array.isArray(result) ? result[0]?.save_dibacheh_book : result;
  if (!id) throw new Error('ذخیره کتاب کامل نشد؛ دوباره تلاش کن.');
  return Number(id);
};

export const deleteAdminBook = async (
  config: SupabaseConfig,
  session: AuthSession,
  bookId: number,
): Promise<void> => {
  await supabaseRequest(
    config,
    `/rest/v1/books?id=eq.${encodeURIComponent(String(bookId))}`,
    { method: 'DELETE', headers: { Prefer: 'return=minimal' } },
    session.accessToken,
  );
};

const markCatalogInitialized = async (config: SupabaseConfig, session: AuthSession): Promise<void> => {
  await supabaseRequest(
    config,
    '/rest/v1/dibacheh_catalog_meta?on_conflict=id',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id: 1, initialized: true, updated_at: new Date().toISOString() }),
    },
    session.accessToken,
  );
};

/**
 * Idempotent first import: existing database books are never overwritten.
 * Re-running only adds fallback books whose stable IDs are still missing.
 */
export const importFallbackBooks = async (
  config: SupabaseConfig,
  session: AuthSession,
  fallbackBooks: Book[],
): Promise<{ imported: number; skipped: number }> => {
  const existing = await fetchAdminBooks(config, session);
  const missing = missingImportBooks(fallbackBooks, existing.map((book) => book.id));
  for (const book of missing) {
    const draft = bookToDraft(book);
    draft.status = 'published';
    draft.sortOrder = book.id;
    await saveAdminBook(config, session, draft);
  }
  await markCatalogInitialized(config, session);
  return { imported: missing.length, skipped: fallbackBooks.length - missing.length };
};

export const uploadBookCover = async (
  config: SupabaseConfig,
  session: AuthSession,
  file: File,
  draft: BookDraft,
): Promise<{ path: string; url: string }> => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('جلد باید عکس JPG، PNG یا WebP باشد.');
  if (file.size > 5 * 1024 * 1024) throw new Error('حجم جلد نباید بیشتر از ۵ مگابایت باشد.');
  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const owner = draft.id ? String(draft.id) : draft.slug || 'new-book';
  const path = `${owner}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`;
  const response = await fetch(`${config.url}/storage/v1/object/book-covers/${path}`, {
    method: 'POST',
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': file.type,
      'x-upsert': 'true',
    },
    body: file,
  });
  if (!response.ok) {
    const text = await response.text();
    let message = `آپلود جلد انجام نشد (${response.status}).`;
    try {
      const data = JSON.parse(text) as { message?: string; error?: string };
      message = data.message || data.error || message;
    } catch { /* keep friendly message */ }
    throw new Error(message);
  }
  return {
    path,
    url: `${config.url}/storage/v1/object/public/book-covers/${path}`,
  };
};
