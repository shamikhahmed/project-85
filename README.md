# PROJECT 85

Personal birthday transformation mission control. Local-first **PWA** for one person.

**Mission:** 3 Nov 2026 → 15 Jan 2027 · **Target:** 85.0 kg · **Start:** 96.0 kg (11 kg to lose)

**Live PWA:** https://shamikhahmed.github.io/project-85/  
(iPhone Safari → Share → **Add to Home Screen**)

## Quick start

```bash
npm install
npm run dev
```

### Production / install as PWA

```bash
npm run build
npm run preview
# GitHub Pages (hash routes):
GITHUB_PAGES=1 npm run build && npx gh-pages -d dist -t
```

## What’s in v0.19

**Ritual craft** around logging (not brochure spam): session start/end bursts + lime done-mark, set-complete pops, rest as hero with GO handoff, weekly earned streak (≥3 sessions) + report reveal, soft page enters on Today/Train/Progress. Reduced-motion safe; logging never waits. See `CHANGELOG.md` / `src/lib/motion.ts`.

**Wave 3 UI proofs (tracked):** [`docs/screenshots/v0.19.0-ritual/`](./docs/screenshots/v0.19.0-ritual/) — Today / Log / Progress / Train (iPhone dark).

## What’s in v0.21

New: a **squash week** (chest + biceps, squash, back + triceps, squash, legs) you can **edit in the app**, **squash match log** with record and drills, ten **quick sessions** (6–30 min) and **strength charts** per lift with stall warnings. Progress charts, which had been drawing at zero width, are back. See `CHANGELOG.md`.

## What’s in v0.20

New: the log follows the calendar when the app stays open overnight, **resume a workout** at the exact set, **undo** for quick-logged meals and water, a **backup reminder** on Today, and a startup script about a third of its old size. See `CHANGELOG.md`.

## What’s in v0.18

The builder plans around **cardio the same day** — before lifting it tires the muscles the machine uses (reorders and says so), after lifting it keeps 2–3 reps in the tank and trims a set for long hard blocks. Research-fitted; sources in `CHANGELOG.md` and `src/domain/cardioLoad.ts`.

## What’s in v0.17

New: **muscle builder** (Train → Build) — pick muscles in priority order and how many exercises each; the app picks, orders (fatigue simulation), pairs supersets and prescribes sets, reps, rest and warm-ups. **Exercise library** (Train → Library) with 177 animated exercises. See `CHANGELOG.md`.

## What’s in v0.11

New: **exercise swaps** (busy/broken/pain + DB fallback), **native auto health sync** (launch/resume, 15‑min throttle, Android Health Connect), morning weight/sleep line, step bar, swap insights.

### Earlier (v0.10)

**Train** tab with the full Project New Me plan, weekly missions, Sunday checkpoints, Sunday check-in for Claude, and the PDF plan library (`public/plan/`). Day-specific calories.

### Earlier (v0.9+)

| Area | Status |
|------|--------|
| Today / Log / Progress / Review / History / Settings | Working |
| Physique (separate measurement systems + table & charts) | Working |
| Body Intelligence (BMI / BMR / TDEE estimates) | Working |
| Health Intelligence (profile + honest source status + sync mirror) | Working |
| Motivation / Timeline | Working |
| Manual → `healthRecords` sync | Working in PWA |
| Apple HealthKit live read | **Native Capacitor app only** — see `NATIVE_HEALTHKIT.md` |
| Google Health / Fitbit Air API | **Blocked** — needs OAuth backend (`INTEGRATION_MATRIX.md`) |
| Biological age in years | **Not implemented** (Health Profile only) |
| WidgetKit | Scaffold only (`NATIVE_WIDGETS.md`) |

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server |
| `npm run build` | Icons + typecheck + production build |
| `npm run preview` | Serve production build |
| `npm test` | Vitest |
| `npm run typecheck` | TypeScript |
| `npm run lint` | Oxlint |
| `npx cap sync ios` | Sync web build into native shell (after `cap add ios`) |

## Stack

Vite · React 19 · TypeScript · Dexie · Zustand · Recharts · Framer Motion · vite-plugin-pwa · Capacitor (+ `@capgo/capacitor-health`)

## Docs

- [HEALTH_INTELLIGENCE.md](./HEALTH_INTELLIGENCE.md)
- [NATIVE_HEALTHKIT.md](./NATIVE_HEALTHKIT.md)
- [INTEGRATION_MATRIX.md](./INTEGRATION_MATRIX.md)
- [PRODUCT_ROADMAP.md](./PRODUCT_ROADMAP.md)
- [DATA_MODEL.md](./DATA_MODEL.md)
- [CHANGELOG.md](./CHANGELOG.md)

## Important limitations

- Clearing browser storage or uninstalling can erase local data — export backups from Settings  
- No cloud sync across devices  
- Wearable imports need native/OAuth work documented above — the app will **not** fake a connection  
