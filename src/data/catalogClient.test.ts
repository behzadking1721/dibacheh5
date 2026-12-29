import { describe, expect, test } from 'bun:test';
import { createCatalogDataClient, type CatalogRequest, type BookDetail } from './catalogClient';

const detailRow = {
  id: 7,
  slug: 'deep-work',
  title: 'کار عمیق',
  author: 'کال نیوپورت',
  original_title: 'Deep Work',
  category: 'کسب‌وکار',
  tags: ['تمرکز'],
  publish_year: 2016,
  summary: 'خلاصه کتاب',
  main_idea: 'ایده اصلی',
  suitable_for: 'برای علاقه‌مندان',
  key_points: ['نکته اول'],
  practical_actions: ['اقدام اول'],
  accent_color: '#123456',
  cover_url: 'https://example.test/cover.webp',
  is_editor_choice: true,
  is_classic: false,
  is_new: true,
  is_book_of_day: false,
  sort_order: 7,
};

describe('catalog data client contract', () => {
  test('search maps the lightweight RPC projection and preserves cursor metadata', async () => {
    const calls: Array<{ path: string; init: { method: string; body?: string } }> = [];
    const request: CatalogRequest = async <T>(path, init) => {
      calls.push({ path, init });
      return {
        items: [{
          id: 7, title: 'کار عمیق', author: 'کال نیوپورت', category: 'کسب‌وکار',
          tags: ['تمرکز'], summary_excerpt: 'خلاصه کوتاه', original_title: 'Deep Work',
        }],
        next_cursor: 'cursor-next',
        has_more: true,
        query: 'کار عمیق',
      } as T;
    };
    const client = createCatalogDataClient(request);
    const page = await client.search('کار عمیق', 24, null);

    expect(page.items).toEqual([{
      id: 7, title: 'کار عمیق', author: 'کال نیوپورت', category: 'کسب‌وکار',
      tags: ['تمرکز'], summaryExcerpt: 'خلاصه کوتاه', originalTitle: 'Deep Work',
    }]);
    expect(page.nextCursor).toBe('cursor-next');
    expect(page.hasMore).toBe(true);
    expect(calls[0].path).toBe('/rest/v1/rpc/search_books');
    expect(JSON.parse(calls[0].init.body || '{}')).toEqual({ p_query: 'کار عمیق', p_limit: 24, p_cursor: null });
    // Search hits are explicitly not promoted to full BookListItem records.
    expect('coverUrl' in page.items[0]).toBe(false);
  });

  test('search rejects unsafe limits, oversized input and malformed RPC payloads', async () => {
    const request: CatalogRequest = async <T>() => ({ items: [], has_more: false } as T);
    const client = createCatalogDataClient(request);
    await expect(client.search('x', 0)).rejects.toThrow('بین ۱ تا ۵۰');
    await expect(client.search('x'.repeat(201))).rejects.toThrow('۲۰۰ نویسه');
    const badClient = createCatalogDataClient(async <T>() => ({ items: 'not-an-array', has_more: false } as T));
    await expect(badClient.search('عبارت')).rejects.toThrow('ساختار پاسخ جست‌وجو');

    const badTagsClient = createCatalogDataClient(async <T>() => ({
      items: [{ id: 7, title: 'کار عمیق', author: 'نویسنده', category: 'کسب‌وکار', tags: ['معتبر', false] }],
      has_more: false,
    } as T));
    await expect(badTagsClient.search('کار عمیق')).rejects.toThrow('tags');
  });

  test('detail loads book metadata and chapter titles only, sorted by chapter number', async () => {
    const calls: string[] = [];
    const request: CatalogRequest = async <T>(path) => {
      calls.push(path);
      if (path.includes('/books?')) return [detailRow] as T;
      return [
        { id: 2, chapter_number: 2, title: 'بخش دوم' },
        { id: 1, chapter_number: 1, title: 'بخش اول' },
      ] as T;
    };
    const client = createCatalogDataClient(request);
    const detail: BookDetail | null = await client.getDetail(7);

    expect(detail?.id).toBe(7);
    expect(detail?.chapters.map((chapter) => chapter.chapterNumber)).toEqual([1, 2]);
    expect(detail?.chapters[0]).toEqual({ id: 1, chapterNumber: 1, title: 'بخش اول' });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('/books?');
    expect(calls[1]).toContain('/book_chapters?');
    expect(calls.some((path) => path.includes('content'))).toBe(false);
    expect(detail && 'content' in detail.chapters[0]).toBe(false);
  });

  // Keep the API mapper aligned with the SQL CHECK constraint on publish_year.
  test('detail accepts database-supported zero and historical publication years', async () => {
    for (const year of [0, -3000]) {
      const request: CatalogRequest = async <T>(path) =>
        (path.includes('/books?') ? [{ ...detailRow, publish_year: year }] : []) as T;
      const client = createCatalogDataClient(request);
      await expect(client.getDetail(7)).resolves.toMatchObject({ publishYear: year });
    }
  });

  test('detail rejects publication years outside the database constraint', async () => {
    for (const year of [-3001, 2101]) {
      const request: CatalogRequest = async <T>(path) =>
        (path.includes('/books?') ? [{ ...detailRow, publish_year: year }] : []) as T;
      const client = createCatalogDataClient(request);
      await expect(client.getDetail(7)).rejects.toThrow('publish_year');
    }
  });

  test('detail returns null for missing or unpublished books without requesting chapters', async () => {
    const calls: string[] = [];
    const request: CatalogRequest = async <T>(path) => {
      calls.push(path);
      return (path.includes('/books?') ? [] : []) as T;
    };
    const client = createCatalogDataClient(request);
    await expect(client.getDetail(999)).resolves.toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('/books?');
  });

  test('detail rejects malformed tags, key points and practical actions', async () => {
    const invalidFields = [
      { field: 'tags', value: ['تمرکز', 7] },
      { field: 'key_points', value: { text: 'not an array' } },
      { field: 'practical_actions', value: ['اقدام اول', null] },
    ] as const;

    for (const invalid of invalidFields) {
      const row = { ...detailRow, [invalid.field]: invalid.value };
      const request: CatalogRequest = async <T>(path) =>
        (path.includes('/books?') ? [row] : []) as T;
      const client = createCatalogDataClient(request);
      await expect(client.getDetail(7)).rejects.toThrow(invalid.field);
    }
  });

  test('chapter content is fetched separately and only for the requested chapter', async () => {
    let requestedPath = '';
    const request: CatalogRequest = async <T>(path) => {
      requestedPath = path;
      return [{ book_id: 7, chapter_number: 2, title: 'بخش دوم', content: 'متن کامل فصل دوم' }] as T;
    };
    const client = createCatalogDataClient(request);
    const chapter = await client.getChapter(7, 2);
    expect(chapter).toEqual({ bookId: 7, chapterNumber: 2, title: 'بخش دوم', content: 'متن کامل فصل دوم' });
    expect(requestedPath).toContain('book_id=eq.7');
    expect(requestedPath).toContain('chapter_number=eq.2');
    expect(requestedPath).toContain('books.status=eq.published');
    expect(requestedPath).toContain('limit=2');
  });

  test('invalid identifiers are rejected before making a request', async () => {
    let called = false;
    const request: CatalogRequest = async <T>() => { called = true; return [] as T; };
    const client = createCatalogDataClient(request);
    await expect(client.getDetail(0)).rejects.toThrow('شناسه کتاب معتبر نیست');
    await expect(client.getChapter(7, 0)).rejects.toThrow('شماره فصل معتبر نیست');
    expect(called).toBe(false);
  });

  test('detail rejects malformed chapter metadata before sorting or mapping', async () => {
    const invalidChapters = [
      [{ id: 'bad-id', chapter_number: 1, title: 'بخش اول' }],
      [{ id: 1, chapter_number: 0, title: 'شماره نامعتبر' }],
      [{ id: 1, chapter_number: 1.5, title: 'شماره اعشاری' }],
      [{ id: 1, chapter_number: 1, title: null }],
    ];

    for (const chapters of invalidChapters) {
      const request: CatalogRequest = async <T>(path) =>
        (path.includes('/books?') ? [detailRow] : chapters) as T;
      const client = createCatalogDataClient(request);
      await expect(client.getDetail(7)).rejects.toThrow();
    }
  });

  test('chapter content rejects non-array and malformed response payloads', async () => {
    const malformedResponses: unknown[] = [
      { book_id: 7, chapter_number: 2, title: 'بخش دوم', content: 'متن' },
      [{ book_id: 7, chapter_number: 2, title: 'بخش دوم' }],
      [{ book_id: 7, chapter_number: 2, title: null, content: 'متن' }],
      [{ book_id: 7, chapter_number: 2, title: 'بخش دوم', content: null }],
      [
        { book_id: 7, chapter_number: 2, title: 'بخش دوم', content: 'متن' },
        { book_id: 7, chapter_number: 2, title: 'بخش دوم', content: 'متن تکراری' },
      ],
    ];

    for (const response of malformedResponses) {
      const client = createCatalogDataClient(async <T>() => response as T);
      await expect(client.getChapter(7, 2)).rejects.toThrow();
    }
  });

  test('chapter content rejects a row that does not match the requested book and chapter', async () => {
    const mismatchedRows = [
      { book_id: 8, chapter_number: 2, title: 'بخش دوم', content: 'متن' },
      { book_id: 7, chapter_number: 3, title: 'بخش سوم', content: 'متن' },
    ];

    for (const row of mismatchedRows) {
      const client = createCatalogDataClient(async <T>() => [row] as T);
      await expect(client.getChapter(7, 2)).rejects.toThrow();
    }
  });

  test('search rejects non-positive, fractional and unsafe book identifiers', async () => {
    for (const id of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const client = createCatalogDataClient(async <T>() => ({
        items: [{ id, title: 'کار عمیق', author: 'نویسنده', category: 'کسب‌وکار', tags: [], summary_excerpt: '' }],
        has_more: false,
      } as T));
      await expect(client.search('کار عمیق')).rejects.toThrow('id');
    }
  });

  test('detail rejects malformed identity, nullable strings and boolean fields', async () => {
    const invalidRows = [
      { ...detailRow, id: 7.5 },
      { ...detailRow, original_title: 42 },
      { ...detailRow, cover_url: { url: 'not-a-string' } },
      { ...detailRow, accent_color: 123 },
      { ...detailRow, is_classic: 'false' },
    ];

    for (const row of invalidRows) {
      const client = createCatalogDataClient(async <T>(path) =>
        (path.includes('/books?') ? [row] : []) as T);
      await expect(client.getDetail(7)).rejects.toThrow();
    }
  });
  test('search rejects malformed optional text fields instead of silently dropping them', async () => {
    for (const invalid of [
      { original_title: 42, summary_excerpt: 'خلاصه' },
      { original_title: null, summary_excerpt: { text: 'خلاصه' } },
    ]) {
      const client = createCatalogDataClient(async <T>() => ({
        items: [{ id: 7, title: 'کار عمیق', author: 'نویسنده', category: 'کسب‌وکار', tags: [], ...invalid }],
        has_more: false,
      } as T));
      await expect(client.search('کار عمیق')).rejects.toThrow();
    }
  });
});
