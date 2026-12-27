import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen, CheckCircle2, Copy, Github, HeartHandshake, Info, Lightbulb, LockKeyhole,
  MessageCircle, Route, Send, ShieldCheck, Sparkles, Trash2,
} from 'lucide-react';
import {
  buildFeedbackMessage, buildGitHubIssueUrl, buildTelegramShareUrl, emptyFeedbackDraft,
  feedbackTypeLabels, sanitizeFeedbackDraft, validateFeedbackDraft,
  type FeedbackDraft, type FeedbackType,
} from '../utils/feedbackLogic';

export type InfoSection = 'about' | 'contact' | 'suggest';

interface Props {
  section: InfoSection;
  bookCount: number;
  categories: string[];
  isDarkMode: boolean;
  onSectionChange: (section: InfoSection) => void;
  onGoHome: () => void;
}

const DRAFT_KEY = 'dibacheh_feedback_draft';

const loadDraft = (section: InfoSection): FeedbackDraft => {
  try {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (saved) return sanitizeFeedbackDraft(JSON.parse(saved));
  } catch { /* corrupt draft falls back */ }
  return { ...emptyFeedbackDraft, type: section === 'suggest' ? 'suggest-book' : 'feedback' };
};

export const AboutContactView: React.FC<Props> = ({ section, bookCount, categories, isDarkMode, onSectionChange, onGoHome }) => {
  const [draft, setDraft] = useState<FeedbackDraft>(() => loadDraft(section));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setDraft((current) => {
      const hasContent = current.title.trim() || current.message.trim() || current.author.trim();
      if (hasContent) return current;
      return { ...current, type: section === 'suggest' ? 'suggest-book' : current.type === 'suggest-book' && section === 'contact' ? 'feedback' : current.type };
    });
  }, [section]);

  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ }
  }, [draft]);

  const message = useMemo(() => buildFeedbackMessage(draft), [draft]);
  const card = isDarkMode ? 'bg-neutral-850/90 border-neutral-700/80 text-white' : 'bg-white border-neutral-200/80 text-neutral-900';
  const muted = 'text-neutral-500 dark:text-neutral-400';
  const inputClass = 'mt-1.5 w-full rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';

  const update = <K extends keyof FeedbackDraft>(key: K, value: FeedbackDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setReady(false);
    setStatus('');
  };

  const prepare = (): boolean => {
    const nextErrors = validateFeedbackDraft(draft);
    setErrors(nextErrors);
    if (nextErrors.length) {
      setReady(false);
      setStatus('');
      return false;
    }
    setReady(true);
    setStatus('پیامت آماده است؛ هنوز ارسال نشده. یکی از راه‌های زیر را انتخاب کن.');
    return true;
  };

  const copyMessage = async () => {
    if (!prepare()) return;
    try {
      await navigator.clipboard.writeText(message);
      setStatus('متن پیام کپی شد؛ حالا می‌توانی آن را هرجا خواستی بفرستی.');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = message;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      textarea.remove();
      setStatus(copied ? 'متن پیام کپی شد؛ حالا می‌توانی آن را هرجا خواستی بفرستی.' : 'کپی خودکار نشد؛ متن آماده پایین را دستی انتخاب و کپی کن.');
    }
  };

  const openExternal = (url: string, text: string) => {
    if (!prepare()) return;
    window.open(url, '_blank', 'noopener,noreferrer');
    setStatus(text);
  };

  const clearDraft = () => {
    const fresh = { ...emptyFeedbackDraft, type: section === 'suggest' ? 'suggest-book' as FeedbackType : 'feedback' as FeedbackType };
    setDraft(fresh);
    setErrors([]);
    setReady(false);
    setStatus('پیش‌نویس پاک شد.');
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  };

  const tabs: Array<{ id: InfoSection; label: string; icon: React.ReactNode }> = [
    { id: 'about', label: 'درباره دیباچه', icon: <Info className="w-4 h-4" /> },
    { id: 'suggest', label: 'پیشنهاد کتاب', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'contact', label: 'تماس و نظر', icon: <MessageCircle className="w-4 h-4" /> },
  ];

  return (
    <main className="px-3 sm:px-4 py-4 pb-10 space-y-4">
      <nav aria-label="درباره و تماس" className="flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" onClick={() => onSectionChange(tab.id)} aria-current={section === tab.id ? 'page' : undefined}
            className={`shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs sm:text-sm font-bold border transition ${section === tab.id ? 'bg-blue-600 border-blue-600 text-white shadow-sm' : 'border-neutral-300 dark:border-neutral-700 hover:border-blue-500'}`}>
            {tab.icon}{tab.label}
          </button>
        ))}
      </nav>

      {section === 'about' ? (
        <>
          <section className={`rounded-3xl border p-5 sm:p-7 shadow-xs overflow-hidden relative ${card}`}>
            <div className="absolute -left-10 -top-10 w-36 h-36 rounded-full bg-blue-500/10" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-3 py-1 text-xs font-bold"><Sparkles className="w-3.5 h-3.5" /> کتابخانه خلاصه کتاب فارسی</span>
              <h2 className="mt-4 text-2xl sm:text-3xl font-black leading-tight">دیباچه کمک می‌کند ایده اصلی کتاب را زودتر پیدا کنی</h2>
              <p className={`mt-3 text-sm sm:text-base leading-8 ${muted}`}>
                اینجا خلاصه کتاب‌های برگزیده را به فارسی می‌خوانی؛ اول ایده اصلی و نکته‌های مهم را می‌بینی، بعد بخش‌به‌بخش جلو می‌روی و هرجا خواستی یادداشت و هایلایت می‌گذاری. خلاصه جای کتاب کامل را نمی‌گیرد؛ راهی است برای شناختن کتاب، مرور ایده‌هایش و انتخاب اینکه کدام کتاب را کامل بخوانی.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={onGoHome} className="px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center gap-2"><BookOpen className="w-4 h-4" /> دیدن {bookCount} خلاصه فعلی</button>
                <button type="button" onClick={() => onSectionChange('suggest')} className="px-4 py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-sm font-bold flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-500" /> کتابی پیشنهاد بده</button>
              </div>
            </div>
          </section>

          <section className="grid sm:grid-cols-3 gap-3" aria-label="خلاصه‌ها چطور کار می‌کنند">
            {[
              { icon: <BookOpen className="w-5 h-5" />, title: 'اول ایده اصلی', text: 'در صفحه هر کتاب، موضوع، نکته‌های کلیدی و اینکه برای چه کسی مناسب است را می‌بینی.' },
              { icon: <Route className="w-5 h-5" />, title: 'بعد بخش‌به‌بخش', text: 'در ریدر با تم و فونت دلخواه می‌خوانی و پیشرفتت در همان مرورگر می‌ماند.' },
              { icon: <HeartHandshake className="w-5 h-5" />, title: 'در پایان، انتخاب تو', text: 'اگر کتاب به کارت آمد، سراغ نسخه کاملش برو؛ اگر نه، با چند دقیقه وقت ایده‌اش را شناخته‌ای.' },
            ].map((item) => (
              <article key={item.title} className={`rounded-3xl border p-4 ${card}`}>
                <span className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 flex items-center justify-center">{item.icon}</span>
                <h3 className="mt-3 font-black">{item.title}</h3>
                <p className={`mt-1.5 text-xs leading-6 ${muted}`}>{item.text}</p>
              </article>
            ))}
          </section>

          <section className={`rounded-3xl border p-5 space-y-4 ${card}`}>
            <h3 className="font-black flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-emerald-500" /> شفاف باشیم</h3>
            <ul className={`space-y-2.5 text-sm leading-7 ${muted}`}>
              <li>• دیباچه هنوز در آغاز راه است و فعلاً {bookCount} خلاصه دارد؛ کتابخانه کامل و نهایی نیست.</li>
              <li>• حساب کاربری و همگام‌سازی بین موبایل و کامپیوتر هنوز نداریم.</li>
              <li>• پروفایل، علاقه‌مندی، پیشرفت، یادداشت و هایلایت فقط در مرورگر خودت ذخیره می‌شود و روی سرور دیباچه نمی‌رود.</li>
              <li>• برای جابه‌جایی اطلاعات، از پروفایل فایل پشتیبان بگیر و در مرورگر دیگر بازیابی کن.</li>
              <li>• خرید و اشتراک پولی فعال نیست و کتاب‌های فعلی رایگان‌اند.</li>
            </ul>
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/50 p-4">
              <h4 className="text-sm font-black text-blue-800 dark:text-blue-200">قدم‌های بعدی</h4>
              <p className="mt-1 text-xs leading-6 text-blue-700 dark:text-blue-300">اول محتوای کتاب‌ها کامل‌تر می‌شود، بعد تجربه مطالعه و کشف کتاب بهتر می‌شود. حساب و همگام‌سازی و پنل مدیریت کتاب در مراحل آخرند؛ تا آن وقت دیباچه ساده و سبک می‌ماند.</p>
            </div>
          </section>
        </>
      ) : (
        <section className={`rounded-3xl border p-5 sm:p-6 shadow-xs ${card}`}>
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 shrink-0 rounded-2xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 flex items-center justify-center">
              {section === 'suggest' ? <BookOpen className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
            </span>
            <div>
              <h2 className="text-xl font-black">{section === 'suggest' ? 'چه کتابی را به دیباچه اضافه کنیم؟' : 'نظرت را بگو، بهترش می‌کنیم'}</h2>
              <p className={`mt-1 text-xs sm:text-sm leading-6 ${muted}`}>
                دیباچه هنوز سرور پیام‌رسانی و ایمیل تماس ندارد؛ پس فرم را جوری ساختیم که پیامت را آماده کند و خودت با کپی، تلگرام یا GitHub بفرستی. پیش‌نویس فقط در همین مرورگر ذخیره می‌شود.
              </p>
            </div>
          </div>

          <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); prepare(); }} noValidate>
            <label className="block text-xs font-bold">نوع پیام
              <select value={draft.type} onChange={(event) => update('type', event.target.value as FeedbackType)} className={inputClass}>
                {(Object.keys(feedbackTypeLabels) as FeedbackType[]).map((type) => <option key={type} value={type}>{feedbackTypeLabels[type]}</option>)}
              </select>
            </label>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block text-xs font-bold">{draft.type === 'suggest-book' ? 'نام کتاب *' : 'موضوع پیام'}
                <input value={draft.title} onChange={(event) => update('title', event.target.value)} maxLength={120}
                  placeholder={draft.type === 'suggest-book' ? 'مثلاً انسان خردمند' : 'مثلاً جست‌وجو در موبایل'} className={inputClass} />
              </label>
              {draft.type === 'suggest-book' && (
                <label className="block text-xs font-bold">نویسنده
                  <input value={draft.author} onChange={(event) => update('author', event.target.value)} maxLength={100} placeholder="اگر می‌دانی بنویس" className={inputClass} />
                </label>
              )}
            </div>

            {draft.type === 'suggest-book' && (
              <label className="block text-xs font-bold">موضوع کتاب
                <select value={draft.category} onChange={(event) => update('category', event.target.value)} className={inputClass}>
                  <option value="">انتخاب کن یا خالی بگذار</option>
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                  <option value="موضوع دیگر">موضوع دیگر</option>
                </select>
              </label>
            )}

            <label className="block text-xs font-bold">{draft.type === 'suggest-book' ? 'چرا این کتاب برای دیباچه خوب است؟ *' : 'پیامت *'}
              <textarea value={draft.message} onChange={(event) => update('message', event.target.value)} maxLength={2000} rows={6}
                placeholder={draft.type === 'suggest-book' ? 'مثلاً برای شروع عادت‌های بهتر خیلی کاربردی است و خلاصه‌اش به خیلی‌ها کمک می‌کند…' : 'هرچه دیدی یا دوست داری بهتر شود بنویس…'}
                className={`${inputClass} leading-7 resize-y`} />
              <span className={`mt-1 block text-left text-[10px] ${muted}`}>{draft.message.length} از ۲۰۰۰ حرف • پیش‌نویس خودکار در همین مرورگر ذخیره می‌شود</span>
            </label>

            <label className="block text-xs font-bold">اسمت، اگر دوست داری
              <input value={draft.name} onChange={(event) => update('name', event.target.value)} maxLength={60} placeholder="اختیاری است" className={inputClass} />
            </label>

            {errors.length > 0 && (
              <div role="alert" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs font-bold leading-6 text-red-700 dark:text-red-300">
                {errors.map((error) => <p key={error}>• {error}</p>)}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button type="submit" className="px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center gap-2"><Send className="w-4 h-4" /> آماده‌کردن پیام</button>
              <button type="button" onClick={clearDraft} className="px-4 py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-sm font-bold flex items-center gap-2"><Trash2 className="w-4 h-4" /> پاک‌کردن پیش‌نویس</button>
            </div>
          </form>

          {status && <p role="status" className="mt-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold leading-6 p-3.5 flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />{status}</p>}

          {ready && (
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold">متن آماده پیام
                <textarea readOnly value={message} rows={Math.min(12, Math.max(6, message.split('\n').length + 1))} className={`${inputClass} leading-7`} onFocus={(event) => event.currentTarget.select()} />
              </label>
              <div className="grid sm:grid-cols-3 gap-2">
                <button type="button" onClick={() => void copyMessage()} className="px-3 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2"><Copy className="w-4 h-4" /> کپی پیام</button>
                <button type="button" onClick={() => openExternal(buildTelegramShareUrl(draft), 'پنجره اشتراک تلگرام باز شد؛ گیرنده را خودت انتخاب و پیام را ارسال کن.')}
                  className="px-3 py-3 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-2"><Send className="w-4 h-4" /> اشتراک در تلگرام</button>
                <button type="button" onClick={() => openExternal(buildGitHubIssueUrl(draft), 'صفحه ساخت Issue در GitHub باز شد؛ پیام فقط وقتی ثبت می‌شود که آنجا دکمه Submit را بزنی.')}
                  className="px-3 py-3 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold flex items-center justify-center gap-2"><Github className="w-4 h-4" /> ثبت در GitHub</button>
              </div>
              <p className={`text-[11px] leading-6 flex gap-1.5 ${muted}`}><LockKeyhole className="w-3.5 h-3.5 shrink-0 mt-1" /> در تلگرام گیرنده را خودت انتخاب می‌کنی. Issue در GitHub عمومی است و برای ثبتش حساب GitHub لازم داری؛ اطلاعات شخصی در پیام ننویس.</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
};
