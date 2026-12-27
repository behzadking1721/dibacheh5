import React, { useState } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, Mail, RefreshCw, Shield } from 'lucide-react';
import type { AccountSync } from '../auth/useAccountSync';

interface Props {
  account: AccountSync;
  card: string;
}

export const AccountSyncPanel: React.FC<Props> = ({ account, card }) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);

  if (!account.enabled) {
    return (
      <section className={`p-4 rounded-3xl border shadow-xs ${card}`} aria-labelledby="account-title">
        <h3 id="account-title" className="font-black flex items-center gap-2"><CloudOff className="w-4 h-4 text-neutral-400" /> حساب و همگام‌سازی دستی</h3>
        <p className="text-xs leading-6 mt-1 text-neutral-500 dark:text-neutral-400">
          کد حساب و همگام‌سازی آماده است، ولی هنوز به پایگاه داده دیباچه وصل نشده. فعلاً مثل مهمان بخوان؛
          علاقه‌مندی‌ها، پیشرفت، یادداشت‌ها و تنظیماتت در همین مرورگر می‌ماند و با فایل پشتیبان قابل انتقال است.
        </p>
      </section>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (mode === 'signup') await account.signUp(email.trim(), password);
      else if (mode === 'magic') await account.magicLink(email.trim());
      else await account.signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود انجام نشد؛ دوباره تلاش کن.');
    } finally { setBusy(false); }
  };

  const statusText = {
    disabled: '', guest: 'مهمان هستی؛ خواندن بدون حساب آزاد است.',
    checking: 'در حال بررسی حساب…', syncing: 'در حال همگام‌سازی…', synced: 'همگام شد ✅',
    manual: 'همگام‌سازی خودکار خاموش است؛ فقط دستی انجام می‌شود.', error: 'همگام‌سازی فعلاً متوقف است؛ اطلاعات محلی امن است.',
  }[account.status];

  return (
    <section className={`p-4 rounded-3xl border shadow-xs space-y-3 ${card}`} aria-labelledby="account-title">
      <h3 id="account-title" className="font-black flex items-center gap-2"><Cloud className="w-4 h-4 text-blue-500" /> حساب و همگام‌سازی دستی</h3>
      {account.session ? (
        <>
          <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400">
            با <b dir="ltr">{account.session.user.email || 'حساب دیباچه'}</b> وارد شده‌ای. همگام‌سازی خودکار فعلاً خاموش است؛
            اطلاعاتت در همین مرورگر می‌ماند و فقط با زدن دکمه زیر به حسابت منتقل می‌شود.
          </p>
          <p role="status" className="text-xs font-bold">{statusText}
            {account.lastSyncedAt && <span className="text-neutral-400 font-normal"> آخرین همگام‌سازی: {new Date(account.lastSyncedAt).toLocaleTimeString('fa-IR')}</span>}
          </p>
          {account.message && <p role="status" className="rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold p-3">{account.message}</p>}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void account.syncNow()} disabled={account.status === 'syncing'}
              className="px-3 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${account.status === 'syncing' ? 'animate-spin' : ''}`} /> همگام‌سازی
            </button>
            <button onClick={() => void account.signOut()} className="px-3 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold flex items-center gap-1.5"><LogOut className="w-4 h-4" /> خروج</button>
          </div>
          {error && <p role="alert" className="text-xs font-bold text-red-600">{error}</p>}
        </>
      ) : (
        <>
          <p className="text-xs leading-6 text-neutral-500 dark:text-neutral-400">
            بدون حساب هم می‌توانی بخوانی. اگر حساب بسازی، اطلاعات همین مرورگر پاک نمی‌شود؛ بعد از ورود، با دکمه همگام‌سازی دستی آن را به حسابت منتقل می‌کنی.
          </p>
          {!showForm ? (
            <button onClick={() => setShowForm(true)} className="min-h-11 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"><LogIn className="w-4 h-4" /> ورود یا ساخت حساب</button>
          ) : (<>
          <div className="flex gap-1.5" role="tablist" aria-label="روش ورود">
            {([['signin', 'ورود'], ['signup', 'ساخت حساب'], ['magic', 'لینک ایمیلی']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
                className={`rounded-full px-3 py-2 text-xs font-bold border ${mode === id ? 'bg-blue-600 border-blue-600 text-white' : 'border-neutral-200 dark:border-neutral-700'}`}>{label}</button>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-2.5 max-w-md">
            <label className="block text-xs font-bold">ایمیل
              <input type="email" required dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full text-sm p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-left" />
            </label>
            {mode !== 'magic' && (
              <label className="block text-xs font-bold">رمز عبور
                <input type="password" required minLength={6} dir="ltr" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full text-sm p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-left" />
              </label>
            )}
            <button disabled={busy} className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
              <Mail className="w-4 h-4" /> {busy ? 'صبر کن…' : mode === 'signup' ? 'ساخت حساب و انتقال اطلاعاتم' : mode === 'magic' ? 'فرستادن لینک ورود' : 'ورود'}
            </button>
          </form>
          {account.message && <p role="status" className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold p-3">{account.message}</p>}
          {error && <p role="alert" className="text-xs font-bold text-red-600">{error}</p>}
          <p className="text-[11px] flex items-center gap-1 text-neutral-400"><Shield className="w-3.5 h-3.5" /> هر کاربر فقط اطلاعات خودش را می‌بیند.</p>
          </>)}
        </>
      )}
    </section>
  );
};
