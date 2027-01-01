import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

// Clean up any legacy Falgus preview service workers and caches without touching unrelated origin data.
if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const reg of registrations) {
          const scope = reg.scope || '';
          const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
          if (
            scope.startsWith(window.location.origin) &&
            (/\/sw\.js(\?|$)/.test(scriptUrl) || /workbox/i.test(scriptUrl) || scriptUrl === '')
          ) {
            void reg.unregister();
          }
        }
      })
      .catch(() => {});
  }
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) => {
        for (const key of keys) {
          if (/^(workbox-|falgus-|vite-pwa)/i.test(key)) {
            void caches.delete(key);
          }
        }
      })
      .catch(() => {});
  }
}

const client = new QueryClient();
const router = createBrowserRouter([{ path: '*', element: <AppErrorBoundary><App /></AppErrorBoundary> }]);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
