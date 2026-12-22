// first: a promo reel's flag becomes its staging params before anything reads the address (Preview and local copies only)
import './reel/boot';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { VibeProvider } from './core/copy/VibeContext';
import { CrashBoundary } from './ui/CrashBoundary';
import { installCrashBox } from './ui/crashBox';

// Preview hosts only: a page error shows a small red box (message, two stack lines, Reload), never a silent blank (ui/crashBox.ts)
installCrashBox();

// `?teaser=1`: the trailer's page (src/teaser/Compositor.ts: the compositor `npm run trailer` drives, or the rendered film), loaded only when asked for;
// `?teaser=film`: the gameplay film's (src/teaser/FilmCompositor.ts, driven by `npm run film`)
const teaserParam = new URLSearchParams(location.search).get('teaser');
const teaser = teaserParam === '1';

// the scripts are in: the boot screen (index.html) moves on
(window as unknown as { __boot?: { stage(p: number): void } }).__boot?.stage(38);

if (teaser) void import('./teaser/Compositor').then((m) => m.mountTrailer(document.getElementById('root')!));
else if (teaserParam === 'film') void import('./teaser/FilmCompositor').then((m) => m.mountFilm(document.getElementById('root')!));
else
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <CrashBoundary>
        <VibeProvider>
          <App />
        </VibeProvider>
      </CrashBoundary>
    </StrictMode>
  );
