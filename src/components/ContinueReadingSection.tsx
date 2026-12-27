import React from 'react';
import { Book } from '../types';
import { BookOpen, ChevronLeft } from 'lucide-react';

interface Props {
  books: Book[];
  onOpenReader: (book: Book) => void;
  onSelectBook: (book: Book) => void;
  isDarkMode: boolean;
}

export const ContinueReadingSection: React.FC<Props> = ({ books, onOpenReader, onSelectBook, isDarkMode }) => {
  const inProgress = books
    .filter((b) => (b.progress || 0) > 0 && (b.progress || 0) < 0.98 && !b.isRead)
    .sort((a, b) => (b.progress || 0) - (a.progress || 0))
    .slice(0, 3);
  const nextUp = inProgress.length === 0 ? books.filter((b) => b.isWantToRead && !b.isRead).slice(0, 3) : [];
  const items = inProgress.length ? inProgress : nextUp;
  if (!items.length) return null;
  const isContinue = inProgress.length > 0;

  return (
    <section className="px-3 sm:px-4 pt-3" aria-label={isContinue ? 'ادامه مطالعه' : 'نوبت مطالعه'}>
      <div className="flex items-end justify-between px-1 mb-2.5">
        <div>
          <h2 className="font-black text-base sm:text-lg">{isContinue ? 'ادامه بده، نزدیکی 📖' : 'نوبت مطالعه‌ات 🎯'}</h2>
          <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isContinue ? 'از همان جایی که مانده بودی ادامه بده.' : 'کتاب‌هایی که برای خواندن نشان کرده‌ای.'}
          </p>
        </div>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {items.map((book) => {
          const pct = Math.round((book.progress || 0) * 100);
          return (
            <article key={book.id} className={`rounded-2xl border p-3 flex sm:flex-col gap-3 ${isDarkMode ? 'bg-neutral-800/90 border-neutral-700/70' : 'bg-white border-slate-200/80 shadow-xs'}`}>
              <button type="button" onClick={() => onSelectBook(book)} className="shrink-0 text-right">
                <img src={book.cover} alt={book.title} loading="lazy" referrerPolicy="no-referrer" className="w-16 h-24 sm:w-full sm:h-36 rounded-xl object-cover" />
              </button>
              <div className="min-w-0 flex-1 flex flex-col">
                <button type="button" onClick={() => onSelectBook(book)} className="text-right font-bold text-sm line-clamp-1 hover:text-blue-600">{book.title}</button>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 line-clamp-1 mt-0.5">{book.author} • {book.readTime}</p>
                {pct > 0 && (
                  <div className="mt-2.5">
                    <div className="flex justify-between text-[10px] text-neutral-500 mb-1"><span>خوانده‌ای</span><span className="font-bold text-blue-600 dark:text-blue-400">{pct}٪</span></div>
                    <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700 overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} /></div>
                  </div>
                )}
                <button type="button" onClick={() => onOpenReader(book)} className="mt-auto pt-3">
                  <span className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 transition active:scale-[0.98]">
                    <BookOpen className="w-3.5 h-3.5" />{pct > 0 ? 'ادامه مطالعه' : 'شروع مطالعه'}<ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
