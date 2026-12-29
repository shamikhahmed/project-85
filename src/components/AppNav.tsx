import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BottomNav } from '../v1/Shell';
import { Head } from '../v1/parts';

const LINKS: {
  to: string;
  label: string;
  icon: ReactNode;
}[] = [
  {
    to: '/',
    label: 'Today',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="10" cy="10" r="2.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    to: '/log',
    label: 'Log',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M5 15.5l1.2-4.4L13.8 3.5a1.6 1.6 0 012.2 2.2L8.4 13.3 4 14.5l1-1z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: '/train',
    label: 'Train',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M3 10h14M5.5 6.5v7M14.5 6.5v7M3 8v4M17 8v4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    to: '/recovery',
    label: 'Recovery',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path d="M3 10h3.2l1.6-4 3 8 1.8-4H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/data',
    label: 'Your data',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path d="M4 7h11l-3-3M16 13H5l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    to: '/physique',
    label: 'Body',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <circle cx="10" cy="5" r="2.25" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M10 8v4.5M7 9.5l3 1.5 3-1.5M7.5 18l2.5-5.5L12.5 18"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: '/health',
    label: 'Health',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M4 10h3l1.5-3 2 6L13 10h3"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: '/progress',
    label: 'Progress',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M3.5 14.5l4.2-4.2 2.6 2.6 6.2-6.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M12.5 6.5h4v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/motivation',
    label: 'Motivation',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path
          d="M10 3.5l1.6 3.4 3.7.4-2.8 2.5.8 3.6L10 11.8 6.7 13.4l.8-3.6L4.7 7.3l3.7-.4L10 3.5z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: '/timeline',
    label: 'Timeline',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path d="M4 4.5h12M4 10h12M4 15.5h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/discipline',
    label: 'Review',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <rect x="4" y="3.5" width="12" height="13" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 8h6M7 11.5h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/history',
    label: 'History',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <rect x="3.5" y="4.5" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 3.5v2.5M13 3.5v2.5M3.5 9h13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <circle cx="10" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M10 3.5v1.4M10 15.1v1.4M3.5 10h1.4M15.1 10h1.4M5.4 5.4l1 1M13.6 13.6l1 1M14.6 5.4l-1 1M6.4 13.6l-1 1"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

/** The new screens carry their own heading, so the wordmark bar would only push them down. */
const OWN_HEADING = ['/', '/train', '/shape', '/squash', '/recovery', '/sleep', '/body-age', '/progress', '/data', '/more', '/gym'];

const TITLES: Record<string, string> = {
  '/day': 'Today in full', '/log': 'Details', '/progress/all': 'All charts', '/discipline': 'Weekly review', '/physique': 'Measurements', '/body': 'Body numbers',
  '/health': 'All readings', '/motivation': 'Why', '/timeline': 'Timeline', '/history': 'History', '/settings': 'Settings',
};
const PLAN_TITLES: Record<string, string> = { library: 'Exercises', strength: 'Strength', build: 'Build your own', quick: 'Quick workouts', plan: 'My week' };

/** The same heading as every other screen, for the pages that do not carry their own. */
export function MobileTopBar() {
  const { pathname, search } = useLocation();
  const tab = new URLSearchParams(search).get('tab');
  if (OWN_HEADING.includes(pathname) || (pathname === '/log' && !tab)) return null;
  const title = pathname === '/train/plan' ? PLAN_TITLES[tab ?? 'plan'] ?? 'My week' : TITLES[pathname];
  if (!title) return null;
  return <div className="top-bar"><Head title={title} back={pathname === '/train/plan' ? '/train' : pathname === '/log' ? '/log' : '/more'} /></div>;
}

/** Progress and Body share one tab on phones; this switch moves between them. */
export function ProgressSwitch() {
  const location = useLocation();
  const items = [
    { to: '/progress/all', label: 'Charts' },
    { to: '/physique', label: 'Body' },
    { to: '/history', label: 'History' },
  ];
  return (
    <nav className="seg-switch" aria-label="Progress sections">
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          className={() => `seg-item${location.pathname === i.to || (i.to === '/physique' && location.pathname === '/body') ? ' active' : ''}`}
        >
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppNav() {
  return (
    <>
      <aside className="sidebar" aria-label="Primary">
        <div className="sidebar-brand">
          <span className="brand">
            P<span className="hero-brand-num">90</span>
          </span>
          <span className="dim" style={{ fontSize: 'var(--text-caption)' }}>
            Local · private · offline
          </span>
        </div>
        <nav className="sidebar-nav">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon">{l.icon}</span>
              {l.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <BottomNav />
    </>
  );
}
