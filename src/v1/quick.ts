/** The + button works on every screen, so what it opens lives outside the pages. */
import { create } from 'zustand';
import type { QuickLogMode } from '../components/QuickLogSheet';
import { loadOverview, type Overview } from '../lib/overview';
import { toLocalISODate } from '../lib/dates';
import { loadCoach, type CoachData } from '../coach/app';

interface QuickState {
  open: boolean;
  mode: QuickLogMode;
  show: (mode?: QuickLogMode) => void;
  hide: () => void;
}
export const useQuick = create<QuickState>((set) => ({
  open: false,
  mode: 'meal',
  show: (mode = 'meal') => set({ open: true, mode }),
  hide: () => set({ open: false }),
}));

interface OverviewState {
  data: Overview | null;
  failed: boolean;
  load: () => Promise<void>;
}
let turn = 0;
export const useOverview = create<OverviewState>((set) => ({
  data: null,
  failed: false,
  load: async () => {
    const mine = ++turn;
    try {
      const data = await loadOverview(toLocalISODate());
      if (mine === turn) set({ data, failed: false });
    } catch {
      if (mine === turn) set({ failed: true });
    }
  },
}));

/** The coach's view of today, worked out again after every log. */
export const useCoach = create<{ data: CoachData | null; load: () => Promise<void> }>((set) => ({
  data: null,
  load: async () => {
    try {
      set({ data: await loadCoach() });
    } catch {
      /* the last one stays */
    }
  },
}));
