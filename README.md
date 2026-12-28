# P90 (was Project 85)

Personal birthday transformation mission control. Local-first **PWA** for one person.

**Mission:** 3 Nov 2026 → 15 Jan 2027 · **Target:** 90.0 kg · **Start:** 96.0 kg (6 kg to lose)

**Live PWA:** https://shamikhahmed.github.io/p90/ (also kept at https://shamikhahmed.github.io/project-85/)  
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

## What it does (v1.0)

| Part | What is there |
|------|---------------|
| **Today** | Morning weight and trend, today's session, readiness, next step, calories, protein, steps, water, quick log, meal ideas |
| **Log** | Weight, food, steps, water, workout, sleep, smoking and notes. Say it or type it in one sentence. Undo |
| **Train** | A coach that sets kg and reps for every set and learns from what you lift (`src/coach`), 3D movements (`src/move3d`), routines, live squash scorer, My shape, exercise library, editable week |
| **Progress** | Weight against a 7-day average, forecast, weekly report, consistency calendar, milestones, food and step charts |
| **Body** | Tape measurements, progress photos, BMI, daily burn, body-fat estimate |
| **Health** | Recovery, sleep and strain scores, with the source of every number |
| **Review, History, Motivation, Timeline** | Daily score, every past day, letters and journal |
| **Settings** | Targets, theme, export, backup and restore |

### What it cannot do

| Wanted | State |
|--------|-------|
| Apple Health in the web app | Not possible. Needs the native iPhone build, see `NATIVE_HEALTHKIT.md` |
| Google Health or Fitbit | Through your own P85 Sync server, see `server/README.md` |
| iPhone Home Screen widgets | Started, not finished, see `NATIVE_WIDGETS.md` |

Every version is in `CHANGELOG.md`.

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
- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- [TEST_PLAN.md](./TEST_PLAN.md)
- [DATA_MODEL.md](./DATA_MODEL.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [docs/archive](./docs/archive/), old plans and audits, no longer accurate

## Important limitations

- Clearing browser storage or uninstalling can erase local data — export backups from Settings  
- No cloud sync across devices  
- Wearable imports need native/OAuth work documented above — the app will **not** fake a connection

## Sync server

`server/` is a private Cloudflare Worker that links Google Health, Strava and Apple Health and gives Claude a read-only connector. Setup: [server/README.md](server/README.md).

## Credits

The 3D body is built from the MakeHuman base mesh, released under CC0. Its shape, rig, movements and drawing are this app's own.

## Two addresses

`npm run deploy:pages` updates the old address, which icons already on a phone use. The P90 address is the `p90/` folder of the `shamikhahmed.github.io` repo: build it with `PAGES_BASE=/p90/ npm run build:pages` and copy `dist` there. Update both together.
