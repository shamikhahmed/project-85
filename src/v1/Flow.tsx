import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

type Doc = Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } };
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const loading = () => !!document.querySelector('.main-content > .empty-state');

/**
 * How screens change. Every screen opens at the top; only Back returns to where he was.
 * A tapped card grows into the screen it opens, where the browser can do that.
 */
export function Flow() {
  const at = useLocation();
  const how = useNavigationType();
  const go = useNavigate();
  const seen = useRef(new Map<string, number>());
  const here = useRef('');
  useEffect(() => {
    here.current = at.pathname + at.search;
  }, [at]);

  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);

  useLayoutEffect(() => {
    const memory = seen.current;
    const want = how === 'POP' ? (memory.get(at.key) ?? 0) : 0;
    window.scrollTo(0, want);
    // Going back to a long page that is still filling: try again for a moment, unless he moves it himself.
    let n = 0;
    let raf = 0;
    const again = () => {
      if (want && window.scrollY < want - 2 && n++ < 40) {
        window.scrollTo(0, want);
        raf = requestAnimationFrame(again);
      }
    };
    raf = requestAnimationFrame(again);
    const stop = () => cancelAnimationFrame(raf);
    const keep = () => memory.set(at.key, window.scrollY);
    window.addEventListener('touchstart', stop, { passive: true });
    // Taken before the next screen is drawn, because a short screen would pull the number down.
    document.addEventListener('click', keep, true);
    window.addEventListener('scrollend', keep);
    return () => {
      stop();
      window.removeEventListener('touchstart', stop);
      document.removeEventListener('click', keep, true);
      window.removeEventListener('scrollend', keep);
    };
  }, [at.key, how]);

  useEffect(() => {
    const doc = document as Doc;
    if (!doc.startViewTransition) return;
    const tap = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin || calm() || !a.closest('.app-shell')) return;
      const url = new URL(a.href);
      const hash = url.hash.startsWith('#/');
      // Another page on this site, not a screen of this app
      if (!hash && import.meta.env.BASE_URL !== '/') return;
      const to = hash ? url.hash.slice(1) : url.pathname + url.search;
      e.preventDefault();
      const card = a.matches('.v-card, .v-tile, .v-hero, .v-list > a, .v-go') ? a : null;
      if (card) card.style.viewTransitionName = 'open';
      doc.documentElement.dataset.go = card ? 'card' : 'tab';
      let page: HTMLElement | null = null;
      const t = doc.startViewTransition!(async () => {
        if (card) card.style.viewTransitionName = '';
        flushSync(() => void go(to, { replace: to === here.current }));
        for (let i = 0; loading() && i < 12; i++) await new Promise((r) => setTimeout(r, 25));
        window.scrollTo(0, 0);
        page = card ? document.querySelector<HTMLElement>('.main-content') : null;
        if (page) page.style.viewTransitionName = 'open';
      });
      void t.finished.catch(() => undefined).then(() => {
        if (page) page.style.viewTransitionName = '';
        if (card) card.style.viewTransitionName = '';
        delete doc.documentElement.dataset.go;
      });
    };
    const shell = document.querySelector('.app-shell');
    // Capture on the shell: his own handlers on the link (haptics) still run.
    shell?.addEventListener('click', tap as EventListener);
    return () => shell?.removeEventListener('click', tap as EventListener);
  }, [go]);
  return null;
}
