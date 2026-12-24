# Design System — PROJECT 85

## Art direction
Premium dark wellness × Apple restraint × editorial metrics × precise charts.

Brand signal: **PROJECT** + lime **85**. Most UI stays neutral; lime (`#C4F36B`) marks progress and primary actions only.

## Surfaces
| Token | Value | Use |
|-------|-------|-----|
| `--bg-deep` | `#0B0D10` | Page |
| `--bg-elevated` | `#12151A` | Panels |
| `--bg-panel` | `#191D24` | Hero / command |
| `--border` | `#282E38` | Separators |

## Typography
System stack only (SF on Apple). No Google Fonts. No bundled SF Pro files.

```css
font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
```

Tabular numerals via `font-variant-numeric: tabular-nums`. Rem scale respects text-size prefs.

## Components
`panel`, `panel-hero`, `MetricChip`, `ProgressRing`, Quick Log sheet, bottom nav, toast, badges.

## Themes
Dark default. Light + system in Settings. In light, lime becomes `#486818` so small words stay readable.

## Wide windows
From 1180 px, `.page-cols` puts Today and Progress in two columns. Never stretch one phone column across a computer.

## Motion
Short ease-out transitions; Framer for sheets + ritual beats (session start/end, set-complete flash, rest hero, rest→next handoff, weekly earned reveal, page enter on Today/Train/Progress). Helpers in `src/lib/motion.ts`. Logging is never gated on animation. `prefers-reduced-motion` → durations collapse to 0.

## Principles
1. One focal point per screen  
2. Useful next action always visible on Today  
3. Charts never invent missing data  
4. Touch ≥ 44px; safe-area aware  
5. No manipulative streaks or neon chrome  

## Honesty in chrome
- Progress ring shows **awaiting scale** (dashed track) until the first weigh-in — never a misleading 0% “failure”.
- Incomplete food logs stay labelled provisional / estimated; blank ≠ zero.
- Prefer flat charcoal surfaces + restrained lime over glow, dual gradients, and nested card grids. 
