import { describe, expect, test } from 'bun:test';
import {
  adminActivationSql,
  bookToDraft,
  dbBookToBook,
  draftToPreviewBook,
  draftToRpc,
  emptyDraft,
  missingImportBooks,
  slugify,
  uniqueSlug,
  validateDraft,
  type DbBookRow,
} from './adminLogic';
import { initialBooks } from '../data/sampleBooks';

describe('admin book logic', () => {
  test('database rows map to stable app books with ordered chapters', () => {
    const row: DbBookRow = {
      id: 12,
      slug: 'psychology-of-money',
      title: 'روان‌شناسی پول',
      author: 'مورگان هاوزل',
      original_title: 'The Psychology of Money',
      category: 'مالی',
      tags: ['پول'],
      publish_year: 2020,
      summary: 'خلاصه',
      main_idea: 'ایده اصلی',
      suitable_for: 'برای همه',
      key_points: ['نکته یک', 'نکته دو'],
      practical_actions: ['اقدام یک'],
      accent_color: '#15803d',
      cover_url: 'https://example.supabase.co/storage/v1/object/public/book-covers/12/a.jpg',
      cover_path: '12/a.jpg',
      status: 'published',
      is_editor_choice: true,
      is_classic: false,
      is_new: true,
      is_book_of_day: false,
      sort_order: 12,
      book_chapters: [
        { chapter_number: 2, title: 'بخش دوم', content: 'متن دوم' },
        { chapter_number: 1, title: 'بخش اول', content: 'متن اول' },
      ],
    };
    const book = dbBookToBook(row);
    expect(book.id).toBe(12);
    expect(book.chapters?.map((chapter) => chapter.id)).toEqual([1, 2]);
    expect(book.cover).toContain('/book-covers/');
    expect(book.isPurchased).toBe(true);
    expect(book.price).toBe(0);
  });

  test('draft validation separates incomplete drafts from publishable books', () => {
    const draft = emptyDraft();
    draft.title = 'کتاب تازه';
    draft.author = 'نویسنده';
    draft.slug = 'new-book';
    expect(validateDraft(draft, false)).toEqual([]);
    expect(validateDraft(draft, true).length).toBeGreaterThan(3);

    const complete = bookToDraft(initialBooks[0]);
    expect(validateDraft(complete, true)).toEqual([]);
    expect(draftToPreviewBook(complete).chapters).toHaveLength(6);
  });

  test('slug and RPC payload are safe and stable', () => {
    expect(slugify('The Psychology of Money!')).toBe('the-psychology-of-money');
    expect(uniqueSlug('book', ['book', 'book-2'])).toBe('book-3');
    const draft = bookToDraft(initialBooks[11]);
    const payload = draftToRpc(draft);
    expect(payload.p_book.id).toBe(12);
    expect(payload.p_book.status).toBe('published');
    expect(payload.p_chapters).toHaveLength(6);
  });

  test('admin activation SQL is prefilled for the signed-in account', () => {
    const sql = adminActivationSql({ id: '11111111-2222-3333-4444-555555555555', email: " BehzadMi63@Gmail.com " });
    expect(sql).toContain("where id = '11111111-2222-3333-4444-555555555555'::uuid");
    expect(sql).toContain("lower(email) = lower('behzadmi63@gmail.com')");
    expect(sql).toContain('returning user_id, email;');
    expect(sql).not.toContain('YOUR-EMAIL');
  });

  test('fallback import only selects missing stable IDs', () => {
    const missing = missingImportBooks(initialBooks, [1, 2, 3, 20]);
    expect(missing).toHaveLength(16);
    expect(missing.map((book) => book.id)).not.toContain(1);
    expect(missing.map((book) => book.id)).not.toContain(20);
  });
});
