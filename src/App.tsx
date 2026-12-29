import {
  AnimatePresence,
  LazyMotion,
  m,
  useReducedMotion,
} from "framer-motion";

import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
// In the main bundle on purpose: as a separate file, one failed download left whole pages invisible.
import motionFeatures from "./lib/motionFeatures";
import { softPop } from "./lib/motion";
import { AppNav, MobileTopBar } from "./components/AppNav";
import { LiveData } from "./v1/Shell";
import { Flow } from "./v1/Flow";
import { Today } from "./v1/Today";
import { CapAutoHealthSync } from "./components/CapAutoHealthSync";
import { CapDeepLinks } from "./components/CapDeepLinks";
import { InstallPwaBanner } from "./components/InstallPwa";
import { NightlyTruthCheck } from "./components/NightlyTruthCheck";
import { AppTour } from "./components/AppTour";
import { toLocalISODate } from "./lib/dates";
import { rolledDate } from "./lib/dayRollover";
import { applyTheme } from "./lib/theme";
import { useAppStore } from "./store/useAppStore";
import "./v1/v1.css";

// Only Today is in the startup bundle; the rest load while the app is idle (and are precached offline).
const insights = () => import("./v1/Insights");
const dataPages = () => import("./v1/Data");
const pages = {
  Dashboard: () =>
    import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })),
  TrainHome: () =>
    import("./v1/TrainHome").then((m) => ({ default: m.TrainHome })),
  Shape: () => import("./v1/Shape").then((m) => ({ default: m.Shape })),
  Gym: () => import("./v1/Gym").then((m) => ({ default: m.Gym })),
  Squash: () => import("./v1/Squash").then((m) => ({ default: m.Squash })),
  Recovery: () => insights().then((m) => ({ default: m.Recovery })),
  Sleep: () => insights().then((m) => ({ default: m.Sleep })),
  BodyAge: () => insights().then((m) => ({ default: m.BodyAge })),
  ProgressHome: () => insights().then((m) => ({ default: m.ProgressHome })),
  YourData: () => dataPages().then((m) => ({ default: m.YourData })),
  More: () => dataPages().then((m) => ({ default: m.More })),
  Log: () => import('./v1/Log').then((m) => ({ default: m.Log })),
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
const Dashboard = lazy(pages.Dashboard);
const TrainHome = lazy(pages.TrainHome);
const Shape = lazy(pages.Shape);
const Squash = lazy(pages.Squash);
const Gym = lazy(pages.Gym);
const Recovery = lazy(pages.Recovery);
const Sleep = lazy(pages.Sleep);
const BodyAge = lazy(pages.BodyAge);
const ProgressHome = lazy(pages.ProgressHome);
const YourData = lazy(pages.YourData);
const More = lazy(pages.More);
const Log = lazy(pages.Log);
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

/** Taps first. The old forms open only for a named part, which the widget and shortcuts still use. */
function LogScreen() {
  return new URLSearchParams(useLocation().search).get("tab") ? <DailyLog /> : <Log />;
}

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
        document.querySelector(".player, .v-live, .v-court")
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
          P<span className="hero-brand-num">90</span>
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
    <LazyMotion features={motionFeatures} strict>
      <Router basename={routerBasename}>
        <div className="app-shell">
          <Flow />
          <CapDeepLinks />
          <CapAutoHealthSync />
          <AppNav />
          <main className="main-content">
            <MobileTopBar />
            <InstallPwaBanner />
            <Suspense fallback={<p className="empty-state muted">Loading…</p>}>
              <Routes>
                <Route path="/" element={<Today key={day} />} />
                <Route path="/day" element={<Dashboard />} />
                <Route path="/recovery" element={<Recovery />} />
                <Route path="/sleep" element={<Sleep />} />
                <Route path="/body-age" element={<BodyAge />} />
                <Route path="/shape" element={<Shape />} />
                <Route path="/gym" element={<Gym />} />
                <Route path="/squash" element={<Squash />} />
                <Route path="/data" element={<YourData />} />
                <Route path="/more" element={<More />} />
                <Route path="/log" element={<LogScreen />} />
                <Route path="/train" element={<TrainHome key={day} />} />
                <Route path="/train/plan" element={<TrainingPage key={day} />} />
                <Route path="/progress" element={<ProgressHome />} />
                <Route path="/progress/all" element={<ProgressPage />} />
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
          <LiveData />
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
