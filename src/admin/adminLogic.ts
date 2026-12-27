import type { Book, Chapter } from '../types';

export type BookStatus = 'draft' | 'published';

export interface AdminBook extends Book {
  slug: string;
  status: BookStatus;
  coverPath?: string;
  sortOrder: number;
  updatedAt?: string;
}

export interface BookDraft {
  id: number | null;
  slug: string;
  title: string;
  author: string;
  originalTitle: string;
  category: string;
  tagsText: string;
  publishYear: number;
  summary: string;
  mainIdea: string;
  suitableFor: string;
  keyPointsText: string;
  practicalActionsText: string;
  accentColor: string;
  coverUrl: string;
  coverPath: string;
  status: BookStatus;
  isEditorChoice: boolean;
  isClassic: boolean;
  isNew: boolean;
  isBookOfDay: boolean;
  sortOrder: number;
  chapters: Chapter[];
}

export interface DbChapterRow {
  id?: number;
  chapter_number: number;
  title: string;
  content: string;
}

export interface DbBookRow {
  id: number;
  slug: string;
  title: string;
  author: string;
  original_title: string | null;
  category: string;
  tags: string[] | null;
  publish_year: number;
  summary: string;
  main_idea: string;
  suitable_for: string;
  key_points: unknown;
  practical_actions: unknown;
  accent_color: string;
  cover_url: string | null;
  cover_path: string | null;
  status: BookStatus;
  is_editor_choice: boolean;
  is_classic: boolean;
  is_new: boolean;
  is_book_of_day: boolean;
  sort_order: number;
  updated_at?: string;
  book_chapters?: DbChapterRow[];
}

const faDigits = (value: number) => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const cleanLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);
const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];

export const splitList = (text: string): string[] => [
  ...new Set(text.split(/[،,\n]/).map((item) => item.trim()).filter(Boolean)),
];

export const readTimeFor = (parts: Array<string | string[] | Chapter[]>): string => {
  let total = 0;
  for (const part of parts) {
    if (typeof part === 'string') total += words(part);
    else if (Array.isArray(part)) {
      for (const item of part) total += typeof item === 'string' ? words(item) : words(item.title) + words(item.content);
    }
  }
  return `${faDigits(Math.max(1, Math.round(total / 160)))} دقیقه`;
};

export const slugify = (value: string, fallback = 'book'): string => {
  const slug = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110)
    .replace(/-+$/g, '');
  return slug.length >= 2 ? slug : fallback;
};

