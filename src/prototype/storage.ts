export type PrototypeAnnotationRecord = {
  id: string;
  userId: string | null;
  bookId: string;
  epubVersion: string;
  epubSha256: string;
  kind: 'highlight' | 'bookmark';
  cfi: string;
  highlightedText?: string;
  highlightColor?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export type PrototypeReadingPosition = {
  userId: string | null;
  bookId: string;
  epubVersion: string;
  epubSha256: string;
  cfi: string;
  percentageEstimateOfBook: number;
  status: 'pending' | 'success' | 'error';
  updatedAt: string;
};

export type PrototypeReaderSettings = {
  fontScale: number;
  theme: 'bright' | 'sepia' | 'night' | 'publisher';
  pageTurnMode: 'controlled' | 'scrollable';
  lineHeight: number;
  pageMargin: number;
};

const prefix = 'dibacheh:epub-reader-prototype:v1';

export const prototypeStorageKey = (bookId: string, epubVersion: string, epubSha256: string, part: string) =>
  `${prefix}:${bookId}:${epubVersion}:${epubSha256}:${part}`;

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Prototype storage is best-effort; account/database sync is a later stage.
  }
}
