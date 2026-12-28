import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

const PATHS: Record<string, ReactNode> = {
  back: <path d="M12.5 4 6.5 10l6 6" />,
  next: <path d="m7.5 4 6 6-6 6" />,
  close: <path d="M5 5l10 10M15 5 5 15" />,
  check: <path d="m4.5 10.5 3.6 3.6 7.4-8" />,
  plus: <path d="M10 4v12M4 10h12" />,
  more: <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth="3" />,
  undo: <path d="M4 8h8a4 4 0 0 1 0 8H8M4 8l3.5-3.5M4 8l3.5 3.5" />,
  play: <path d="M7 4.5v11l8.5-5.5z" fill="currentColor" stroke="none" />,
  today: <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="2.4" fill="currentColor" stroke="none" /></>,
  train: <path d="M3 10h14M5.5 6.5v7M14.5 6.5v7M3 8v4M17 8v4" />,
  heart: <path d="M3 10h3.2l1.6-4 3 8 1.8-4H17" />,
  progress: <path d="m3.5 14.5 4.2-4.2 2.6 2.6 6.2-6.4M12.5 6.5h4v4" />,
  swap: <path d="M4 7h11l-3-3M16 13H5l3 3" />,
};
export function Icon({ n, size = 20 }: { n: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[n]}
    </svg>
  );
}

const R = 46;
const LEN = 2 * Math.PI * R;
/** `of` is what a full ring means. A null value draws an empty ring, never a zero. */
export function Ring({ value, of = 100, color, children, width = 9 }: { value: number | null; of?: number; color: string; children?: ReactNode; width?: number }) {
  const k = value == null ? 0 : Math.min(1, Math.max(0.015, value / of));
  return (
    <span className="face">
      <svg viewBox="0 0 104 104" aria-hidden>
        <circle cx="52" cy="52" r={R} fill="none" stroke="var(--v-track)" strokeWidth={width} />
        {value != null && (
          <circle className="fill" cx="52" cy="52" r={R} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - k)} transform="rotate(-90 52 52)" />
        )}
      </svg>
      <span className={`v-num${value == null ? ' none' : ''}`}>{children}</span>
    </span>
  );
}

/** Counts up to a number when it first shows. The real number is what a screen reader hears and what stays. */
export function Count({ to, dp = 0 }: { to: number; dp?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(0);
  const show = (n: number) => n.toLocaleString('en', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const from = was.current;
    const t0 = performance.now();
    let f = 0;
    const run = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      el.textContent = show(from + (to - from) * (1 - (1 - k) ** 4));
      if (k < 1) f = requestAnimationFrame(run);
      else was.current = to;
    };
    run(t0);
    // If frames never come, the real number still does.
    const safe = window.setTimeout(() => (el.textContent = show(to)), 1200);
    return () => {
      cancelAnimationFrame(f);
      window.clearTimeout(safe);
      el.textContent = show(to);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, dp]);
  return <span ref={ref}>{show(to)}</span>;
}

export function Bar({ value, of, lime }: { value: number; of: number; lime?: boolean }) {
  return (
    <span className={`v-bar${lime ? ' lime' : ''}`}>
      <i className="v-grow" style={{ width: `${of > 0 ? Math.min(100, (value / of) * 100) : 0}%` }} />
    </span>
  );
}

/** Page heading with a way back. */
export function Head({ title, back = '/', right }: { title: string; back?: string | null; right?: ReactNode }) {
  const go = useNavigate();
  return (
    <header className="v-head">
      {back && (
        <button type="button" className="v-round" aria-label="Back" onClick={() => (window.history.state?.idx > 0 ? go(-1) : go(back))}>
          <Icon n="back" />
        </button>
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

/** Bottom sheet. Closes on the backdrop, the button and Escape, and gives focus back. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const all = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a[href], summary')];
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge || document.activeElement === ref.current) {
        if (document.activeElement === ref.current && !e.shiftKey) return;
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    };
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="v-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="v-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} style={{ outline: 'none' }}>
        <div className="v-row">
          <h2>{title}</h2>
          <button type="button" className="v-round" aria-label="Close" onClick={onClose}>
            <Icon n="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** "12 min ago", "yesterday", "3 days ago" */
export function ago(iso: string, now = Date.now()): string {
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** Keep the screen on during a workout or a match. */
export function useAwake() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let off = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock?.request('screen').then((l) => (off ? void l.release() : (lock = l))).catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      off = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

/** While the figures load, or if they cannot. */
export function Waiting({ title, failed, retry }: { title: string; failed: boolean; retry: () => void }) {
  return (
    <div className="v-page">
      <Head title={title} back={null} />
      {failed ? (
        <div className="v-card">
          <h2>Could not work out your figures</h2>
          <p className="v-sub">Your logs are safe on this phone.</p>
          <button type="button" className="v-btn" style={{ marginTop: 12 }} onClick={retry}>Try again</button>
        </div>
      ) : (
        <><div className="v-card" style={{ height: 120, opacity: 0.6 }} /><div className="v-card" style={{ height: 220, opacity: 0.4 }} /></>
      )}
    </div>
  );
}