export const uniqueSlug = (base: string, existing: string[], ownSlug = ''): string => {
  const clean = slugify(base);
  if (clean === ownSlug || !existing.includes(clean)) return clean;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${clean}-${i}`;
    if (candidate === ownSlug || !existing.includes(candidate)) return candidate;
  }
  return `${clean}-${Date.now()}`;
};

export const dbBookToBook = (row: DbBookRow): AdminBook => {
  const chapters = [...(row.book_chapters || [])]
    .sort((a, b) => a.chapter_number - b.chapter_number)
    .map((chapter) => ({
      id: chapter.chapter_number,
      title: chapter.title,
      content: chapter.content,
    }));
  const keyPoints = stringArray(row.key_points);
  const practicalActions = stringArray(row.practical_actions);
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    coverPath: row.cover_path || undefined,
    sortOrder: row.sort_order || 0,
    updatedAt: row.updated_at,
    title: row.title,
    author: row.author,
    originalTitle: row.original_title || undefined,
    cover: row.cover_url || '',
    accentColor: row.accent_color || '#2563eb',
    category: row.category,
    tags: row.tags || [],
    readTime: readTimeFor([row.summary, row.main_idea, row.suitable_for, keyPoints, practicalActions, chapters]),
    rating: 0,
    publishYear: row.publish_year || 0,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: false,
    isTrending: false,
    isEditorChoice: !!row.is_editor_choice,
    isClassic: !!row.is_classic,
    isNew: !!row.is_new,
    isBookOfDay: !!row.is_book_of_day,
    price: 0,
    progress: 0,
    summary: row.summary || '',
    mainIdea: row.main_idea || '',
    suitableFor: row.suitable_for || '',
    keyPoints,
    practicalActions,
    chapters,
    reviews: [],
  };
};

export const emptyDraft = (sortOrder = 0): BookDraft => ({
  id: null,
  slug: '',
  title: '',
  author: '',
  originalTitle: '',
  category: 'خودسازی',
  tagsText: '',
  publishYear: new Date().getFullYear(),
  summary: '',
  mainIdea: '',
  suitableFor: '',
  keyPointsText: '',
  practicalActionsText: '',
  accentColor: '#2563eb',
  coverUrl: '',
  coverPath: '',
  status: 'draft',
  isEditorChoice: false,
  isClassic: false,
  isNew: true,
  isBookOfDay: false,
  sortOrder,
  chapters: [{ id: 1, title: 'بخش اول', content: '' }],
});

export const bookToDraft = (book: Book & Partial<AdminBook>): BookDraft => ({
  id: book.id,
  slug: book.slug || slugify(book.originalTitle || book.title, `book-${book.id}`),
  title: book.title,
  author: book.author,
  originalTitle: book.originalTitle || '',
  category: book.category,
  tagsText: (book.tags || []).join('، '),
  publishYear: book.publishYear || 0,
  summary: book.summary || '',
  mainIdea: book.mainIdea || '',
  suitableFor: book.suitableFor || '',
  keyPointsText: (book.keyPoints || []).join('\n'),
  practicalActionsText: (book.practicalActions || []).join('\n'),
  accentColor: book.accentColor || '#2563eb',
  coverUrl: book.cover || '',
  coverPath: book.coverPath || '',
  status: book.status || 'published',
  isEditorChoice: !!book.isEditorChoice,
  isClassic: !!book.isClassic,
  isNew: !!book.isNew,
  isBookOfDay: !!book.isBookOfDay,
  sortOrder: book.sortOrder ?? book.id,
  chapters: (book.chapters?.length ? book.chapters : [{ id: 1, title: 'بخش اول', content: '' }])
    .map((chapter, index) => ({ id: index + 1, title: chapter.title, content: chapter.content })),
});

export const draftToPreviewBook = (draft: BookDraft): AdminBook => {
  const keyPoints = cleanLines(draft.keyPointsText);
  const practicalActions = cleanLines(draft.practicalActionsText);
  return {
    id: draft.id || 999999,
    slug: draft.slug || slugify(draft.originalTitle || draft.title),
    status: draft.status,
    coverPath: draft.coverPath || undefined,
    sortOrder: draft.sortOrder,
    title: draft.title || 'عنوان کتاب',
    author: draft.author || 'نویسنده',
    originalTitle: draft.originalTitle || undefined,
    cover: draft.coverUrl,
    accentColor: draft.accentColor,
    category: draft.category || 'بدون دسته',
    tags: splitList(draft.tagsText),
    readTime: readTimeFor([draft.summary, draft.mainIdea, draft.suitableFor, keyPoints, practicalActions, draft.chapters]),
    rating: 0,
    publishYear: draft.publishYear,
    isFavorite: false,
    isRead: false,
    isPurchased: true,
    isDownloaded: false,
    isWantToRead: false,
    isTrending: false,
    isEditorChoice: draft.isEditorChoice,
    isClassic: draft.isClassic,
    isNew: draft.isNew,
    isBookOfDay: draft.isBookOfDay,
    price: 0,
    progress: 0,
    summary: draft.summary,
    mainIdea: draft.mainIdea,
    suitableFor: draft.suitableFor,
    keyPoints,
    practicalActions,
    chapters: draft.chapters,
    reviews: [],
  };
};

export const validateDraft = (draft: BookDraft, publish = draft.status === 'published'): string[] => {
  const errors: string[] = [];
  if (!draft.title.trim()) errors.push('نام کتاب را بنویس.');
  if (!draft.author.trim()) errors.push('نام نویسنده را بنویس.');
  if (!draft.category.trim()) errors.push('دسته کتاب را مشخص کن.');
  if (!/^[a-z0-9][a-z0-9-]{1,120}$/.test(draft.slug)) errors.push('نشانی انگلیسی کتاب فقط باید حرف کوچک، عدد و خط تیره داشته باشد.');
  if (!/^#[0-9a-fA-F]{6}$/.test(draft.accentColor)) errors.push('رنگ جلد معتبر نیست.');
  if (!Number.isInteger(draft.publishYear) || draft.publishYear < -3000 || draft.publishYear > 2100) {
    errors.push('سال انتشار معتبر نیست.');
  }
  if (!draft.chapters.length) errors.push('دست‌کم یک بخش برای کتاب لازم است.');
  draft.chapters.forEach((chapter, index) => {
    if (!chapter.title.trim()) errors.push(`عنوان بخش ${index + 1} خالی است.`);
    if (publish && chapter.content.trim().length < 80) errors.push(`متن بخش ${index + 1} برای انتشار خیلی کوتاه است.`);
  });
  if (publish) {
    if (draft.summary.trim().length < 30) errors.push('خلاصه کوتاه کتاب برای انتشار کامل نیست.');
    if (draft.mainIdea.trim().length < 30) errors.push('ایده اصلی کتاب را کامل‌تر بنویس.');
    if (draft.suitableFor.trim().length < 15) errors.push('بخش «برای چه کسی مناسب است» را بنویس.');
    if (cleanLines(draft.keyPointsText).length < 3) errors.push('دست‌کم ۳ نکته کلیدی بنویس.');
    if (cleanLines(draft.practicalActionsText).length < 2) errors.push('دست‌کم ۲ اقدام عملی بنویس.');
  }
  return [...new Set(errors)];
};

export const draftToRpc = (draft: BookDraft) => ({
  p_book: {
    id: draft.id,
    slug: draft.slug,
    title: draft.title.trim(),
    author: draft.author.trim(),
    original_title: draft.originalTitle.trim(),
    category: draft.category.trim(),
    tags: splitList(draft.tagsText),
    publish_year: draft.publishYear,
    summary: draft.summary.trim(),
    main_idea: draft.mainIdea.trim(),
    suitable_for: draft.suitableFor.trim(),
    key_points: cleanLines(draft.keyPointsText),
    practical_actions: cleanLines(draft.practicalActionsText),
    accent_color: draft.accentColor,
    cover_url: draft.coverUrl.trim(),
    cover_path: draft.coverPath.trim(),
    status: draft.status,
    is_editor_choice: draft.isEditorChoice,
    is_classic: draft.isClassic,
    is_new: draft.isNew,
    is_book_of_day: draft.isBookOfDay,
    sort_order: draft.sortOrder,
  },
  p_chapters: draft.chapters.map((chapter) => ({
    title: chapter.title.trim(),
    content: chapter.content.trim(),
  })),
});

export const missingImportBooks = (fallback: Book[], existingIds: Iterable<number>): Book[] => {
  const existing = new Set(existingIds);
  return fallback.filter((book) => !existing.has(book.id));
};


const sqlLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/**
 * Exact one-time admin seed for the account that is already signed in.
 * Matching by user_id (not only email) removes the old YOUR-EMAIL step and
 * makes a zero-row result diagnostic: the SQL was run in another project,
 * or this auth user does not exist there.
 */
export const adminActivationSql = (user: { id: string; email?: string }): string => {
  const email = (user.email || '').trim().toLowerCase();
  return [
    'insert into public.admin_users (user_id, email)',
    'select id, email',
    'from auth.users',
    `where id = ${sqlLiteral(user.id)}::uuid`,
    ...(email ? [`  and lower(email) = lower(${sqlLiteral(email)})`] : []),
    'on conflict (user_id) do update set email = excluded.email',
    'returning user_id, email;',
  ].join('\n');
};
