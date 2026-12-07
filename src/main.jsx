import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

// Importing supabaseClient has a side-effect: it sets globalThis.__B44_DB__
// to the Supabase-backed `db` wrapper, so every page that does
// `const db = globalThis.__B44_DB__` continues working without changes.
import '@/api/supabaseClient';

import ErrorBoundary from '@/components/ErrorBoundary';
import { ThemeProvider } from "next-themes";
import { initErrorTracking } from '@/lib/errorTracking';

if ('serviceWorker' in navigator) {
  // A newly activated worker must not replace an open classroom screen. The
  // old controller remains safe for this visit; the newer app loads naturally
  // on the next visit or a teacher's deliberate refresh.
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Initialize error tracking for production
if (import.meta.env.PROD && import.meta.env.VITE_SENTRY_DSN) {
  initErrorTracking({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.VITE_APP_ENV || 'production',
    release: import.meta.env.VITE_APP_VERSION,
  });
} else if (import.meta.env.VITE_LOGROCKET_APP_ID) {
  import('@/lib/errorTracking').then(({ initLogRocketTracking }) => {
    initLogRocketTracking(import.meta.env.VITE_LOGROCKET_APP_ID);
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <App />
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
)