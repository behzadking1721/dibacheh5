export interface Chapter {
  id: number;
  title: string;
  content: string;
}

export interface Highlight {
  id: string;
  bookId: number;
  bookTitle: string;
  text: string;
  color: 'yellow' | 'green' | 'blue' | 'purple';
  chapterTitle?: string;
  createdAt: string;
}

export interface Note {
  id: string;
  bookId: number;
  bookTitle: string;
  text: string;
  chapterTitle?: string;
  createdAt: string;
}

export interface BookReview {
  id: string;
  bookId: number;
  userName: string;
  avatar?: string;
  rating: number;
  comment: string;
  createdAt: string;
  likesCount: number;
  isLiked?: boolean;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  cover: string;
  accentColor?: string;
  category: string;
  tags?: string[];
  readTime: string;
  rating: number;
  publishYear: number;
  isFavorite: boolean;
  isRead: boolean;
  isPurchased: boolean;
  isDownloaded?: boolean; // For offline mode
  isWantToRead?: boolean; // For "Books to read" queue
  isTrending?: boolean; // Trending hot books
  isEditorChoice?: boolean; // Recommended books
  isClassic?: boolean; // Famous all-time classics
  isNew?: boolean; // New releases
  price: number;
  progress: number; // 0 to 1
  epubUrl?: string;
  summary: string;
  originalTitle?: string;
  mainIdea?: string;
  keyPoints: string[];
  practicalActions?: string[];
  suitableFor?: string;
  chapters?: Chapter[];
  isBookOfDay?: boolean;
  downloadsCount?: number;
  reviews?: BookReview[];
  ratingCount?: number;
  slug?: string;
  status?: 'draft' | 'published';
  coverPath?: string;
  sortOrder?: number;
}

export interface UserStats {
  streakDays: number;
  lastReadDate: string; // YYYY-MM-DD
  dailyGoalMinutes: number;
  todayMinutesRead: number;
  monthlyChallengeGoal: number; // e.g. 4 books
  completedBooksThisMonth: number;
  xpPoints: number;
  level: number;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar: string;
  joinedDate: string;
  membershipType: 'free' | 'premium';
  notificationsEnabled: boolean;
  offlineSyncEnabled: boolean;
}

export interface DailyReminderSettings {
  enabled: boolean;
  time: string; // "HH:MM" in 24h format, e.g. "20:30"
  soundEnabled: boolean;
  lastNotifiedDate?: string; // YYYY-MM-DD
  pushPermission: 'default' | 'granted' | 'denied';
}

export interface AchievementBadge {
  id: string;
  title: string;
  category: 'habit' | 'reading' | 'note' | 'mastery';
  description: string;
  requirement: string;
  icon: string;
  color: string;
  xpReward: number;
  currentValue: number;
  targetValue: number;
  unit: string;
  isUnlocked: boolean;
  unlockedAt?: string;
}

export type TabType = 'home' | 'categories' | 'library' | 'wantToRead' | 'favorites' | 'read' | 'notes' | 'offline' | 'profile' | 'about' | 'admin';
export type SortOption = 'relevance' | 'title' | 'newest' | 'oldest' | 'shortest';
export type ReaderTheme = 'light' | 'yellow' | 'sepia' | 'dark' | 'amoled';
