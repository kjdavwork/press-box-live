
import React from 'react';
import ReactDOM from 'react-dom/client';
// V4: the fonts ship with the app (Fontsource) instead of coming from Google
// Fonts, so visitors' browsers don't contact Google. Each file covers Latin,
// Latin Extended (é, ñ, ü…) and Vietnamese; the browser downloads only the
// parts a page uses.
import '@fontsource/archivo/400.css';
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo-narrow/600.css';
import '@fontsource/archivo-narrow/700.css';
import './index.css';
import App from './App';
import { applyEnabledSports } from './utils/links';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// V8: in the single container, only the sports it serves (sports.json). On
// the separate containers that address falls back to index.html, which isn't
// JSON, so every sport stays.
const start = async () => {
  try {
    const r = await fetch('sports.json', { cache: 'no-store' });
    if (r.ok && (r.headers.get('content-type') || '').includes('application/json')) applyEnabledSports((await r.json())?.sports);
  } catch { /* every sport */ }
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
};
start();
