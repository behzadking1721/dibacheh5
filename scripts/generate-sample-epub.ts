import { generateSampleEpub, SAMPLE_EPUB, sha256Hex } from '../src/prototype/epub/sampleBook';

const output = process.argv[2] || '/tmp/dibacheh-prose-prototype-sample.epub';
const bytes = await generateSampleEpub();
await Bun.write(output, bytes);
console.log(JSON.stringify({
  output,
  bookId: SAMPLE_EPUB.bookId,
  version: SAMPLE_EPUB.version,
  bytes: bytes.byteLength,
  sha256: await sha256Hex(bytes),
}, null, 2));
