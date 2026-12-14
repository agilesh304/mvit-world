import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { VibeProvider } from './core/copy/VibeContext';

// the scripts are in: the boot screen (index.html) moves on
(window as unknown as { __boot?: { stage(p: number): void } }).__boot?.stage(38);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VibeProvider>
      <App />
    </VibeProvider>
  </StrictMode>
);
