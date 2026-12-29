import type { SupabaseConfig } from '../auth/supabase';

export interface CatalogRequestInit {
  method: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}

export type CatalogRequest = <T>(path: string, init: CatalogRequestInit) => Promise<T>;

export interface SearchBookHit {
  id: number;
  title: string;
  author: string;
  category: string;
  tags: string[];
  summaryExcerpt: string;
  originalTitle?: string;
}

export interface SearchPage {
  items: SearchBookHit[];
  nextCursor: string | null;
  hasMore: boolean;
  query: string;
}

/** Full card contract. Personal state remains local and is merged by stable book id. */
export interface BookListItem {
  id: number;
  slug: string;
  title: string;
  author: string;
  category: string;
  tags: string[];
  coverUrl: string;
  accentColor: string;
  isEditorChoice: boolean;
  isClassic: boolean;
  isNew: boolean;
  isBookOfDay: boolean;
  publishYear: number;
  summaryExcerpt: string;
  chapterCount: number;
  readTimeMinutes: number;
  sortOrder: number;
}

export interface BookChapterMetadata {
  id: number;
  chapterNumber: number;
  title: string;
}

export interface BookDetail {
  id: number;
  slug: string;
  title: string;
  author: string;
  originalTitle?: string;
  category: string;
  tags: string[];
  publishYear: number;
  summary: string;
  mainIdea: string;
  suitableFor: string;
  keyPoints: string[];
  practicalActions: string[];
  coverUrl: string;
  accentColor: string;
  isEditorChoice: boolean;
  isClassic: boolean;
  isNew: boolean;
  isBookOfDay: boolean;
  sortOrder: number;
  chapters: BookChapterMetadata[];
}

export interface BookChapterContent {
  bookId: number;
  chapterNumber: number;
  title: string;
  content: string;
}

interface SearchRpcItem {
  id: number;
  title: string;
  author: string;
  category: string;
  tags?: unknown;
  summary_excerpt?: string;
  original_title?: string | null;
}

interface SearchRpcResponse {
  items?: unknown;
  next_cursor?: string | null;
  has_more?: boolean;
  query?: string;
}


const requiredStringArray = (value: unknown, field: string): string[] => {
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === 'string')) {
    throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field} باید آرایه‌ای از متن‌ها باشد.`);
  }
  return value;
};

const requiredString = (value: unknown, field: string): string => {
  if (typeof value !== 'string') throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field}`);
  return value;
};

const requiredNumber = (value: unknown, field: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field}`);
  return value;
};

const requiredInteger = (value: unknown, field: string): number => {
  const number = requiredNumber(value, field);
  if (!Number.isSafeInteger(number)) {
    throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field} باید عدد صحیح باشد.`);
  }
  return number;
};

const requiredPositiveInteger = (value: unknown, field: string): number => {
  const number = requiredInteger(value, field);
  if (number < 1) {
    throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field} باید عدد صحیح مثبت باشد.`);
  }
  return number;
};

const requiredBookYear = (value: unknown): number => {
  const year = requiredInteger(value, 'publish_year');
  if (year < -3000 || year > 2100) {
    throw new Error('پاسخ کاتالوگ معتبر نیست: publish_year خارج از بازه مجاز است.');
  }
  return year;
};

const requiredBoolean = (value: unknown, field: string): boolean => {
  if (typeof value !== 'boolean') throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field} باید boolean باشد.`);
  return value;
};

const nullableString = (value: unknown, field: string): string | null => {
  if (value !== null && typeof value !== 'string') {
    throw new Error(`پاسخ کاتالوگ معتبر نیست: ${field} باید متن یا null باشد.`);
  }
  return value as string | null;
};

