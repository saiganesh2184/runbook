import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { ensureSeeded, requestPersistentStorage } from '@/db/seed';

const root = createRoot(document.getElementById('root')!);

if (import.meta.env.DEV) {
  // handy for debugging in the browser console; not included in production builds
  void Promise.all([import('@/db/db'), import('@/db/actions')]).then(([d, a]) => Object.assign(window, { __db: d.db, __actions: a }));
}

async function boot() {
  try {
    await ensureSeeded();
  } catch (e) {
    root.render(
      <div style={{ padding: 32, fontFamily: 'system-ui', maxWidth: 560 }}>
        <h1 style={{ fontSize: 20, fontWeight: 600 }}>Runbook could not open its local database</h1>
        <p style={{ marginTop: 8, color: '#666' }}>
          This usually means the browser is in private mode or storage is disabled for this site. Your data is not lost;
          open Runbook in a normal window. Details: {(e as Error).message}
        </p>
      </div>,
    );
    return;
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  void requestPersistentStorage();
}

void boot();

// Offline support: the service worker caches the app shell, so it opens with no network.
if (import.meta.env.PROD) registerSW({ immediate: true });
