/** Ready-made 6–30 minute sessions for days without the full plan. */
import { atGym, forGym } from './gym';
import type { PlayerExercise } from './workoutPlayer';

export interface QuickMove {
  name: string;
  muscle: string;
  /** "12", "30 sec", "10 each leg" */
  dose: string;
  cue: string;
  /** Weighted move: log kg and reps on the last round */
  logs?: boolean;
}

export interface QuickWorkout {
  id: string;
  title: string;
  minutes: number;
  kit: string;
  when: string;
  /** Straight sets or a circuit (one round of everything, then repeat) */
  style: 'circuit' | 'sets';
  rounds: number;
  restSec: number;
  type: 'strength' | 'other';
  moves: QuickMove[];
}

const m = (name: string, muscle: string, dose: string, cue: string, logs = false): QuickMove => ({ name, muscle, dose, cue, logs });

export const QUICK_WORKOUTS: QuickWorkout[] = [
  {
    id: 'no-time', title: 'No-time day', minutes: 10, kit: 'Nothing', when: 'The day is gone but the streak is not',
    style: 'circuit', rounds: 3, restSec: 10, type: 'strength',
    moves: [
      m('Bodyweight squat', 'Quads, glutes', '12', 'Sit between the heels, chest tall.'),
      m('Push-ups', 'Chest, triceps', '8-12', 'Hands on a bench if the last reps break down.'),
      m('Reverse lunge on the spot', 'Quads, glutes', '6 each leg', 'Step back softly, front heel down.'),
      m('Front plank', 'Core', '30 sec', 'Squeeze glutes. Ribs down.'),
    ],
  },
  {
    id: 'hotel', title: 'Hotel room', minutes: 20, kit: 'Nothing', when: 'Travelling, no gym',
    style: 'circuit', rounds: 3, restSec: 20, type: 'strength',
    moves: [
      m('Push-ups', 'Chest, triceps', '10-20', 'Stop one rep before the hips sag.'),
      m('Split squat', 'Quads, glutes', '12 each leg', 'Slow down, strong up.'),
      m('Glute bridge march', 'Glutes, hamstrings', '10 each leg', 'Hips stay level.'),
      m('Mountain climbers', 'Core, conditioning', '30 sec', 'Shoulders over hands.'),
      m('Side plank', 'Obliques', '25 sec', 'Swap sides halfway through the rounds.'),
    ],
  },
  {
    id: 'dumbbells', title: 'Dumbbells only', minutes: 30, kit: 'One pair of dumbbells', when: 'Home, or a packed gym',
    style: 'sets', rounds: 3, restSec: 60, type: 'strength',
    moves: [
      m('Goblet squat, heavy', 'Quads, glutes', '10-12', 'Elbows inside the knees at the bottom.', true),
      m('Dumbbell floor press', 'Chest, triceps', '10-12', 'Elbows touch the floor, pause, press. Kind to the shoulder.', true),
      m('Single-arm dumbbell row', 'Lats, mid-back', '10-12 each', 'Pull to the hip, not the chest.', true),
      m('Dumbbell Romanian deadlift', 'Hamstrings, glutes', '10-12', 'Hips back, weights close to the legs.', true),
      m('Dumbbell lateral raise', 'Side delts', '12-15', 'Lead with the elbows, stop at shoulder height.', true),
    ],
  },
  {
    id: 'machines', title: 'Full body, machines', minutes: 25, kit: 'Gym machines', when: 'One session has to cover everything',
    style: 'sets', rounds: 3, restSec: 60, type: 'strength',
    moves: [
      m('Leg press', 'Quads, glutes', '10-15', 'Lower back stays on the pad.', true),
      m('Chest press machine', 'Chest, triceps', '8-12', 'Handles at mid-chest.', true),
      m('Lat pulldown, wide grip', 'Lats (width)', '8-12', 'Chest up, elbows to the pockets.', true),
      m('Seated leg curl', 'Hamstrings', '10-15', 'Pause at the bottom, slow return.', true),
      m('Lateral raise machine', 'Side delts', '12-15', 'No swing.', true),
    ],
  },
  {
    id: 'arms', title: 'Arms + delts', minutes: 25, kit: 'Cables and dumbbells', when: 'Extra pump, nothing heavy',
    style: 'sets', rounds: 3, restSec: 45, type: 'strength',
    moves: [
      m('Cable lateral raise', 'Side delts', '12-15', 'Cable from behind, thumb slightly down.', true),
      m('Cable curl', 'Biceps', '10-12', 'Elbows still.', true),
      m('Rope pushdown', 'Triceps', '10-12', 'Spread the rope at the bottom.', true),
      m('Rope hammer curl', 'Brachialis, forearm', '12', 'Neutral grip all the way.', true),
      m('Face pull', 'Rear delts', '15', 'To eye level, thumbs back.', true),
    ],
  },
  {
    id: 'core', title: 'Core', minutes: 12, kit: 'A mat', when: 'After lifting, or at home',
    style: 'circuit', rounds: 3, restSec: 15, type: 'strength',
    moves: [
      m('Dead bug', 'Deep core', '8 each side', 'Lower back pressed down.'),
      m('Side plank', 'Obliques', '25 sec', 'Swap sides each round.'),
      m('Reverse crunch', 'Lower abs', '12', 'Curl the hips up, do not swing.'),
      m('Front plank', 'Core', '40 sec', 'Breathe. Glutes tight.'),
    ],
  },
  {
    id: 'court-legs', title: 'Court legs', minutes: 20, kit: 'Nothing', when: 'No court today. Not the day before leg day',
    style: 'circuit', rounds: 3, restSec: 30, type: 'strength',
    moves: [
      m('Skater hops', 'Glutes, balance', '8 each side', 'Stick every landing for a second.'),
      m('Forward lunge', 'Quads, glutes', '8 each leg', 'Reach as if for a drop shot, then push back.'),
      m('Cossack squat', 'Inner thighs, glutes', '6 each side', 'Only as deep as the heel allows.'),
      m('Single-leg calf raise', 'Calves', '12 each leg', 'Full stretch at the bottom.'),
      m('Side plank hip adduction', 'Inner thighs', '15 sec each', 'Groin insurance. Top leg on a bench.'),
    ],
  },
  {
    id: 'shoulder', title: 'Shoulder care', minutes: 12, kit: 'A light band', when: 'Any day, best before pressing or squash',
    style: 'sets', rounds: 2, restSec: 30, type: 'other',
    moves: [
      m('Band pull-apart', 'Rear delts, mid-back', '15', 'Arms straight at chest height.'),
      m('Band external rotation', 'Rotator cuff', '12 each arm', 'Elbow pinned to your side.'),
      m('Band face pull', 'Rear delts', '15', 'Pull to eye level, thumbs back.'),
      m('Wall scap push-up', 'Serratus', '10', 'Only the shoulder blades move.'),
    ],
  },
  {
    id: 'mobility', title: 'Mobility', minutes: 10, kit: 'A mat', when: 'Rest days, or stiff from the desk',
    style: 'circuit', rounds: 2, restSec: 10, type: 'other',
    moves: [
      m("World's greatest stretch", 'Hips, upper back', '4 each side', 'Elbow down, then rotate up.'),
      m('Inchworm', 'Hamstrings, shoulders', '6', 'Walk out, pause, walk back.'),
      m('90/90 hip opener', 'Hips', '6 each side', 'Rotate knees side to side.'),
      m('Kneeling lat stretch', 'Lats, upper back', '30 sec', 'Sit back, arms long, chest sinks.'),
      m('Kneeling hip flexor stretch', 'Hip flexors', '30 sec each', 'Squeeze the back glute.'),
    ],
  },
  {
    id: 'after-squash', title: 'After squash', minutes: 6, kit: 'Nothing', when: 'Straight off court, or that evening',
    style: 'sets', rounds: 1, restSec: 10, type: 'other',
    moves: [
      m('Calf stretch on a wall', 'Calves', '30 sec each', 'Back knee straight, heel down.'),
      m('Kneeling hip flexor stretch', 'Hip flexors', '30 sec each', 'Squeeze the back glute.'),
      m('Figure-4 glute stretch', 'Glutes', '30 sec each', 'Pull the thigh in.'),
      m('Hamstring stretch', 'Hamstrings', '30 sec each', 'Long spine, soft knee.'),
      m('Lat stretch', 'Lats', '30 sec each', 'The racket side may need longer.'),
    ],
  },
];