const mapChapterMetadata = (value: unknown): BookChapterMetadata => {
  if (!value || typeof value !== 'object') {
    throw new Error('فراداده فصل معتبر نیست.');
  }
  const row = value as Record<string, unknown>;
  return {
    id: requiredPositiveInteger(row.id, 'chapter.id'),
    chapterNumber: requiredPositiveInteger(row.chapter_number, 'chapter_number'),
    title: requiredString(row.title, 'chapter.title'),
  };
};

const mapSearchHit = (value: unknown): SearchBookHit => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('نتیجه جست‌وجو معتبر نیست.');
  const row = value as SearchRpcItem;
  const originalTitle = row.original_title == null ? undefined : requiredString(row.original_title, 'original_title');
  return {
    id: requiredPositiveInteger(row.id, 'id'),
    title: requiredString(row.title, 'title'),
    author: requiredString(row.author, 'author'),
    category: requiredString(row.category, 'category'),
    tags: requiredStringArray(row.tags, 'tags'),
    summaryExcerpt: requiredString(row.summary_excerpt, 'summary_excerpt'),
    ...(originalTitle ? { originalTitle } : {}),
  };
};

const mapDetail = (value: unknown, chapters: BookChapterMetadata[]): BookDetail => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('پاسخ اطلاعات کتاب معتبر نیست.');
  }
  const row = value as Record<string, unknown>;
  const originalTitle = nullableString(row.original_title, 'original_title');
  const coverUrl = nullableString(row.cover_url, 'cover_url');

  return {
    id: requiredPositiveInteger(row.id, 'id'),
    slug: requiredString(row.slug, 'slug'),
    title: requiredString(row.title, 'title'),
    author: requiredString(row.author, 'author'),
    ...(originalTitle ? { originalTitle } : {}),
    category: requiredString(row.category, 'category'),
    tags: requiredStringArray(row.tags, 'tags'),
    publishYear: requiredBookYear(row.publish_year),
    summary: requiredString(row.summary, 'summary'),
    mainIdea: requiredString(row.main_idea, 'main_idea'),
    suitableFor: requiredString(row.suitable_for, 'suitable_for'),
    keyPoints: requiredStringArray(row.key_points, 'key_points'),
    practicalActions: requiredStringArray(row.practical_actions, 'practical_actions'),
    coverUrl: coverUrl ?? '',
    accentColor: requiredString(row.accent_color, 'accent_color'),
    isEditorChoice: requiredBoolean(row.is_editor_choice, 'is_editor_choice'),
    isClassic: requiredBoolean(row.is_classic, 'is_classic'),
    isNew: requiredBoolean(row.is_new, 'is_new'),
    isBookOfDay: requiredBoolean(row.is_book_of_day, 'is_book_of_day'),
    sortOrder: requiredInteger(row.sort_order, 'sort_order'),
    chapters: [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber),
  };
};

/**
 * Data-only client. It is intentionally not wired into App.tsx yet.
 * The search RPC must be deployed to the configured PostgREST schema before use.
 */
