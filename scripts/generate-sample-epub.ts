import { PROTOTYPE_BOOKS, resolvePrototypeBook } from '../src/prototype/books';
import { sha256Hex } from '../src/prototype/epub/builder';

const book = resolvePrototypeBook(`?book=${process.argv[2] || 'sample'}`);
const output = process.argv[3] || `/tmp/dibacheh-${book.key}.epub`;
const bytes = await book.generate();
await Bun.write(output, bytes);
console.log(JSON.stringify({ output, bookId: book.bookId, version: book.version, bytes: bytes.byteLength, sha256: await sha256Hex(bytes) }, null, 2));
