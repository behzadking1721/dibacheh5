import React from 'react';
import { Home, LayoutGrid, Library, User } from 'lucide-react';
import type { TabType } from '../types';

interface Props {
  currentTab: TabType;
  onChangeTab: (tab: TabType) => void;
  isDarkMode: boolean;
}

const TABS: Array<{ id: TabType; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'خانه', icon: <Home className="w-5 h-5" /> },
  { id: 'categories', label: 'دسته‌بندی', icon: <LayoutGrid className="w-5 h-5" /> },
  { id: 'library', label: 'کتابخانه من', icon: <Library className="w-5 h-5" /> },
  { id: 'profile', label: 'پروفایل', icon: <User className="w-5 h-5" /> },
];

export const BottomTabs: React.FC<Props> = ({ currentTab, onChangeTab, isDarkMode }) => (
  <nav
    aria-label="ناوبری اصلی"
    className={`fixed inset-x-0 bottom-0 z-40 border-t shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur-xl sm:hidden ${
      isDarkMode ? 'bg-neutral-900/92 border-neutral-800 text-neutral-300' : 'bg-white/92 border-neutral-200 text-neutral-600'
    }`}
    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
  >
    <div className="grid grid-cols-4">
      {TABS.map((tab) => {
        const active = currentTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              onChangeTab(tab.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-bold leading-4 transition active:scale-[0.97] ${
              active ? 'text-blue-600 dark:text-blue-400' : 'hover:text-blue-600'
            }`}
          >
            <span className={`rounded-full px-3.5 py-1.5 ${active ? 'bg-blue-50 dark:bg-blue-950/70' : ''}`}>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  </nav>
);