export const quickTitle = (w: QuickWorkout) => `Quick · ${w.title}`;

/** Player steps. A circuit becomes one entry per move per round, so the rounds alternate. */
export function quickPlayerExercises(w: QuickWorkout): PlayerExercise[] {
  const rest = `${w.restSec} sec.`;
  const toEx = (q: QuickMove, sets: string[][]): PlayerExercise => ({
    name: q.name, media: null, muscle: q.muscle, sets, rest, cue: q.cue, logs: !!q.logs,
  });
  const label = (i: number) => `${w.style === 'circuit' ? 'Round' : 'Set'} ${i + 1} of ${w.rounds}`;
  if (w.style === 'sets') {
    return w.moves.map((q) => toEx(q, Array.from({ length: w.rounds }, (_, i) => [label(i), q.dose, ''])));
  }
  return Array.from({ length: w.rounds }, (_, i) => w.moves.map((q) => toEx(q, [[label(i), q.dose, '']]))).flat();
}

/** The ready-made sessions with only what his gym has. */
export const quickForGym = (): QuickWorkout[] =>
  QUICK_WORKOUTS.map((w) => {
    if (w.moves.every((q) => atGym(q.name))) return w;
    return { ...w, kit: /band/i.test(w.kit) ? 'Light cables at the gym' : w.kit, moves: w.moves.map((q) => (atGym(q.name) ? q : { ...q, name: forGym(q.name), cue: /band/i.test(q.name) ? 'Very light and slow.' : q.cue })) };
  });
