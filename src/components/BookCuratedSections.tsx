import React from 'react';
import { Book } from '../types';
import { Award, ChevronLeft, Crown, Flame, ListChecks, Sparkles, Bookmark, Target, Wallet } from 'lucide-react';
import { BookCover } from './BookCover';

interface Props {
  books: Book[];
  onSelectBook: (book: Book) => void;
  onOpenReader: (book: Book) => void;
  onToggleWantToRead: (id: number, e: React.MouseEvent) => void;
  onToggleFavorite: (id: number, e: React.MouseEvent) => void;
  onSelectCategory?: (category: string) => void;
  onSelectTag?: (tag: string) => void;
  isDarkMode: boolean;
}

interface RowConfig {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  icon: React.ReactNode;
  books: Book[];
  large?: boolean;
}

const unique = (books: Book[], limit = 10) => {
  const seen = new Set<number>();
  return books.filter((book) => {
    if (seen.has(book.id)) return false;
    seen.add(book.id);
    return true;
  }).slice(0, limit);
};

export const BookCuratedSections: React.FC<Props> = ({
  books,
  onSelectBook,
  onOpenReader,
  onToggleWantToRead,
  onSelectCategory,
  onSelectTag,
  isDarkMode,
}) => {
  const bookOfDay = books.find((book) => book.isBookOfDay);
  const rows: RowConfig[] = [
    {
      id: 'dibacheh-picks',
      title: 'پیشنهاد دیباچه',
      subtitle: 'چند انتخاب خوب برای شروع؛ کتاب امروز هم اینجاست',
      badge: 'انتخاب ما',
      badgeColor: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
      icon: <Flame className="w-4 h-4 text-rose-500 fill-rose-500" />,
      books: unique([
        ...(bookOfDay ? [bookOfDay] : []),
        ...books.filter((book) => book.isTrending),
        ...books.filter((book) => book.isEditorChoice),
      ]),
      large: true,
    },
    {
      id: 'new-releases',
      title: 'تازه‌ترین خلاصه‌ها',
      subtitle: 'تازه‌ترین خلاصه‌های اضافه‌شده به کتابخانه',
      badge: 'جدید',
      badgeColor: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20',
      icon: <Sparkles className="w-4 h-4 text-blue-500 fill-blue-500" />,
      books: unique(books.filter((book) => book.isNew)),
    },
    {
      id: 'classics',
      title: 'کلاسیک‌های ماندگار',
      subtitle: 'آثار مرجعی که هنوز خواندنشان می‌ارزد',
      badge: 'کلاسیک',
      badgeColor: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
      icon: <Crown className="w-4 h-4 text-emerald-500 fill-emerald-500" />,
      books: unique(books.filter((book) => book.isClassic)),
    },
    {
      id: 'focus',
      title: 'برای تمرکز عمیق‌تر',
      subtitle: 'کمتر حواس‌پرتی، بیشتر کار مهم',
      badge: 'مجموعه موضوعی',
      badgeColor: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20',
      icon: <Award className="w-4 h-4 text-indigo-500 fill-indigo-500" />,
      books: unique(books.filter((book) => (book.tags || []).some((tag) => ['تمرکز', 'بهره‌وری', 'عادت'].includes(tag)))),
    },
  ];

  const renderRow = (row: RowConfig) => {
    if (!row.books.length) return null;
    return (
      <section key={row.id} className="space-y-4" aria-label={row.title}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800">{row.icon}</div>
              <h3 className="font-black text-lg sm:text-xl leading-8 text-neutral-900 dark:text-neutral-100">{row.title}</h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${row.badgeColor}`}>{row.badge}</span>
            </div>
            <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400 mt-1">{row.subtitle}</p>
          </div>
          <span className="text-xs text-neutral-400 font-medium">{row.books.length} کتاب</span>
        </div>

        <div className="flex items-stretch gap-4 overflow-x-auto px-0.5 pb-3 pt-1 no-scrollbar scroll-smooth snap-x">
          {row.books.map((book) => (
            <article
              key={book.id}
              onClick={() => onSelectBook(book)}
              className={`group shrink-0 snap-start rounded-[1.6rem] p-3.5 border transition-all duration-200 cursor-pointer flex flex-col justify-between hover:shadow-lg active:scale-[0.98] ${
                row.large ? 'w-44 sm:w-52' : 'w-40 sm:w-48'
              } ${isDarkMode ? 'bg-neutral-800/80 border-neutral-700/60 hover:border-neutral-600' : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-2xs'}`}
            >
              <div>
                <div className={`relative aspect-[2/3] w-full rounded-[1.15rem] overflow-hidden shadow-[0_14px_28px_rgba(15,23,42,0.18)] ring-1 ring-black/5 mb-3.5 bg-neutral-200 dark:bg-neutral-700`}>
                  <BookCover book={book} className="w-full h-full transition-transform duration-300 group-hover:scale-105" />
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-black/60 text-white backdrop-blur-xs">{book.readTime}</span>
                    {book.isBookOfDay && <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black bg-amber-500 text-white shadow">امروز</span>}
                  </div>
                  <button
                    type="button"
                    aria-label={book.isWantToRead ? `حذف ${book.title} از باید بخوانم` : `افزودن ${book.title} به باید بخوانم`}
                    onClick={(e) => onToggleWantToRead(book.id, e)}
                    className={`absolute top-1.5 left-1.5 p-1.5 rounded-full backdrop-blur-md transition-transform active:scale-75 ${book.isWantToRead ? 'bg-amber-500 text-white shadow-sm' : 'bg-black/40 text-white/80 hover:text-white'}`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={book.isWantToRead ? 'currentColor' : 'none'} />
                  </button>
                  <span className="absolute bottom-1.5 right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-600/90 text-white backdrop-blur-xs">{book.category}</span>
                </div>
                <h4 className="font-extrabold text-sm leading-6 line-clamp-2 min-h-12 group-hover:text-blue-600 transition-colors text-neutral-900 dark:text-neutral-100">{book.title}</h4>
                <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400 line-clamp-1 mt-1">{book.author}</p>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-neutral-700/60 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-neutral-500 dark:text-neutral-400"><ListChecks className="w-3 h-3" />{book.chapters?.length || 1} بخش</span>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onOpenReader(book); }}
                  className="text-blue-600 dark:text-blue-400 font-bold flex items-center gap-0.5 hover:underline"
                >
                  {book.progress > 0 && !book.isRead ? 'ادامه' : 'شروع'}<ChevronLeft className="w-3 h-3" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-9 pb-2">
      {renderRow(rows[0])}

      <section aria-label="مجموعه‌های موضوعی" className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelectTag?.('عادت')}
          className="overflow-hidden rounded-[1.6rem] bg-gradient-to-l from-emerald-600 to-teal-500 p-5 text-right text-white shadow-sm transition hover:shadow-lg active:scale-[0.99]"
        >
          <Target className="mb-3 h-7 w-7" />
          <span className="block text-base font-black leading-7">عادت‌های کوچک، نتیجه‌های بزرگ</span>
          <span className="mt-1 block text-xs leading-6 text-emerald-50">از تغییرهای خیلی کوچک شروع کن؛ بدون فشار و بدون عجله.</span>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-black">دیدن مجموعه <ChevronLeft className="h-3.5 w-3.5" /></span>
        </button>
        <button
          type="button"
          onClick={() => onSelectCategory?.('مالی')}
          className="overflow-hidden rounded-[1.6rem] bg-gradient-to-l from-indigo-700 to-blue-500 p-5 text-right text-white shadow-sm transition hover:shadow-lg active:scale-[0.99]"
        >
          <Wallet className="mb-3 h-7 w-7" />
          <span className="block text-base font-black leading-7">پول و تصمیم‌های بهتر</span>
          <span className="mt-1 block text-xs leading-6 text-blue-50">رفتار مالی، انتخاب‌های روزمره و ساختن آینده‌ای آرام‌تر.</span>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-black">دیدن مجموعه <ChevronLeft className="h-3.5 w-3.5" /></span>
        </button>
      </section>

      {rows.slice(1).map(renderRow)}
    </div>
  );
};
