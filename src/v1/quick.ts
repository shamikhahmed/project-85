/** The + button works on every screen, so what it opens lives outside the pages. */
import { create } from 'zustand';
import type { QuickLogMode } from '../components/QuickLogSheet';
import { loadOverview, type Overview } from '../lib/overview';
import { toLocalISODate } from '../lib/dates';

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
