import { describe, expect, test } from 'bun:test';
import JSZip from 'jszip';
import { generateSampleEpub, SAMPLE_EPUB, sha256Hex } from './sampleBook';

describe('Persian sample EPUB', () => {
  test('is deterministic and structurally standard', async () => {
    const first = await generateSampleEpub();
    const second = await generateSampleEpub();
    expect(second).toEqual(first);
    expect(await sha256Hex(first)).toMatch(/^[a-f0-9]{64}$/);

    const zip = await JSZip.loadAsync(first);
    const paths = Object.keys(zip.files);
    expect(paths[0]).toBe('mimetype');
    expect(await zip.file('mimetype')?.async('string')).toBe('application/epub+zip');
    expect(paths).toContain('META-INF/container.xml');
    expect(paths).toContain('OEBPS/content.opf');
    expect(paths).toContain('OEBPS/nav.xhtml');
    expect(paths).toContain('OEBPS/cover.svg');

    const opf = await zip.file('OEBPS/content.opf')?.async('string');
    expect(opf).toContain('<dc:language>fa</dc:language>');
    expect(opf).toContain('page-progression-direction="rtl"');
    expect(opf).toContain('properties="cover-image"');
    expect(opf).toContain(SAMPLE_EPUB.identifier);

    const chapter = await zip.file('OEBPS/chapter-1.xhtml')?.async('string');
    expect(chapter).toContain('lang="fa"');
    expect(chapter).toContain('dir="rtl"');
    expect(chapter).toContain('نیم‌فاصله');
    expect(chapter).toContain('۱۲۳');
    expect(chapter).toContain('123');
    expect(chapter).toContain('Prose Reader');
    expect(chapter).not.toContain('<script');
  });
});
