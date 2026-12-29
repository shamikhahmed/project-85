import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { setupPwa } from './pwa';

setupPwa((reloadPage) => {
  window.dispatchEvent(new CustomEvent('p85-pwa-update', { detail: reloadPage }));
});

// A new version can replace page files while the app is open: reload once to pick it up.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('p85-chunk-reload') ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem('p85-chunk-reload', String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

// The shareable preview fills an empty browser with made-up numbers. Never part of the real app.
if (import.meta.env.VITE_PREVIEW) await import('./preview/start').then((m) => m.startPreview());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
