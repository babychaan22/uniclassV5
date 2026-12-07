// src/lib/errorTracking.js
//
// Error tracking initialization for production monitoring.
// Supports Sentry, LogRocket, or custom reporters.

import { setErrorReporter } from '@/components/PageErrorBoundary';

let isInitialized = false;

// This function uses a string import that Vite won't analyze at build time.
// The import is only evaluated at runtime in production.
function loadSentry() {
  // eslint-disable-next-line no-new-func
  return Function('return import("@sentry/react")')();
}

function loadLogRocket() {
  // eslint-disable-next-line no-new-func
  return Function('return import("logrocket")')();
}

export function initErrorTracking(options = {}) {
  if (isInitialized) {
    console.warn('[errorTracking] Already initialized, skipping');
    return;
  }

  const { dsn, environment = 'development', release, integrations = [] } = options;

  if (!dsn) {
    console.log('[errorTracking] No DSN provided, error tracking disabled');
    return;
  }

  // Only initialize in production
  if (environment !== 'production') {
    console.log('[errorTracking] Skipping initialization in non-production environment');
    return;
  }

  // Dynamic import to avoid bundling Sentry in development
  loadSentry().then((Sentry) => {
    Sentry.init({
      dsn,
      environment,
      release,
      integrations: [
        Sentry.browserTracingIntegration(),
        Sentry.replayIntegration(),
        ...integrations,
      ],
      tracesSampleRate: 0.1,
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
    });

    setErrorReporter((error, errorInfo) => {
      Sentry.captureException(error, {
        extra: {
          componentStack: errorInfo?.componentStack,
        },
      });
    });

    isInitialized = true;
    console.log('[errorTracking] Sentry initialized');
  }).catch((err) => {
    console.error('[errorTracking] Failed to load Sentry:', err);
  });
}

export function initLogRocketTracking(appId) {
  if (isInitialized) {
    console.warn('[errorTracking] Already initialized, skipping');
    return;
  }

  loadLogRocket().then((LogRocket) => {
    LogRocket.init(appId);

    setErrorReporter((error, errorInfo) => {
      LogRocket.captureException(error, {
        extra: {
          componentStack: errorInfo?.componentStack,
        },
      });
    });

    isInitialized = true;
    console.log('[errorTracking] LogRocket initialized');
  }).catch((err) => {
    console.error('[errorTracking] Failed to load LogRocket:', err);
  });
}

export function initCustomTracking(reporter) {
  if (isInitialized) {
    console.warn('[errorTracking] Already initialized, skipping');
    return;
  }

  setErrorReporter(reporter);
  isInitialized = true;
  console.log('[errorTracking] Custom reporter initialized');
}