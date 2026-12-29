/** Reads the CSV that Hevy exports: every set, with exercise names turned into the ones this app knows. */
import type { SetKind, SetLog, WorkoutExercise } from '../domain/types';

export interface HevyDay {
  date: string;
  startedAt: string;
  endedAt: string;
  exercises: WorkoutExercise[];
}

/** Hevy's name → ours, where turning the words round is not enough. */
const NAMES: Record<string, string> = {
  'bench press (barbell)': 'Barbell bench press', 'bench press (dumbbell)': 'Dumbbell bench press', 'bench press (smith machine)': 'Smith machine bench press',
  'incline bench press (barbell)': 'Incline barbell press', 'incline bench press (dumbbell)': 'Incline dumbbell press', 'incline bench press (smith machine)': 'Smith incline press',
  'decline bench press (barbell)': 'Decline barbell bench press', 'chest press (machine)': 'Machine chest press', 'incline chest press (machine)': 'Incline machine press',
  'chest fly (machine)': 'Pec deck', 'butterfly (pec deck)': 'Pec deck', 'chest fly (dumbbell)': 'Dumbbell fly', 'incline chest fly (dumbbell)': 'Incline dumbbell fly',
  'cable fly crossovers': 'Cable fly', 'low cable fly crossovers': 'Low-to-high cable fly', 'chest dip': 'Chest dip', 'chest dip (assisted)': 'Assisted dip machine', 'push up': 'Push-up',
  'lat pulldown (cable)': 'Lat pulldown', 'lat pulldown (machine)': 'Lat pulldown', 'lat pulldown - close grip (cable)': 'Close-grip pulldown', 'reverse grip lat pulldown (cable)': 'Underhand lat pulldown',
  'pull up': 'Pull-up', 'pull up (assisted)': 'Assisted pull-up machine', 'chin up': 'Chin-up', 'chin up (assisted)': 'Assisted chin-up machine',
  'bent over row (barbell)': 'Barbell row', 'dumbbell row': 'One-arm dumbbell row', 'chest supported incline row (dumbbell)': 'Chest-supported dumbbell row',
  'seated cable row - v grip (cable)': 'Seated cable row', 'seated cable row - bar grip': 'Seated cable row', 'seated cable row - bar wide grip': 'Seated cable row', 'seated row (machine)': 'Machine row',
  // Hevy has no plain chest-pad row, so people log that machine as a seal row
  'seal row (dumbbell)': 'Machine row', 'seal row (machine)': 'Machine row', 'chest supported row (machine)': 'Machine row', 'iso-lateral row (machine)': 'Machine row',
  'back extension (weighted hyperextension)': 'Back extension', 'back extension (hyperextension)': 'Back extension', 'reverse grip triceps pushdown': 'Reverse-grip pushdown',
  'straight arm lat pulldown (cable)': 'Straight-arm pulldown', 'rope straight arm pulldown': 'Straight-arm pulldown', 'pullover (dumbbell)': 'Dumbbell pullover', 'deadlift (barbell)': 'Deadlift',
  'overhead press (barbell)': 'Standing overhead press', 'shoulder press (dumbbell)': 'Seated dumbbell shoulder press', 'overhead press (dumbbell)': 'Seated dumbbell shoulder press', 'shoulder press (machine plates)': 'Machine shoulder press',
  'seated shoulder press (machine)': 'Machine shoulder press', 'overhead press (smith machine)': 'Smith seated shoulder press', 'arnold press (dumbbell)': 'Arnold press',
  'lateral raise (dumbbell)': 'Dumbbell lateral raise', 'lateral raise (cable)': 'Cable lateral raise', 'single arm lateral raise (cable)': 'Cable lateral raise', 'lateral raise (machine)': 'Machine lateral raise', 'front raise (dumbbell)': 'Dumbbell front raise', 'front raise (cable)': 'Cable front raise',
  'rear delt reverse fly (machine)': 'Reverse pec deck', 'rear delt reverse fly (dumbbell)': 'Incline rear delt fly', 'rear delt reverse fly (cable)': 'Cable reverse fly', 'face pull': 'Face pull',
  'bicep curl (barbell)': 'Barbell curl', 'bicep curl (dumbbell)': 'Dumbbell curl', 'bicep curl (cable)': 'Cable curl', 'bicep curl (machine)': 'Machine curl', 'ez bar biceps curl': 'EZ-bar curl', 'ez bar bicep curl': 'EZ-bar curl',
  'preacher curl (machine)': 'Machine curl', 'preacher curl (barbell)': 'Preacher curl', 'preacher curl (dumbbell)': 'Dumbbell preacher curl', 'hammer curl (dumbbell)': 'Hammer curl', 'hammer curl (cable)': 'Rope hammer curl', 'cross body hammer curl': 'Cross-body hammer curl',
  'seated incline curl (dumbbell)': 'Incline dumbbell curl', 'behind the back curl (cable)': 'Behind-the-body cable curl', 'concentration curl': 'Concentration curl',
  'triceps pushdown': 'V-bar pushdown', 'triceps rope pushdown': 'Rope pushdown', 'overhead triceps extension (cable)': 'Overhead cable extension', 'triceps extension (dumbbell)': 'Seated dumbbell overhead extension', 'skullcrusher (barbell)': 'Skull crusher', 'skullcrusher (dumbbell)': 'Dumbbell lying extension',
  'bench press - close grip (barbell)': 'Close-grip bench press', 'triceps dip': 'Triceps dip', 'triceps dip (assisted)': 'Assisted dip machine', 'triceps kickback (dumbbell)': 'Dumbbell kickback',
  'squat (barbell)': 'Barbell back squat', 'squat (smith machine)': 'Smith machine squat', 'front squat': 'Front squat', 'goblet squat': 'Goblet squat', 'leg press (machine)': 'Leg press', 'seated leg press (machine)': 'Seated leg press machine', 'leg press horizontal (machine)': 'Seated leg press machine', 'leg extension (machine)': 'Leg extension',
  'seated leg curl (machine)': 'Seated leg curl', 'lying leg curl (machine)': 'Lying leg curl', 'romanian deadlift (barbell)': 'Romanian deadlift', 'romanian deadlift (dumbbell)': 'Dumbbell Romanian deadlift', 'bulgarian split squat': 'Bulgarian split squat', 'hip abduction (machine)': 'Hip abduction machine', 'hip adduction (machine)': 'Hip adduction machine',
  'calf press (machine)': 'Leg press calf raise', 'standing calf raise (smith)': 'Smith machine calf raise', 'seated calf raise': 'Seated calf raise', 'shrug (barbell)': 'Barbell shrug', 'shrug (dumbbell)': 'Dumbbell shrug', 'shrug (smith machine)': 'Smith machine shrug',
  'cable crunch': 'Kneeling cable crunch', 'hanging knee raise': 'Hanging knee raise', 'hanging leg raise': 'Hanging straight leg raise', 'knee raise parallel bars': "Captain's chair leg raise", 'decline crunch': 'Decline crunch', 'cable twist (up to down)': 'Cable twist', 'russian twist (bodyweight)': 'Russian twist',
};
export function hevyName(title: string): string {
  const t = title.trim();
  const hit = NAMES[t.toLowerCase()];
  if (hit) return hit;
  const m = /^(.*?)\s*\((.*)\)$/.exec(t);
  const out = m ? `${m[2]} ${m[1]}` : t;
  return out[0].toUpperCase() + out.slice(1).toLowerCase();
}

