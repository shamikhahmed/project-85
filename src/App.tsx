import {
  AnimatePresence,
  LazyMotion,
  m,
  useReducedMotion,
} from "framer-motion";

const loadMotion = () => import("./lib/motionFeatures").then((r) => r.default);
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  HashRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { softPop } from "./lib/motion";
import { AppNav, MobileTopBar } from "./components/AppNav";
import { CapAutoHealthSync } from "./components/CapAutoHealthSync";
import { CapDeepLinks } from "./components/CapDeepLinks";
import { InstallPwaBanner } from "./components/InstallPwa";
import { NightlyTruthCheck } from "./components/NightlyTruthCheck";
import { AppTour } from "./components/AppTour";
import { Dashboard } from "./pages/Dashboard";
import { toLocalISODate } from "./lib/dates";
import { rolledDate } from "./lib/dayRollover";
import { applyTheme } from "./lib/theme";
import { useAppStore } from "./store/useAppStore";

// Only Today is in the startup bundle; the rest load while the app is idle (and are precached offline).
const pages = {
  DailyLog: () =>
    import("./pages/DailyLog").then((m) => ({ default: m.DailyLog })),
  ProgressPage: () =>
    import("./pages/ProgressPage").then((m) => ({ default: m.ProgressPage })),
  DisciplinePage: () =>
    import("./pages/DisciplinePage").then((m) => ({
      default: m.DisciplinePage,
    })),
  HistoryPage: () =>
    import("./pages/HistoryPage").then((m) => ({ default: m.HistoryPage })),
  SettingsPage: () =>
    import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
  BodyMapPage: () =>
    import("./pages/BodyMapPage").then((m) => ({ default: m.BodyMapPage })),
  BodyIntelligencePage: () =>
    import("./pages/BodyIntelligencePage").then((m) => ({
      default: m.BodyIntelligencePage,
    })),
  MotivationPage: () =>
    import("./pages/MotivationPage").then((m) => ({
      default: m.MotivationPage,
    })),
  TimelinePage: () =>
    import("./pages/TimelinePage").then((m) => ({ default: m.TimelinePage })),
  HealthIntelligencePage: () =>
    import("./pages/HealthIntelligencePage").then((m) => ({
      default: m.HealthIntelligencePage,
    })),
  TrainingPage: () =>
    import("./pages/TrainingPage").then((m) => ({ default: m.TrainingPage })),
};
const DailyLog = lazy(pages.DailyLog);
const ProgressPage = lazy(pages.ProgressPage);
const DisciplinePage = lazy(pages.DisciplinePage);
const HistoryPage = lazy(pages.HistoryPage);
const SettingsPage = lazy(pages.SettingsPage);
const BodyMapPage = lazy(pages.BodyMapPage);
const BodyIntelligencePage = lazy(pages.BodyIntelligencePage);
const MotivationPage = lazy(pages.MotivationPage);
const TimelinePage = lazy(pages.TimelinePage);
const HealthIntelligencePage = lazy(pages.HealthIntelligencePage);
const TrainingPage = lazy(pages.TrainingPage);

export default function App() {
  const init = useAppStore((s) => s.init);
  const ready = useAppStore((s) => s.ready);
  const error = useAppStore((s) => s.error);
  const toast = useAppStore((s) => s.toast);
  const setToast = useAppStore((s) => s.setToast);
  const toastUndo = useAppStore((s) => s.toastUndo);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const settings = useAppStore((s) => s.settings);
  const reduce = useReducedMotion();
  const toastMotion = softPop(reduce);

  useEffect(() => {
    void init();
  }, [init]);

  // Coming back on a new day: re-render every page for it and move the log to it.
  const [day, setDay] = useState(() => toLocalISODate());
  const lastDay = useRef(toLocalISODate());
  useEffect(() => {
    const check = () => {
      // Never swap the plan under a running workout; the next return to the app catches up.
      if (
        document.visibilityState !== "visible" ||
        document.querySelector(".player")
      )
        return;
      const today = toLocalISODate();
      if (today === lastDay.current) return;
      const { selectedDate, setDate } = useAppStore.getState();
      const moved = rolledDate(selectedDate, lastDay.current, today);
      lastDay.current = today;
      setDay(today);
      if (moved) void setDate(moved);
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      for (const load of Object.values(pages))
        void load().catch(() => undefined);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [ready]);

  useEffect(() => {
    if (settings) applyTheme(settings.theme);
  }, [settings]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toastUndo ? 6000 : 2800);
    return () => window.clearTimeout(t);
  }, [toast, toastUndo, setToast]);

  if (!ready) {
    return (
      <div className="empty-state boot">
        <h2>
          PROJECT <span className="hero-brand-num">85</span>
        </h2>
        <p className="muted">Opening your private mission…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state panel" style={{ margin: 24 }}>
        <h2>Can’t reach local storage</h2>
        <p>{error}</p>
        <p className="muted">
          Private browsing or a full disk can block IndexedDB. Try a normal
          browser profile, free some space, then reopen the app.
        </p>
      </div>
    );
  }

  // GitHub Pages has no server rewrite for SPA paths — use HashRouter when base ≠ /
  const useHash = import.meta.env.BASE_URL !== "/";
  const Router = useHash ? HashRouter : BrowserRouter;
  const routerBasename = useHash
    ? undefined
    : import.meta.env.BASE_URL === "/"
      ? undefined
      : import.meta.env.BASE_URL.replace(/\/$/, "");

  return (
    <LazyMotion features={loadMotion} strict>
      <Router basename={routerBasename}>
        <div className="app-shell">
          <CapDeepLinks />
          <CapAutoHealthSync />
          <AppNav />
          <main className="main-content">
            <MobileTopBar />
            <InstallPwaBanner />
            <Suspense fallback={<p className="empty-state muted">Loading…</p>}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/log" element={<DailyLog />} />
                <Route path="/train" element={<TrainingPage key={day} />} />
                <Route path="/progress" element={<ProgressPage />} />
                <Route path="/discipline" element={<DisciplinePage />} />
                <Route path="/physique" element={<BodyMapPage />} />
                <Route path="/body" element={<BodyIntelligencePage />} />
                <Route path="/health" element={<HealthIntelligencePage />} />
                <Route path="/motivation" element={<MotivationPage />} />
                <Route path="/timeline" element={<TimelinePage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
          <NightlyTruthCheck />
          <AppTour />
          <AnimatePresence>
            {toast && (
              <m.div
                key={toast}
                className="toast"
                role="status"
                initial={
                  typeof toastMotion.initial === "object"
                    ? { ...toastMotion.initial, x: "-50%" }
                    : { x: "-50%" }
                }
                animate={{ ...toastMotion.animate, x: "-50%" }}
                exit={
                  typeof toastMotion.exit === "object"
                    ? { ...toastMotion.exit, x: "-50%" }
                    : { opacity: 0, x: "-50%" }
                }
                transition={toastMotion.transition}
              >
                {toast}
                {toastUndo && (
                  <button
                    type="button"
                    className="toast-undo"
                    onClick={() => {
                      // A toast on its way out must not undo twice.
                      if (useAppStore.getState().toastUndo !== toastUndo)
                        return;
                      setToast(null);
                      void toastUndo()
                        .then(refreshDay)
                        .then(() => setToast("Undone"))
                        .catch(() =>
                          setToast("Could not undo. Check it in Log."),
                        );
                    }}
                  >
                    Undo
                  </button>
                )}
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </Router>
    </LazyMotion>
  );
}
