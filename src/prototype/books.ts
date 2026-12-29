import { ATOMIC_HABITS_EPUB, ATOMIC_HABITS_EPUB_FILES, generateAtomicHabitsEpub } from './epub/catalogBook';
import { generateSampleEpub, SAMPLE_EPUB, SAMPLE_EPUB_FILES } from './epub/sampleBook';

export type PrototypeBookKey = 'sample' | 'atomic-habits';
export type PrototypeBook = {
  key: PrototypeBookKey;
  bookId: string;
  version: string;
  title: string;
  resourceBase: string;
  defaultSearch: string;
  files: Record<string, string>;
  generate: () => Promise<Uint8Array>;
};

export const PROTOTYPE_BOOKS: Record<PrototypeBookKey, PrototypeBook> = {
  sample: {
    key: 'sample', bookId: SAMPLE_EPUB.bookId, version: SAMPLE_EPUB.version, title: SAMPLE_EPUB.title,
    resourceBase: '/prototype-epub', defaultSearch: 'چراغ‌راه', files: SAMPLE_EPUB_FILES, generate: generateSampleEpub,
  },
  'atomic-habits': {
    key: 'atomic-habits', bookId: ATOMIC_HABITS_EPUB.bookId, version: ATOMIC_HABITS_EPUB.version, title: ATOMIC_HABITS_EPUB.title,
    resourceBase: '/prototype-epub/atomic-habits', defaultSearch: 'هویت', files: ATOMIC_HABITS_EPUB_FILES, generate: generateAtomicHabitsEpub,
  },
};

export function resolvePrototypeBook(search: string): PrototypeBook {
  const value = new URLSearchParams(search).get('book');
  if (value === 'atomic-habits' || value === '1') return PROTOTYPE_BOOKS['atomic-habits'];
  return PROTOTYPE_BOOKS.sample;
}