export const createCatalogDataClient = (request: CatalogRequest) => ({
  async search(query: string, limit = 24, cursor: string | null = null): Promise<SearchPage> {
    if (typeof query !== 'string' || query.length > 200) throw new Error('عبارت جست‌وجو نباید بیشتر از ۲۰۰ نویسه باشد.');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('تعداد نتایج باید بین ۱ تا ۵۰ باشد.');
    if (cursor !== null && (typeof cursor !== 'string' || cursor.length > 4096)) throw new Error('نشانگر صفحه‌بندی معتبر نیست.');

    const response = await request<SearchRpcResponse>('/rest/v1/rpc/search_books', {
      method: 'POST',
      body: JSON.stringify({ p_query: query, p_limit: limit, p_cursor: cursor }),
    });
    if (!response || !Array.isArray(response.items) || typeof response.has_more !== 'boolean') {
      throw new Error('ساختار پاسخ جست‌وجو با قرارداد دیباچه سازگار نیست.');
    }
    if (response.next_cursor !== null && response.next_cursor !== undefined && typeof response.next_cursor !== 'string') {
      throw new Error('نشانگر صفحه بعد معتبر نیست.');
    }
    return {
      items: response.items.map(mapSearchHit),
      nextCursor: response.next_cursor || null,
      hasMore: response.has_more,
      query: response.query === undefined ? query : requiredString(response.query, 'query'),
    };
  },

  async getDetail(bookId: number): Promise<BookDetail | null> {
    if (!Number.isSafeInteger(bookId) || bookId < 1) throw new Error('شناسه کتاب معتبر نیست.');
    const filter = encodeURIComponent(String(bookId));
    const books = await request<unknown>(
      `/rest/v1/books?select=id,slug,title,author,original_title,category,tags,publish_year,summary,main_idea,suitable_for,key_points,practical_actions,accent_color,cover_url,is_editor_choice,is_classic,is_new,is_book_of_day,sort_order&id=eq.${filter}&status=eq.published&limit=1`,
      { method: 'GET' },
    );
    if (!Array.isArray(books)) throw new Error('پاسخ اطلاعات کتاب معتبر نیست.');
    if (books.length > 1) throw new Error('پاسخ اطلاعات کتاب بیش از یک نتیجه دارد.');
    if (!books.length) return null;

    // Do not request chapter metadata until the published book is confirmed.
    const chapters = await request<unknown>(
      `/rest/v1/book_chapters?select=id,chapter_number,title&book_id=eq.${filter}&order=chapter_number.asc`,
      { method: 'GET' },
    );
    if (!Array.isArray(chapters)) throw new Error('فراداده فصل‌های کتاب معتبر نیست.');
    const chapterMetadata = chapters.map(mapChapterMetadata);
    return mapDetail(books[0], chapterMetadata);
  },

  async getChapter(bookId: number, chapterNumber: number): Promise<BookChapterContent | null> {
    if (!Number.isSafeInteger(bookId) || bookId < 1 || !Number.isSafeInteger(chapterNumber) || chapterNumber < 1) {
      throw new Error('شناسه کتاب یا شماره فصل معتبر نیست.');
    }
    const book = encodeURIComponent(String(bookId));
    const chapter = encodeURIComponent(String(chapterNumber));
    const rows = await request<unknown>(
      `/rest/v1/book_chapters?select=book_id,chapter_number,title,content,books!inner(status)&book_id=eq.${book}&chapter_number=eq.${chapter}&books.status=eq.published&limit=2`,
      { method: 'GET' },
    );
    if (!Array.isArray(rows)) throw new Error('پاسخ محتوای فصل معتبر نیست.');
    if (rows.length > 1) throw new Error('پاسخ محتوای فصل بیش از یک نتیجه دارد.');
    const value = rows[0];
    if (!value) return null;
    if (typeof value !== 'object') throw new Error('ساختار محتوای فصل معتبر نیست.');
    const row = value as Record<string, unknown>;
    const returnedBookId = requiredPositiveInteger(row.book_id, 'book_id');
    const returnedChapterNumber = requiredPositiveInteger(row.chapter_number, 'chapter_number');
    if (returnedBookId !== bookId || returnedChapterNumber !== chapterNumber) {
      throw new Error('پاسخ فصل با شناسه کتاب یا شماره فصل درخواستی مطابقت ندارد.');
    }
    return {
      bookId: returnedBookId,
      chapterNumber: returnedChapterNumber,
      title: requiredString(row.title, 'title'),
      content: requiredString(row.content, 'content'),
    };
  },
});

/** Adapter for the existing authenticated/anonymous Supabase request helper. */
export const createSupabaseCatalogClient = (
  config: SupabaseConfig,
  supabaseRequest: <T>(config: SupabaseConfig, path: string, init: RequestInit) => Promise<T>,
) => createCatalogDataClient(<T>(path: string, init: CatalogRequestInit) =>
  supabaseRequest<T>(config, path, init));
