import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { VibeProvider } from './core/copy/VibeContext';

// `?teaser=1`: the trailer's page (src/teaser/Compositor.ts: the compositor `npm run trailer` drives, or the rendered film), loaded only when asked for
const teaser = new URLSearchParams(location.search).get('teaser') === '1';

// the scripts are in: the boot screen (index.html) moves on
(window as unknown as { __boot?: { stage(p: number): void } }).__boot?.stage(38);

if (teaser) void import('./teaser/Compositor').then((m) => m.mountTrailer(document.getElementById('root')!));
else
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <VibeProvider>
        <App />
      </VibeProvider>
    </StrictMode>
  );
