export type FeedbackType = 'suggest-book' | 'feedback' | 'bug' | 'other';

export interface FeedbackDraft {
  type: FeedbackType;
  title: string;
  author: string;
  category: string;
  message: string;
  name: string;
}

export const emptyFeedbackDraft: FeedbackDraft = {
  type: 'suggest-book', title: '', author: '', category: '', message: '', name: '',
};

export const feedbackTypeLabels: Record<FeedbackType, string> = {
  'suggest-book': 'پیشنهاد کتاب',
  feedback: 'نظر و پیشنهاد بهبود',
  bug: 'گزارش ایراد',
  other: 'پیام دیگر',
};

const clean = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';

export const sanitizeFeedbackDraft = (value: unknown): FeedbackDraft => {
  if (!value || typeof value !== 'object') return { ...emptyFeedbackDraft };
  const raw = value as Partial<Record<keyof FeedbackDraft, unknown>>;
  const type = raw.type === 'feedback' || raw.type === 'bug' || raw.type === 'other' ? raw.type : 'suggest-book';
  return {
    type,
    title: clean(raw.title, 120),
    author: clean(raw.author, 100),
    category: clean(raw.category, 60),
    message: clean(raw.message, 2000),
    name: clean(raw.name, 60),
  };
};

export const validateFeedbackDraft = (draft: FeedbackDraft): string[] => {
  const errors: string[] = [];
  if (draft.type === 'suggest-book' && draft.title.trim().length < 2) {
    errors.push('نام کتاب را بنویس تا بدانیم کدام کتاب را پیشنهاد می‌دهی.');
  }
  if (draft.message.trim().length < 10) {
    errors.push(draft.type === 'suggest-book'
      ? 'کمی بنویس چرا این کتاب برای دیباچه خوب است؛ دست‌کم ۱۰ حرف.'
      : 'پیامت را کمی کامل‌تر بنویس؛ دست‌کم ۱۰ حرف.');
  }
  return errors;
};

export const buildFeedbackMessage = (draft: FeedbackDraft): string => {
  const lines = [`${feedbackTypeLabels[draft.type]} برای دیباچه`, ''];
  if (draft.type === 'suggest-book') {
    lines.push(`کتاب: ${draft.title.trim()}`);
    if (draft.author.trim()) lines.push(`نویسنده: ${draft.author.trim()}`);
    if (draft.category.trim()) lines.push(`موضوع: ${draft.category.trim()}`);
    lines.push('', `چرا این کتاب؟\n${draft.message.trim()}`);
  } else {
    if (draft.title.trim()) lines.push(`موضوع: ${draft.title.trim()}`, '');
    lines.push(draft.message.trim());
  }
  if (draft.name.trim()) lines.push('', `از طرف: ${draft.name.trim()}`);
  lines.push('', 'ارسال‌شده از صفحه تماس دیباچه: https://dibacheh.vercel.app/?page=contact');
  return lines.join('\n');
};

export const buildFeedbackIssueTitle = (draft: FeedbackDraft): string => {
  const subject = draft.title.trim();
  if (draft.type === 'suggest-book') return `[پیشنهاد کتاب] ${subject}`;
  if (draft.type === 'bug') return `[گزارش ایراد] ${subject || 'ایراد در دیباچه'}`;
  if (draft.type === 'feedback') return `[پیشنهاد بهبود] ${subject || 'نظر درباره دیباچه'}`;
  return `[پیام] ${subject || 'تماس با دیباچه'}`;
};

export const buildGitHubIssueUrl = (draft: FeedbackDraft): string => {
  const params = new URLSearchParams({
    title: buildFeedbackIssueTitle(draft),
    body: buildFeedbackMessage(draft),
  });
  return `https://github.com/behzadking1721/dibacheh5/issues/new?${params.toString()}`;
};

export const buildTelegramShareUrl = (draft: FeedbackDraft): string => {
  const params = new URLSearchParams({
    url: 'https://dibacheh.vercel.app/?page=contact',
    text: buildFeedbackMessage(draft),
  });
  return `https://t.me/share/url?${params.toString()}`;
};
