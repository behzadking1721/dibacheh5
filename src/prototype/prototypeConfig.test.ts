import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
const csp = vercel.headers[0].headers.find(
  (header: { key: string }) => header.key === 'Content-Security-Policy',
)?.value as string;
const prototypeRule = vercel.headers.find((rule: { source: string }) => rule.source === '/prototype-epub/(.*)');
const component = readFileSync(new URL('./EpubReaderPrototype.tsx', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8');

describe('EPUB reader prototype deployment compatibility', () => {
  test('CSP allows only the blob resources Prose Reader needs', () => {
    // Prose renders each spine item in an iframe whose src is a blob: URL and
    // rewrites EPUB styles/images/fonts/media to blob: URLs. Without these,
    // the Preview stays on "loading cover-page" (Behzad's 2026-12-29 test).
    expect(csp).toContain("frame-src 'self' blob:");
    expect(csp).toContain('img-src');
    expect(csp).toContain('blob: https://*.supabase.co');
    expect(csp).toContain("style-src 'self' 'unsafe-inline' blob:");
    expect(csp).toContain("font-src 'self' blob: data:");
    expect(csp).toContain("media-src 'self' blob:");
    // Scripts stay locked down: no blob:/data:/unsafe-inline script execution.
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toContain('script-src blob:');
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test('sample resources are same-origin and frameable only by Dibacheh itself', () => {
    expect(component).toContain('${prototypeBook.resourceBase}${new URL(href).pathname}');
    expect(component).toContain('book=atomic-habits');
    expect(component).not.toContain('دانلود EPUB</');
    expect(component).toContain('iframe watchdog replayed load');
    expect(component).toContain('securitypolicyviolation');
    expect(main).toContain('!isEpubReaderPrototype');
    expect(prototypeRule.headers).toContainEqual({ key: 'X-Frame-Options', value: 'SAMEORIGIN' });
    expect(
      prototypeRule.headers.find((header: { key: string }) => header.key === 'Content-Security-Policy')?.value,
    ).toContain("frame-ancestors 'self'");
  });

  test('reader uses familiar immersive e-reader gestures without losing selection', () => {
    expect(component).toContain('gesturesEnhancer(createReader)');
    // Built-in Prose swipe needs ~0.9 px/ms; custom short-drag/flick instead.
    expect(component).toContain('panNavigation: false');
    expect(component).toContain('decideSwipe');
    expect(component).toContain('data-testid="reader-swipe-surface"');
    expect(component).toContain("reader.gestures.hooks.register('beforeTapGesture'");
    expect(component).toContain('ratio >= 0.12');
    expect(component).toContain('xRatio >= 0.2 && xRatio <= 0.8');
    expect(component).toContain('data-testid="reader-top-controls"');
    expect(component).toContain('data-testid="reader-bottom-controls"');
    expect(component).toContain('data-testid="reader-slim-progress"');
    expect(component).toContain('settings.lineHeight');
    expect(component).toContain('settings.pageMargin');
  });

  test('prototype route is a fullscreen, non-scrolling reader shell', () => {
    expect(component).toContain('data-testid="epub-reader-fullscreen"');
    expect(component).toContain('fixed inset-0 flex h-dvh flex-col overflow-hidden');
    expect(component).toContain('pb-[max(0.5rem,env(safe-area-inset-bottom))]');
    expect(component).not.toContain('min-h-[520px]');
  });
});
