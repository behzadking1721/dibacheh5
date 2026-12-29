import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { SAMPLE_EPUB_FILES } from '../src/prototype/epub/sampleBook';

// The prototype serves the sample book's unpacked resources from the same
// origin so Android in-app browsers do not depend on blob: iframe documents.
// These files are generated from exactly the same source as the EPUB archive.
const root = join(import.meta.dir, '..', 'public', 'prototype-epub');
for (const [path, content] of Object.entries(SAMPLE_EPUB_FILES)) {
  if (!path.startsWith('OEBPS/')) continue;
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, 'utf8');
}
console.log(`Wrote ${Object.keys(SAMPLE_EPUB_FILES).filter((path) => path.startsWith('OEBPS/')).length} prototype EPUB resources`);
