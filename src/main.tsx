import {lazy, StrictMode, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const EpubReaderPrototype = lazy(() => import('./prototype/EpubReaderPrototype.tsx'));
const isEpubReaderPrototype =
  new URLSearchParams(window.location.search).get('page') === 'epub-reader-prototype';

// The PWA service worker is registered manually only for the normal app.
// The EPUB prototype must not be controlled or claimed by a service worker
// while Prose Reader is mounting its iframes in Android in-app browsers.
if (!isEpubReaderPrototype && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' });
  });
}

createRoot(document.getElementById('root')!).render(
  isEpubReaderPrototype ? (
      <Suspense
        fallback={
          <main dir="rtl" className="grid min-h-dvh place-items-center bg-neutral-100 px-4 text-center text-neutral-900">
            <p className="font-black">در حال بارگذاری نمونهٔ کتابخوان EPUB…</p>
          </main>
        }
      >
        <EpubReaderPrototype />
      </Suspense>
  ) : (
    <StrictMode>
      <App />
    </StrictMode>
  ),
);
