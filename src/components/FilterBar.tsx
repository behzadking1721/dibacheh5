import React, { useEffect, useRef, useState } from 'react';
import { Search, X, SlidersHorizontal, Clock, BookOpen, User, LayoutGrid, Tag } from 'lucide-react';
import type { CategoryOption, SearchSuggestion } from '../utils/bookLogic';
import { TabType, SortOption } from '../types';

interface FilterBarProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCommitSearch: (query: string) => void;
  recentSearches: string[];
  onSelectRecentSearch: (query: string) => void;
  onClearRecentSearches: () => void;
  onRemoveRecentSearch: (query: string) => void;
  suggestions: SearchSuggestion[];
  onSelectSuggestion: (suggestion: SearchSuggestion) => void;
  showFilterPanel: boolean;
  onToggleFilterPanel: () => void;
  maxReadMinutes: number;
  onMaxReadMinutesChange: (minutes: number) => void;
  yearFrom: number;
  onYearFromChange: (year: number) => void;
  yearTo: number;
  onYearToChange: (year: number) => void;
  onClearAllFilters: () => void;
  categories: CategoryOption[];
  totalBooks: number;
  tags: Array<{ name: string; count: number }>;
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  totalFiltered: number;
  totalFavorites: number;
  totalRead: number;
  totalDownloaded: number;
  totalWantToRead?: number;
  totalNotesAndHighlights?: number;
  isDarkMode: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  currentTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  onCommitSearch,
  recentSearches,
  onSelectRecentSearch,
  onClearRecentSearches,
  onRemoveRecentSearch,
  suggestions,
  onSelectSuggestion,
  showFilterPanel,
  onToggleFilterPanel,
  maxReadMinutes,
  onMaxReadMinutesChange,
  yearFrom,
  onYearFromChange,
  yearTo,
  onYearToChange,
  onClearAllFilters,
  categories,
  totalBooks,
  selectedCategory,
  onSelectCategory,
  tags,
  selectedTag,
  onSelectTag,
  sortBy,
  onSortChange,
  totalFiltered,
  totalFavorites,
  totalRead,
  totalDownloaded,
  totalWantToRead = 0,
  totalNotesAndHighlights = 0,
  isDarkMode,
}) => {
  const currentYear = new Date().getFullYear();
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const showSuggestions = suggestionsOpen && searchQuery.trim().length > 0 && suggestions.length > 0;
  const activeFilterCount = [searchQuery.trim(), selectedCategory !== 'همه', selectedTag, maxReadMinutes > 0, yearFrom > 1900, yearTo < currentYear].filter(Boolean).length;

  useEffect(() => { setActiveSuggestion(-1); }, [searchQuery]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!searchBoxRef.current?.contains(event.target as Node)) setSuggestionsOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const chooseSuggestion = (suggestion: SearchSuggestion) => {
    setSuggestionsOpen(false);
    onSelectSuggestion(suggestion);
  };

  return (
    <div className="space-y-3">
      {/* Tab Navigation */}
      <nav aria-label="بخش‌های کتابخانه" className="flex items-center gap-1.5 px-3 py-1.5 overflow-x-auto no-scrollbar">
        <button
          id="tab-home"
          onClick={() => onSelectTab('home')}
          className={`shrink-0 flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'home'
              ? 'bg-blue-600 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
        >
          <span>🏠</span>
          <span>همه</span>
        </button>

        {/* Want to Read Tab (موضوع کتاب‌هایی که باید خوانده شود) */}
        <button
          id="tab-want-to-read"
          onClick={() => onSelectTab('wantToRead')}
          className={`shrink-0 flex items-center justify-center gap-1 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'wantToRead'
              ? 'bg-amber-500 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
          title="کتاب‌هایی که در نوبت مطالعه قرار داده‌اید"
        >
          <span>🎯</span>
          <span>باید بخوانم</span>
          {totalWantToRead > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              currentTab === 'wantToRead' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            }`}>
              {totalWantToRead}
            </span>
          )}
        </button>

        <button
          id="tab-offline"
          onClick={() => onSelectTab('offline')}
          className={`shrink-0 flex items-center justify-center gap-1 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'offline'
              ? 'bg-purple-600 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
          title="کتاب‌های ذخیره شده برای استفاده بدون اینترنت"
        >
          <span>📥</span>
          <span>آفلاین</span>
          {totalDownloaded > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              currentTab === 'offline' ? 'bg-white/25 text-white' : 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
            }`}>
              {totalDownloaded}
            </span>
          )}
        </button>

        <button
          id="tab-favorites"
          onClick={() => onSelectTab('favorites')}
          className={`shrink-0 flex items-center justify-center gap-1 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'favorites'
              ? 'bg-rose-600 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
        >
          <span>❤️</span>
          <span>علاقه‌مندی</span>
          {totalFavorites > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              currentTab === 'favorites' ? 'bg-white/25 text-white' : 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-300'
            }`}>
              {totalFavorites}
            </span>
          )}
        </button>

        <button
          id="tab-read"
          onClick={() => onSelectTab('read')}
          className={`shrink-0 flex items-center justify-center gap-1 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'read'
              ? 'bg-emerald-600 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
        >
          <span>✅</span>
          <span>خوانده‌شده</span>
          {totalRead > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              currentTab === 'read' ? 'bg-white/25 text-white' : 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'
            }`}>
              {totalRead}
            </span>
          )}
        </button>

        <button
          id="tab-notes"
          onClick={() => onSelectTab('notes')}
          className={`shrink-0 flex items-center justify-center gap-1 py-2 px-3.5 rounded-full text-xs sm:text-sm font-medium transition-all ${
            currentTab === 'notes'
              ? 'bg-indigo-600 text-white shadow-xs font-bold'
              : isDarkMode
              ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white text-neutral-600 hover:bg-neutral-100 shadow-2xs'
          }`}
        >
          <span>✍️</span>
          <span>یادداشت‌ها</span>
          {totalNotesAndHighlights > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              currentTab === 'notes' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
            }`}>
              {totalNotesAndHighlights}
            </span>
          )}
        </button>
      </nav>

      {/* Search and Filter Toggle */}
      <div className="flex items-start gap-2 px-3">
        <div ref={searchBoxRef} className="relative flex-1">
          <div
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-full border shadow-2xs transition-all ${
              isDarkMode
                ? 'bg-neutral-800 border-neutral-700 text-white focus-within:border-blue-500'
                : 'bg-white border-slate-200 text-neutral-800 focus-within:border-blue-500'
            }`}
          >
            <Search className="w-4 h-4 text-neutral-400 shrink-0" />
            <label htmlFor="book-search-input" className="sr-only">جست‌وجوی کتاب، نویسنده، دسته یا موضوع</label>
            <input
              id="book-search-input"
              type="search"
              role="combobox"
              aria-expanded={showSuggestions}
              aria-controls="search-suggestions"
              aria-activedescendant={activeSuggestion >= 0 ? `search-suggestion-${activeSuggestion}` : undefined}
              autoComplete="off"
              className="w-full bg-transparent border-none outline-none text-xs sm:text-sm placeholder-neutral-400"
              placeholder="کتاب، نویسنده یا موضوعی که می‌خوای رو بنویس…"
              value={searchQuery}
              onFocus={() => setSuggestionsOpen(true)}
              onChange={(e) => { onSearchChange(e.target.value); setSuggestionsOpen(true); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && suggestions.length) {
                  e.preventDefault(); setSuggestionsOpen(true);
                  setActiveSuggestion((prev) => (prev + 1) % suggestions.length);
                } else if (e.key === 'ArrowUp' && suggestions.length) {
                  e.preventDefault(); setSuggestionsOpen(true);
                  setActiveSuggestion((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
                } else if (e.key === 'Enter') {
                  if (showSuggestions && activeSuggestion >= 0) chooseSuggestion(suggestions[activeSuggestion]);
                  else { onCommitSearch(searchQuery); setSuggestionsOpen(false); }
                } else if (e.key === 'Escape') {
                  setSuggestionsOpen(false);
                }
              }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="پاک کردن جست‌وجو"
                onClick={() => onSearchChange('')}
                className="text-neutral-400 hover:text-neutral-600 p-0.5 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {showSuggestions && (
            <ul
              id="search-suggestions"
              role="listbox"
              aria-label="پیشنهادهای جست‌وجو"
              className={`absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border shadow-xl ${isDarkMode ? 'bg-neutral-800 border-neutral-700' : 'bg-white border-neutral-200'}`}
            >
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.kind}-${suggestion.label}`} role="option" aria-selected={index === activeSuggestion}>
                  <button
                    id={`search-suggestion-${index}`}
                    type="button"
                    onMouseEnter={() => setActiveSuggestion(index)}
                    onClick={() => chooseSuggestion(suggestion)}
                    className={`flex w-full items-center gap-2 px-3.5 py-2.5 text-right text-xs sm:text-sm ${index === activeSuggestion ? 'bg-blue-50 dark:bg-blue-950/60' : ''}`}
                  >
                    {suggestion.kind === 'book' ? <BookOpen className="w-4 h-4 text-blue-500" /> : suggestion.kind === 'author' ? <User className="w-4 h-4 text-emerald-500" /> : suggestion.kind === 'category' ? <LayoutGrid className="w-4 h-4 text-amber-500" /> : <Tag className="w-4 h-4 text-purple-500" />}
                    <span className="flex-1 font-medium">{suggestion.label}</span>
                    <span className="text-[10px] text-neutral-400">{suggestion.kind === 'book' ? 'کتاب' : suggestion.kind === 'author' ? 'نویسنده' : suggestion.kind === 'category' ? 'دسته' : 'موضوع'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          id="filter-panel-toggle-button"
          type="button"
          aria-expanded={showFilterPanel}
          onClick={onToggleFilterPanel}
          className={`relative p-2.5 rounded-full border shadow-2xs transition-all ${
            showFilterPanel
              ? 'bg-blue-600 border-blue-600 text-white'
              : isDarkMode
              ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
              : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-100'
          }`}
          title="فیلترهای بیشتر"
          aria-label="فیلترهای بیشتر"
        >
          <SlidersHorizontal className="w-4 h-4" />
          {activeFilterCount > 0 && <span className="absolute -top-1 -left-1 min-w-4 h-4 px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold grid place-items-center">{activeFilterCount}</span>}
        </button>
      </div>

      {/* Recent Searches Chips — only this browser, only what the user searched */}
      {recentSearches.length > 0 && !searchQuery && (
        <div className="flex items-center gap-2 px-3 overflow-x-auto pb-1 text-xs no-scrollbar">
          <span className="text-neutral-400 shrink-0 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>جست‌وجوهای اخیرت:</span>
          </span>
          {recentSearches.map((term) => (
            <span key={term} className={`shrink-0 inline-flex items-center gap-1 pr-2.5 pl-1 py-1 rounded-full border ${isDarkMode ? 'bg-neutral-800 border-neutral-700 text-neutral-300' : 'bg-white border-neutral-200 text-neutral-700'}`}>
              <button type="button" onClick={() => { onSearchChange(term); onSelectRecentSearch(term); }} className="hover:underline">{term}</button>
              <button type="button" aria-label={`حذف جست‌وجوی ${term}`} onClick={() => onRemoveRecentSearch(term)} className="p-0.5 rounded-full text-neutral-400 hover:text-rose-500"><X className="w-3 h-3" /></button>
            </span>
          ))}
          <button type="button" onClick={onClearRecentSearches} className="shrink-0 text-red-500 hover:text-red-600 px-2 py-1 font-medium">پاک کردن همه</button>
        </div>
      )}

      {/* Filter Panel (Collapsible) */}
      {showFilterPanel && (
        <div
          className={`mx-3 p-4 rounded-2xl border shadow-sm space-y-3.5 transition-all ${
            isDarkMode
              ? 'bg-neutral-800/90 border-neutral-700 text-white'
              : 'bg-white border-neutral-200 text-neutral-800'
          }`}
        >
          {/* Year Range */}
          <div>
            <span className="block text-xs font-semibold mb-2">بازه سال انتشار (میلادی):</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={yearFrom}
                onChange={(e) => onYearFromChange(Number(e.target.value) || 1900)}
                className={`w-24 text-center text-xs py-1.5 px-2 rounded-lg border outline-none ${
                  isDarkMode
                    ? 'bg-neutral-900 border-neutral-700 text-white'
                    : 'bg-neutral-100 border-neutral-200 text-neutral-800'
                }`}
                placeholder="از سال"
              />
              <span className="text-xs text-neutral-400">تا</span>
              <input
                type="number"
                value={yearTo}
                onChange={(e) => onYearToChange(Number(e.target.value) || currentYear)}
                className={`w-24 text-center text-xs py-1.5 px-2 rounded-lg border outline-none ${
                  isDarkMode
                    ? 'bg-neutral-900 border-neutral-700 text-white'
                    : 'bg-neutral-100 border-neutral-200 text-neutral-800'
                }`}
                placeholder="تا سال"
              />
            </div>
          </div>

          <div>
            <label htmlFor="max-read-minutes" className="block text-xs font-semibold mb-2">وقتت چقدره؟</label>
            <select
              id="max-read-minutes"
              value={maxReadMinutes}
              onChange={(e) => onMaxReadMinutesChange(Number(e.target.value))}
              className={`w-full text-xs py-2 px-2 rounded-lg border outline-none ${isDarkMode ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-neutral-100 border-neutral-200 text-neutral-800'}`}
            >
              <option value={0}>هر چقدر شد</option>
              <option value={15}>تا ۱۵ دقیقه</option>
              <option value={20}>تا ۲۰ دقیقه</option>
              <option value={25}>تا ۲۵ دقیقه</option>
            </select>
          </div>

          <div className="pt-1 flex items-center justify-between border-t border-neutral-200/40 dark:border-neutral-700/60">
            <button
              onClick={onClearAllFilters}
              className="text-xs text-red-500 hover:text-red-600 font-medium py-1"
            >
              پاک کردن همه فیلترها
            </button>
            <button
              onClick={onToggleFilterPanel}
              className="text-xs text-blue-600 dark:text-blue-400 font-medium py-1"
            >
              بستن پنل فیلتر
            </button>
          </div>
        </div>
      )}

      {/* Categories with real counts */}
      <div className="px-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-neutral-500 dark:text-neutral-400">موضوع‌ها</h2>
          <label className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <span>مرتب‌سازی</span>
            <select
              id="sort-by-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className={`rounded-full border px-2 py-1.5 text-xs font-medium outline-none ${isDarkMode ? 'bg-neutral-800 border-neutral-700 text-neutral-200' : 'bg-white border-neutral-200 text-neutral-700'}`}
            >
              <option value="relevance">{searchQuery ? 'مرتبط‌ترین' : 'پیشنهاد دیباچه'}</option>
              <option value="title">نام کتاب</option>
              <option value="newest">تازه‌ترین انتشار</option>
              <option value="oldest">قدیمی‌ترین انتشار</option>
              <option value="shortest">کوتاه‌ترین خواندن</option>
            </select>
          </label>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar" role="group" aria-label="دسته‌بندی کتاب‌ها">
          <button
            type="button"
            aria-pressed={selectedCategory === 'همه'}
            onClick={() => onSelectCategory('همه')}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${selectedCategory === 'همه' ? 'bg-blue-600 text-white shadow-xs font-semibold' : isDarkMode ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700' : 'bg-white text-neutral-700 hover:bg-neutral-100 border border-neutral-200/80 shadow-2xs'}`}
          >
            همه <span className="opacity-75">({totalBooks})</span>
          </button>
          {categories.map((category) => (
            <button
              key={category.name}
              type="button"
              aria-pressed={selectedCategory === category.name}
              onClick={() => onSelectCategory(selectedCategory === category.name ? 'همه' : category.name)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${selectedCategory === category.name ? 'bg-blue-600 text-white shadow-xs font-semibold' : isDarkMode ? 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700' : 'bg-white text-neutral-700 hover:bg-neutral-100 border border-neutral-200/80 shadow-2xs'}`}
            >
              {category.name} <span className="opacity-75">({category.count})</span>
            </button>
          ))}
        </div>
        {tags.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="برچسب‌های موضوعی">
            {tags.slice(0, 14).map((tag) => (
              <button
                key={tag.name}
                type="button"
                aria-pressed={selectedTag === tag.name}
                onClick={() => onSelectTag(selectedTag === tag.name ? '' : tag.name)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] transition-all ${selectedTag === tag.name ? 'bg-purple-600 text-white font-semibold' : isDarkMode ? 'bg-neutral-800/70 text-neutral-400 hover:bg-neutral-700' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'}`}
              >
                #{tag.name}{tag.count > 1 ? ` (${tag.count})` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeFilterCount > 0 && (
        <div className="px-3 flex items-center justify-center gap-2 flex-wrap text-xs" aria-live="polite">
          <span className="text-neutral-500 dark:text-neutral-400">{totalFiltered > 0 ? `${totalFiltered} کتاب پیدا شد` : 'کتابی با این انتخاب‌ها پیدا نشد'}</span>
          {searchQuery.trim() && <button type="button" onClick={() => onSearchChange('')} className="rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-2.5 py-1">«{searchQuery.trim()}» ×</button>}
          {selectedCategory !== 'همه' && <button type="button" onClick={() => onSelectCategory('همه')} className="rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-2.5 py-1">{selectedCategory} ×</button>}
          {selectedTag && <button type="button" onClick={() => onSelectTag('')} className="rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 px-2.5 py-1">#{selectedTag} ×</button>}
          <button type="button" onClick={onClearAllFilters} className="font-semibold text-rose-500 hover:underline">پاک کردن همه</button>
        </div>
      )}
    </div>
  );
};