export function csvRows(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') cell += s[i++];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { rows.at(-1)!.push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]); }
    else if (ch !== '\r') cell += ch;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.some((c) => c !== ''));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "28 Dec 2026, 20:11" (the clock on his wall) */
function when(x: string): Date | null {
  const m = /^(\d{1,2}) (\w{3})\w* (\d{4}),? (\d{1,2}):(\d{2})/.exec(x.trim());
  if (m && MONTHS.includes(m[2].toLowerCase())) return new Date(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1], +m[4], +m[5]);
  const n = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(x.trim());
  return n ? new Date(+n[1], +n[2] - 1, +n[3], +n[4], +n[5]) : null;
}
const KIND: Record<string, SetKind> = { warmup: 'warmup', dropset: 'drop', failure: 'failure' };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** One entry for each day, oldest first. Several Hevy workouts on one evening are one gym visit. */
export function readHevy(text: string): HevyDay[] {
  const [head, ...rows] = csvRows(text);
  const at = (k: string) => head?.findIndex((h) => h.trim().toLowerCase() === k) ?? -1;
  const col = { ex: at('exercise_title'), start: at('start_time'), end: at('end_time'), kind: at('set_type'), kg: at('weight_kg'), lb: at('weight_lbs'), reps: at('reps'), rpe: at('rpe') };
  if (col.ex < 0 || col.start < 0 || (col.kg < 0 && col.lb < 0)) throw new Error('This is not a Hevy workout file. In Hevy: Settings, Export & Import Data, Export Workouts.');
  const days = new Map<string, { from: Date; to: Date; list: { t: number; name: string; set: SetLog }[] }>();
  const num = (r: string[], i: number) => (i < 0 || !r[i]?.trim() || !Number.isFinite(Number(r[i])) ? null : Number(r[i]));
  for (const r of rows) {
    const from = when(r[col.start] ?? '');
    const reps = num(r, col.reps);
    if (!from || !r[col.ex]?.trim() || !reps || reps < 1 || reps > 200) continue;
    const to = when(r[col.end] ?? '') ?? from;
    const kg = num(r, col.kg) ?? (num(r, col.lb) == null ? null : Math.round(num(r, col.lb)! * 453.59237) / 1000);
    if (kg != null && (kg < 0 || kg > 500)) continue;
    const rpe = num(r, col.rpe);
    const d = iso(from);
    const day = days.get(d) ?? { from, to, list: [] };
    if (from < day.from) day.from = from;
    if (to > day.to) day.to = to;
    day.list.push({ t: from.getTime(), name: hevyName(r[col.ex]), set: { kind: KIND[r[col.kind]] ?? 'work', ...(kg ? { kg } : {}), reps, ...(rpe != null && rpe >= 6 && rpe <= 10 ? { rpe } : {}) } });
    days.set(d, day);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => {
    const by = new Map<string, SetLog[]>();
    for (const x of d.list.sort((a, b) => a.t - b.t)) by.set(x.name, [...(by.get(x.name) ?? []), x.set]);
    return {
      date, startedAt: d.from.toISOString(), endedAt: d.to.toISOString(),
      exercises: [...by].map(([name, setLogs]) => {
        const hard = setLogs.filter((s) => s.kind !== 'warmup');
        const best = [...(hard.length ? hard : setLogs)].sort((a, b) => (b.kg ?? 0) * (1 + b.reps! / 30) - (a.kg ?? 0) * (1 + a.reps! / 30) || b.reps! - a.reps!)[0];
        return { name, sets: hard.length, weightKg: best.kg, reps: best.reps, setLogs };
      }),
    };
  });
}
