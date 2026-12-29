import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PROTOTYPE_BOOKS } from '../src/prototype/books';

// Prototype-only same-origin unpacked resources so Android in-app browsers do
// not depend on blob: iframe documents. Generated from exactly the same source
// as each EPUB archive. Real books must move to private short-lived delivery
// before production; do not treat these public Preview resources as access control.
let count = 0;
for (const book of Object.values(PROTOTYPE_BOOKS)) {
  const root = join(import.meta.dir, '..', 'public', book.resourceBase.replace(/^\//, ''));
  for (const [path, content] of Object.entries(book.files)) {
    if (!path.startsWith('OEBPS/')) continue;
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
    count += 1;
  }
}
console.log(`Wrote ${count} prototype EPUB resources`);
