import React from 'react';
import { Book } from '../types';
import { BookOpen, ChevronLeft } from 'lucide-react';
import { BookCover } from './BookCover';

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
    <section className="px-4 sm:px-6 pt-5" aria-label={isContinue ? 'ادامه مطالعه' : 'نوبت مطالعه'}>
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="font-black text-lg sm:text-xl leading-8">{isContinue ? 'ادامه بده، نزدیکی 📖' : 'نوبت مطالعه‌ات 🎯'}</h2>
          <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400 mt-1">
            {isContinue ? 'از همان جایی که مانده بودی ادامه بده.' : 'کتاب‌هایی که برای خواندن نشان کرده‌ای.'}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {items.map((book) => {
          const pct = Math.round((book.progress || 0) * 100);
          return (
            <article key={book.id} className={`rounded-[1.5rem] border p-4 flex sm:flex-col gap-4 ${isDarkMode ? 'bg-neutral-800/90 border-neutral-700/70' : 'bg-white border-slate-200/80 shadow-xs'}`}>
              <button type="button" onClick={() => onSelectBook(book)} className="shrink-0 text-right">
                <BookCover book={book} className="w-16 aspect-[2/3] sm:w-full sm:aspect-[16/10] rounded-[1rem] shadow-[0_12px_24px_rgba(15,23,42,0.16)]" />
              </button>
              <div className="min-w-0 flex-1 flex flex-col">
                <button type="button" onClick={() => onSelectBook(book)} className="text-right font-extrabold text-sm leading-6 line-clamp-2 hover:text-blue-600">{book.title}</button>
                <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400 line-clamp-1 mt-1">{book.author} • {book.readTime}</p>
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
