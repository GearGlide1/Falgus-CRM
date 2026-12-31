import { useEffect } from 'react';
import { t } from '../i18n';

/**
 * Warns on both tab close/reload (beforeunload) and in-app link clicks when a form has unsaved edits.
 * Works with BrowserRouter (no data router required).
 */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const link = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('tel:') ||
        href.startsWith('mailto:') ||
        href.startsWith('https://wa.me/') ||
        link.target === '_blank'
      ) {
        return;
      }
      const nextUrl = new URL(link.href, window.location.origin);
      if (
        nextUrl.origin === window.location.origin &&
        nextUrl.pathname !== window.location.pathname
      ) {
        const leave = window.confirm(t('You have unsaved changes. Leave this page?'));
        if (!leave) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleClick, true);
    };
  }, [dirty]);
}
