import { useEffect, useState } from 'react';

export type RouteMatch =
  | { page: 'home' }
  | { page: 'matches' }
  | { page: 'match-detail'; matchId: string }
  | { page: 'roster' }
  | { page: 'player-detail'; slug: string }
  | { page: 'stats' }
  | { page: 'news' }
  | { page: 'club-about' }
  | { page: 'club-gear' }
  | { page: 'club-contact' };

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function parseRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);

  if (parts.length === 0) return { page: 'home' };
  if (parts[0] === 'matches') {
    if (parts[1]) return { page: 'match-detail', matchId: decodeURIComponent(parts[1]) };
    return { page: 'matches' };
  }
  if (parts[0] === 'roster') return { page: 'roster' };
  if (parts[0] === 'players' && parts[1]) {
    return { page: 'player-detail', slug: decodeURIComponent(parts[1]) };
  }
  if (parts[0] === 'stats') return { page: 'stats' };
  if (parts[0] === 'news' || parts[0] === 'media') return { page: 'news' };
  if (parts[0] === 'club') {
    if (parts[1] === 'gear') return { page: 'club-gear' };
    if (parts[1] === 'contact' || parts[1] === 'sponsor') return { page: 'club-contact' };
    return { page: 'club-about' };
  }
  return { page: 'home' };
}

export function trackPageView(path: string, title: string) {
  document.title = title;
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title,
      page_location: window.location.href,
    });
  }
}

export function trackEvent(eventName: string, params?: Record<string, string | number | boolean>) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventName, params || {});
  }
}

export function navigate(to: string) {
  if (window.location.pathname === to) return;
  window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

export function useRouter() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return {
    pathname,
    route: parseRoute(pathname),
    navigate,
  };
}
