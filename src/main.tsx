import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { VibeProvider } from './core/copy/VibeContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VibeProvider>
      <App />
    </VibeProvider>
  </StrictMode>
);
