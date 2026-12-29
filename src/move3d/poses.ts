/** Every movement as two or three body positions plus the kit it uses. Metres, degrees. */
import type { LegPose, Pose, V3 } from './rig';

export type Muscle = 'chest' | 'frontDelt' | 'sideDelt' | 'rearDelt' | 'biceps' | 'triceps' | 'forearms' | 'lats' | 'midBack' | 'traps' | 'lowerBack' | 'abs' | 'obliques' | 'glutes' | 'quads' | 'hamstrings' | 'adductors' | 'calves';
export interface Part {
  at: V3;
  size: V3;
  /** Pitch, degrees */
  tilt?: number;
  kind: 'pad' | 'steel';
  /** Round bar along x (size = [length, thickness, –]) */
  round?: boolean;
}
export interface Move3D {
  a: Pose;
  b: Pose;
  /** Muscles lit: 1 is the main one */
  on: Partial<Record<Muscle, number>>;
  gear?: { kind: 'barbell' | 'dumbbells' | 'one' | 'bar' | 'ez' | 'rope' | 'handles' | 'racket'; plate?: number; /** Cable runs from here to the hands */ cable?: V3; /** One pulley each side */ each?: boolean; /** One cable, to the first hand */ single?: boolean; /** Machine arm: a steel lever from this pivot to each hand */ lever?: V3 };
  /** Barbell on the back */
  back?: boolean;
  frame?: Part[];
  /** Parts that ride on the shins or feet: a leg-press sled, a roller */
  ride?: 'sled' | 'plate' | 'kneePad' | 'backPad' | 'shinPad' | 'heelPad';
  /** Camera: degrees round from the front, degrees up, distance, and the point looked at */
  cam: { yaw: number; pitch?: number; dist?: number; look?: V3 };
  /** Seconds for one rep */
  secs?: number;
  /** Both ends are part of the movement (walking): no slow way down */
  even?: boolean;
}

const D = Math.PI / 180;
const stand: LegPose = { foot: [0.17, 0.078, 0], out: 12 };
const down: V3 = [-0.12, -1, 0];
const IN: V3 = [-1, 0, 0];
const OUT: V3 = [1, 0, 0];
const FWD: V3 = [0, 0, 1];
/** A pad behind the back of someone leaning by `lean`. */
const backPad = (hip: V3, lean: number, len = 0.78, gap = 0.155): Part => {
  const l = lean * D;
  const up: V3 = [0, Math.cos(l), Math.sin(l)];
  const front: V3 = [0, -Math.sin(l), Math.cos(l)];
  return { at: [0, hip[1] + up[1] * (len / 2 - 0.04) - front[1] * gap, hip[2] + up[2] * (len / 2 - 0.04) - front[2] * gap], size: [0.3, len, 0.07], tilt: lean, kind: 'pad' };
};
const seatPad = (y: number, z = 0.12, len = 0.42): Part => ({ at: [0, y, z], size: [0.36, 0.07, len], kind: 'pad' });
const post = (x: number, z: number, h: number): Part => ({ at: [x, h / 2, z], size: [0.05, h, 0.05], kind: 'steel' });
const foot = (z: number, w = 0.5): Part => ({ at: [0, 0.02, z], size: [w, 0.04, 0.07], kind: 'steel' });
const barAt = (y: number, z: number, w = 1.1): Part => ({ at: [0, y, z], size: [w, 0.034, 0], kind: 'steel', round: true });

const flatHip: V3 = [0, 0.575, 0.32];
const flatLegs: LegPose = { foot: [0.27, 0.078, 0.72], pole: [0.25, 1, 0.35], out: 14 };
const FLAT: Part[] = [{ at: [0, 0.42, -0.16], size: [0.3, 0.08, 1.16], kind: 'pad' }, post(0, 0.3, 0.38), post(0, -0.55, 0.38), foot(0.3), foot(-0.55)];
const incHip: V3 = [0, 0.6, 0.12];
const incLegs: LegPose = { foot: [0.27, 0.078, 0.56], pole: [0.25, 0.8, 0.6], out: 14 };
const INCLINE: Part[] = [backPad(incHip, -52), seatPad(0.44, 0.2), post(0, 0.2, 0.42), post(0, -0.42, 0.62), foot(0.25), foot(-0.45)];
const sitHip: V3 = [0, 0.62, 0];
const sitLegs: LegPose = { foot: [0.24, 0.078, 0.44], pole: [0.2, 0.6, 1], out: 12 };
const SEAT: Part[] = [backPad(sitHip, -8), seatPad(0.46, 0.06), post(0, 0.04, 0.43), foot(0.24), foot(-0.2)];
const BENCH: Part[] = [seatPad(0.46, 0.04), post(0, 0.04, 0.43), foot(0.2), foot(-0.12)];
const RAIL: Part[] = [barAt(1.12, 0.5, 0.9), post(0.42, 0.5, 1.12), post(-0.42, 0.5, 1.12), foot(0.5, 1)];
const WALL: Part[] = [{ at: [0, 1.05, 0.68], size: [1.5, 2.1, 0.06], kind: 'pad' }];
const soft = (over: Partial<Pose>): Pose => ({ hip: [0, 0.985, -0.02], lean: 4, leg: stand, arm: { upper: down, fore: down }, ...over });

const squatA: Pose = { hip: [0, 0.99, -0.01], lean: 6, leg: { foot: [0.2, 0.078, 0], pole: [0.45, 0, 1], out: 20 }, arm: { hand: [0.36, 1.46, -0.13], pole: [0.3, -1, -0.5], grip: IN }, squeeze: 14 };
const squatB: Pose = { ...squatA, hip: [0, 0.5, -0.29], lean: 40, bend: -8, head: -18, arm: { hand: [0.36, 1.0, -0.03], pole: [0.3, -1, -0.6], grip: IN } };
const lungeLegs = (front: V3, back: V3): Pick<Pose, 'leg' | 'legR'> => ({ leg: { foot: front, pole: [0.1, 0.1, 1], out: 4 }, legR: { foot: back, pole: [-0.05, -0.3, 1], toe: 48, out: 0 } });

const RAILS = (z: number): Part[] => [post(0.7, z, 2.15), post(-0.7, z, 2.15), { at: [0, 2.13, z], size: [1.45, 0.05, 0.05], kind: 'steel' }, { at: [0.7, 0.03, z], size: [0.07, 0.06, 0.9], kind: 'steel' }, { at: [-0.7, 0.03, z], size: [0.07, 0.06, 0.9], kind: 'steel' }];
const decHip: V3 = [0, 0.74, 0.3];
const decLegs: LegPose = { foot: [0.14, 0.42, 0.86], pole: [0.1, 1, 0.5], toe: 10, out: 4 };
const DECLINE: Part[] = [{ at: [0, 0.505, -0.12], size: [0.3, 0.08, 1.1], tilt: -18, kind: 'pad' }, post(0, 0.32, 0.56), post(0, -0.5, 0.32), foot(0.32), foot(-0.5), { at: [0, 0.62, 0.72], size: [0.5, 0.11, 0], kind: 'pad', round: true }, { at: [0, 0.36, 0.8], size: [0.5, 0.11, 0], kind: 'pad', round: true }];
const ARMPAD: Part[] = [...BENCH, { at: [0, 0.86, 0.34], size: [0.56, 0.07, 0.34], tilt: 40, kind: 'pad' }, post(0, 0.42, 0.78), foot(0.42)];
const calfArm = (y: number) => ({ hand: [0.36, y, -0.12] as V3, pole: [0.3, -1, -0.5] as V3, grip: IN });

export const MOVES3D = {
  benchPress: {
    on: { chest: 1, triceps: 0.5, frontDelt: 0.45 }, gear: { kind: 'barbell', plate: 0.2 }, frame: FLAT, cam: { yaw: 52, pitch: 20, look: [0, 0.68, 0] },
    a: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 12, arm: { hand: [0.4, 0.79, 0.0], pole: [0.8, -0.75, 0.35], grip: IN } },
    b: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 8, arm: { hand: [0.38, 1.2, -0.12], pole: [0.9, -0.3, 0.3], grip: IN } },
  },
  dumbbellPress: {
    on: { chest: 1, triceps: 0.45, frontDelt: 0.45 }, gear: { kind: 'dumbbells' }, frame: FLAT, cam: { yaw: 52, pitch: 20, look: [0, 0.68, 0] },
    a: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 12, arm: { hand: [0.46, 0.76, -0.02], pole: [0.8, -0.8, 0.3], grip: [-1, 0, -0.25] } },
    b: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 6, arm: { hand: [0.16, 1.2, -0.12], pole: [0.95, -0.2, 0.2], grip: IN } },
  },
  inclinePress: {
    on: { chest: 1, frontDelt: 0.6, triceps: 0.45 }, gear: { kind: 'dumbbells' }, frame: INCLINE, cam: { yaw: 48, pitch: 14, look: [0, 0.82, -0.05] },
    a: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 12, arm: { hand: [0.44, 1.03, 0.02], pole: [0.8, -0.9, -0.1], grip: [-1, 0, -0.2] } },
    b: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 5, arm: { hand: [0.14, 1.53, -0.06], pole: [0.95, -0.35, 0.1], grip: IN } },
  },
  chestMachine: {
    on: { chest: 1, triceps: 0.45, frontDelt: 0.4 }, gear: { kind: 'handles', lever: [0.5, 1.62, -0.2] }, frame: [...SEAT, { at: [0, 1.62, -0.24], size: [1.04, 0.06, 0.06], kind: 'steel' }, post(0.5, -0.24, 1.62), post(-0.5, -0.24, 1.62)], cam: { yaw: 48, pitch: 10, look: [0, 0.85, 0.1], dist: 3.2 },
    a: { hip: sitHip, lean: -8, leg: sitLegs, squeeze: 14, arm: { hand: [0.42, 0.98, 0.16], pole: [0.85, -0.35, -0.7], grip: IN } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, squeeze: 2, arm: { hand: [0.24, 0.98, 0.52], pole: [0.95, -0.3, 0], grip: IN } },
  },
  pecDeck: {
    on: { chest: 1, frontDelt: 0.3 }, gear: { kind: 'handles', lever: [0.2, 1.92, -0.06] }, frame: [...SEAT, { at: [0, 1.92, -0.12], size: [0.5, 0.07, 0.2], kind: 'steel' }, { at: [0, 0.96, -0.36], size: [0.07, 1.92, 0.07], kind: 'steel' }, { at: [0, 1.92, -0.28], size: [0.07, 0.07, 0.2], kind: 'steel' }], cam: { yaw: 34, pitch: 9, look: [0, 0.95, 0.05], dist: 3.3 },
    a: { hip: sitHip, lean: -8, leg: sitLegs, squeeze: 14, arm: { hand: [0.72, 1.12, 0.14], pole: [0.5, -0.5, -1], grip: [0, 1, 0] } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, squeeze: -4, arm: { hand: [0.07, 1.12, 0.52], pole: [1, -0.1, -0.2], grip: [0, 1, 0] } },
  },
  pushUp: {
    on: { chest: 1, triceps: 0.55, frontDelt: 0.45, abs: 0.3 }, cam: { yaw: 58, pitch: 18, look: [0, 0.3, -0.35], dist: 3.5 },
    a: { hip: [0, 0.27, -0.32], lean: 86, head: -24, leg: { foot: [0.1, 0.12, -1.24], pole: [0, -1, 0.05], toe: 78, out: 0 }, squeeze: 14, arm: { hand: [0.3, 0.02, 0.12], pole: [0.8, 0.5, -0.7], flat: FWD } },
    b: { hip: [0, 0.46, -0.32], lean: 74, head: -20, leg: { foot: [0.1, 0.12, -1.24], pole: [0, -1, 0.05], toe: 72, out: 0 }, squeeze: 2, arm: { hand: [0.3, 0.02, 0.12], pole: [0.8, 0.2, -0.6], flat: FWD } },
  },
  dip: {
    on: { chest: 1, triceps: 0.8, frontDelt: 0.45 }, gear: { kind: 'handles' }, frame: [{ at: [0.3, 1.0, 0.0], size: [0.045, 0.045, 0.6], kind: 'steel' }, { at: [-0.3, 1.0, 0.0], size: [0.045, 0.045, 0.6], kind: 'steel' }, post(0.3, -0.28, 1.0), post(-0.3, -0.28, 1.0)], cam: { yaw: 45, pitch: 8, look: [0, 1.03, 0], dist: 3.5 },
    a: { hip: [0, 0.86, -0.1], lean: 24, head: -10, leg: { thigh: [0.08, -1, -0.05], shin: [0, -0.35, -1], toe: 60 }, arm: { hand: [0.3, 1.02, 0.02], pole: [0.35, 0.2, -1], grip: FWD } },
    b: { hip: [0, 1.17, -0.04], lean: 12, leg: { thigh: [0.08, -1, 0.02], shin: [0, -0.4, -1], toe: 60 }, arm: { hand: [0.3, 1.02, 0.02], pole: [0.4, 0, -1], grip: FWD } },
  },
  fly: {
    on: { chest: 1, frontDelt: 0.35 }, gear: { kind: 'handles', cable: [1.15, 1.95, -0.25], each: true }, cam: { yaw: 28, pitch: 6, look: [0, 1.05, 0], dist: 3.3 },
    a: soft({ lean: 12, squeeze: 12, arm: { hand: [0.74, 1.3, 0.12], pole: [0.3, -0.25, -1], grip: [0.15, 0.55, 1] } }),
    b: soft({ lean: 12, squeeze: -6, arm: { hand: [0.07, 1.02, 0.5], pole: [1, 0.25, -0.35], grip: [0.05, 0.75, 0.65] } }),
  },
  overheadPress: {
    on: { frontDelt: 1, sideDelt: 0.8, triceps: 0.5 }, gear: { kind: 'dumbbells' }, frame: SEAT, cam: { yaw: 34, pitch: 6, look: [0, 0.98, 0] },
    a: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.42, 1.2, 0.05], pole: [0.7, -1, 0.15], grip: [-1, 0, -0.1] } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.15, 1.83, -0.05], pole: [1, -0.1, 0.1], grip: IN } },
  },
  lateralRaise: {
    on: { sideDelt: 1, traps: 0.25 }, gear: { kind: 'dumbbells' }, cam: { yaw: 24, pitch: 5, look: [0, 1.0, 0] },
    a: soft({ lean: 6, arm: { upper: [0.22, -1, 0.04], fore: [0.12, -1, 0.2], grip: FWD } }),
    b: soft({ lean: 6, arm: { upper: [1, -0.05, 0.2], fore: [0.96, -0.12, 0.38], grip: [-0.25, 0, 1] } }),
  },
  cableLateral: {
    on: { sideDelt: 1, traps: 0.2 }, gear: { kind: 'handles', cable: [-0.8, 0.12, 0.3] }, cam: { yaw: 24, pitch: 5, look: [0, 1.0, 0] },
    a: soft({ lean: 4, armR: { hand: [-0.27, 0.98, 0.1], pole: [-1, 0, -0.6], grip: FWD }, arm: { upper: [0.1, -1, 0.12], fore: [-0.35, -1, 0.3], grip: [0.2, 0, 1] } }),
    b: soft({ lean: 4, armR: { hand: [-0.27, 0.98, 0.1], pole: [-1, 0, -0.6], grip: FWD }, arm: { upper: [1, -0.05, 0.2], fore: [0.96, -0.12, 0.36], grip: [-0.25, 0, 1] } }),
  },
  frontRaise: {
    on: { frontDelt: 1, chest: 0.2 }, gear: { kind: 'dumbbells' }, cam: { yaw: 50, pitch: 5, look: [0, 1.0, 0.1] },
    a: soft({ arm: { upper: [0.14, -1, 0.05], fore: [0.02, -1, 0.2], grip: IN } }),
    b: soft({ arm: { upper: [0.08, 0.05, 1], fore: [-0.02, 0.02, 1], grip: IN } }),
  },
  reverseFly: {
    on: { rearDelt: 1, midBack: 0.6 }, gear: { kind: 'dumbbells' }, cam: { yaw: 142, pitch: 22, look: [0, 0.95, 0.1] },
    a: { hip: [0, 0.88, -0.2], lean: 68, bend: -4, head: -24, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [0.12, -1, 0.05], fore: [-0.05, -1, 0.12], grip: FWD } },
    b: { hip: [0, 0.88, -0.2], lean: 68, bend: -4, head: -24, squeeze: 20, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [1, 0.16, 0.12], fore: [0.97, -0.12, 0.28], grip: FWD } },
  },
  facePull: {
    on: { rearDelt: 1, midBack: 0.6, traps: 0.35 }, gear: { kind: 'rope', cable: [0, 1.62, 1.5] }, cam: { yaw: 130, pitch: 8, look: [0, 1.05, 0.2], dist: 3.3 },
    a: soft({ lean: -2, arm: { hand: [0.06, 1.52, 0.6], pole: [1, -0.2, 0], grip: [0, 1, 0.1] } }),
    b: soft({ lean: -5, squeeze: 22, arm: { hand: [0.26, 1.66, 0.12], pole: [1, -0.05, -0.55], grip: [-0.3, 0.6, -0.7] } }),
  },
  curl: {
    on: { biceps: 1, forearms: 0.4 }, gear: { kind: 'dumbbells' }, cam: { yaw: 38, pitch: 5, look: [0, 1.0, 0.05] },
    a: soft({ arm: { upper: [0.12, -1, 0.02], fore: [0.1, -1, 0.12], grip: OUT } }),
    b: soft({ arm: { upper: [0.1, -1, 0.16], fore: [0.02, 0.86, 0.5], grip: OUT } }),
  },
  barbellCurl: {
    on: { biceps: 1, forearms: 0.4 }, gear: { kind: 'ez', plate: 0.11 }, cam: { yaw: 40, pitch: 5, look: [0, 1.0, 0.05] },
    a: soft({ arm: { hand: [0.2, 0.84, 0.17], pole: [0.25, 0, -1], grip: [1, 0.15, 0] } }),
    b: soft({ arm: { hand: [0.2, 1.36, 0.3], pole: [0.2, -1, 0.05], grip: [1, 0.15, 0] } }),
  },
  inclineCurl: {
    on: { biceps: 1, forearms: 0.3 }, gear: { kind: 'dumbbells' }, frame: [backPad(sitHip, -38), seatPad(0.46, 0.12), post(0, 0.12, 0.43), post(0, -0.34, 0.6), foot(0.2), foot(-0.36)], cam: { yaw: 58, pitch: 6, look: [0, 0.8, -0.05] },
    a: { hip: sitHip, lean: -38, head: 14, leg: sitLegs, arm: { upper: [0.14, -1, -0.06], fore: [0.12, -1, 0.06], grip: OUT } },
    b: { hip: sitHip, lean: -38, head: 14, leg: sitLegs, arm: { upper: [0.14, -1, 0.02], fore: [0.04, 0.72, 0.7], grip: OUT } },
  },
  hammerCurl: {
    on: { biceps: 0.8, forearms: 1 }, gear: { kind: 'dumbbells' }, cam: { yaw: 38, pitch: 5, look: [0, 1.0, 0.05] },
    a: soft({ arm: { upper: [0.14, -1, 0.02], fore: [0.1, -1, 0.12], grip: FWD } }),
    b: soft({ arm: { upper: [0.12, -1, 0.14], fore: [0.02, 0.84, 0.55], grip: [0, 0.55, -0.84] } }),
  },
  cableCurl: {
    on: { biceps: 1, forearms: 0.35 }, gear: { kind: 'bar', cable: [0, 0.1, 0.75] }, cam: { yaw: 46, pitch: 5, look: [0, 0.98, 0.15] },
    a: soft({ lean: -1, arm: { hand: [0.18, 0.86, 0.2], pole: [0.25, 0, -1], grip: OUT } }),
    b: soft({ lean: -1, arm: { hand: [0.18, 1.36, 0.3], pole: [0.2, -1, 0.05], grip: OUT } }),
  },
  pushdown: {
    on: { triceps: 1 }, gear: { kind: 'rope', cable: [0, 2.15, 0.5] }, cam: { yaw: 112, pitch: 6, look: [0, 1.15, 0.1], dist: 3.3 },
    a: soft({ lean: 12, arm: { upper: [0.14, -1, 0.1], fore: [-0.18, 0.5, 0.85], grip: [0, 0.85, -0.5] } }),
    b: soft({ lean: 12, arm: { upper: [0.14, -1, 0.02], fore: [0.06, -1, 0.22], grip: [0, 0.2, 1] } }),
  },
  overheadExtension: {
    on: { triceps: 1 }, gear: { kind: 'one' }, frame: SEAT, cam: { yaw: 118, pitch: 8, look: [0, 1.02, 0] },
    a: { hip: sitHip, lean: -6, leg: sitLegs, arm: { hand: [0.055, 1.38, -0.3], pole: [0.35, 1, 0.35], grip: [0.35, 0.94, 0] } },
    b: { hip: sitHip, lean: -6, leg: sitLegs, arm: { hand: [0.055, 1.79, -0.06], pole: [0.6, 0.2, 1], grip: [0.35, 0.94, 0] } },
  },
  skullCrusher: {
    on: { triceps: 1 }, gear: { kind: 'ez', plate: 0.11 }, frame: FLAT, cam: { yaw: 58, pitch: 18, look: [0, 0.75, -0.1] },
    a: { hip: flatHip, lean: -90, leg: flatLegs, arm: { hand: [0.12, 0.86, -0.42], pole: [0.2, 1, 0.1], grip: IN } },
    b: { hip: flatHip, lean: -90, leg: flatLegs, arm: { hand: [0.14, 1.19, -0.22], pole: [0.3, 0.4, 1], grip: IN } },
  },
  pulldown: {
    on: { lats: 1, biceps: 0.45, midBack: 0.45 }, gear: { kind: 'bar', cable: [0, 2.45, 0.16] }, frame: [seatPad(0.46, 0.04), post(0, 0.04, 0.43), { at: [0, 0.72, 0.3], size: [0.5, 0.1, 0.12], kind: 'pad' }, foot(0.3)], cam: { yaw: 146, pitch: 8, look: [0, 1.12, 0.05], dist: 3.5 },
    a: { hip: sitHip, lean: -4, leg: sitLegs, shrug: 6, arm: { hand: [0.36, 1.68, 0.12], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: sitHip, lean: -14, leg: sitLegs, squeeze: 20, shrug: -6, arm: { hand: [0.38, 1.24, 0.12], pole: [0.6, -1, -0.15], grip: IN } },
  },
  pullUp: {
    on: { lats: 1, biceps: 0.5, midBack: 0.45 }, frame: [barAt(2.28, 0.05, 1.3), post(0.64, 0.05, 2.28), post(-0.64, 0.05, 2.28)], cam: { yaw: 150, pitch: 4, look: [0, 1.35, 0], dist: 3.8 },
    a: { hip: [0, 1.16, 0], lean: 2, shrug: 8, leg: { thigh: [0.06, -1, 0.05], shin: [0, -1, -0.45], toe: 40 }, arm: { hand: [0.36, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: [0, 1.6, -0.1], lean: -8, squeeze: 18, shrug: -4, head: -8, leg: { thigh: [0.06, -1, 0.12], shin: [0, -1, -0.6], toe: 40 }, arm: { hand: [0.36, 2.28, 0.05], pole: [0.6, -1, -0.1], grip: IN } },
  },
  row: {
    on: { midBack: 1, lats: 0.8, biceps: 0.45, rearDelt: 0.4 }, gear: { kind: 'handles', cable: [0, 0.62, 1.5] }, frame: [seatPad(0.34, 0, 0.5), post(0, 0, 0.3), { at: [0, 0.3, 0.86], size: [0.5, 0.36, 0.04], tilt: -20, kind: 'steel' }], cam: { yaw: 122, pitch: 14, look: [0, 0.72, 0.25], dist: 3.2 },
    a: { hip: [0, 0.5, -0.02], lean: 10, bend: 8, leg: { foot: [0.14, 0.32, 0.8], pole: [0.2, 1, 0], toe: -20 }, arm: { hand: [0.07, 0.82, 0.66], pole: [0.4, -1, 0], grip: [0, 1, 0.1] } },
    b: { hip: [0, 0.5, -0.02], lean: -6, bend: -6, squeeze: 24, leg: { foot: [0.14, 0.32, 0.8], pole: [0.2, 1, 0], toe: -20 }, arm: { hand: [0.08, 0.72, 0.2], pole: [0.35, -0.3, -1], grip: [0, 1, 0.1] } },
  },
  chestRow: {
    on: { midBack: 1, lats: 0.7, rearDelt: 0.55, biceps: 0.4 }, gear: { kind: 'handles', lever: [0.36, 1.5, 0.62] }, frame: [{ at: [0, 1.5, 0.62], size: [0.76, 0.05, 0.05], kind: 'steel' }, post(0, 0.62, 1.5), { at: [0, 1.0, 0.24], size: [0.28, 0.5, 0.08], tilt: 14, kind: 'pad' }, seatPad(0.46, 0, 0.36), post(0, 0, 0.43), post(0, 0.36, 0.8), foot(0.3), foot(-0.1)], cam: { yaw: 142, pitch: 12, look: [0, 0.85, 0.15] },
    a: { hip: [0, 0.62, -0.04], lean: 14, bend: 4, leg: { foot: [0.3, 0.078, 0.3], pole: [0.5, 0.5, 1] }, arm: { hand: [0.26, 0.96, 0.66], pole: [0.7, -0.7, 0], grip: [-0.4, 0.9, 0] } },
    b: { hip: [0, 0.62, -0.04], lean: 14, bend: -4, squeeze: 24, leg: { foot: [0.3, 0.078, 0.3], pole: [0.5, 0.5, 1] }, arm: { hand: [0.32, 0.92, 0.22], pole: [0.75, -0.2, -1], grip: [-0.4, 0.9, 0] } },
  },
  bentRow: {
    on: { lats: 1, midBack: 0.85, rearDelt: 0.4, biceps: 0.4 }, gear: { kind: 'barbell', plate: 0.2 }, cam: { yaw: 128, pitch: 16, look: [0, 0.85, 0.1] },
    a: { hip: [0, 0.87, -0.24], lean: 56, bend: -4, head: -26, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { hand: [0.27, 0.58, 0.2], pole: [0.4, 0, -1], grip: IN } },
    b: { hip: [0, 0.87, -0.24], lean: 54, bend: -6, head: -26, squeeze: 24, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { hand: [0.27, 0.86, 0.02], pole: [0.55, 0.5, -1], grip: IN } },
  },
  straightArm: {
    on: { lats: 1, triceps: 0.25, abs: 0.2 }, gear: { kind: 'bar', cable: [0, 2.15, 1.0] }, cam: { yaw: 120, pitch: 8, look: [0, 1.1, 0.25], dist: 3.4 },
    a: soft({ lean: 28, hip: [0, 0.96, -0.12], head: -10, arm: { upper: [0.1, 0.35, 1], fore: [0.04, 0.3, 1], grip: IN } }),
    b: soft({ lean: 14, hip: [0, 0.97, -0.08], squeeze: 10, arm: { upper: [0.14, -1, 0.06], fore: [0.06, -1, 0.16], grip: IN } }),
  },
  shrug: {
    on: { traps: 1, forearms: 0.3 }, gear: { kind: 'dumbbells' }, cam: { yaw: 150, pitch: 8, look: [0, 1.05, 0] },
    a: soft({ shrug: -4, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.1], grip: FWD } }),
    b: soft({ shrug: 24, arm: { upper: [0.14, -1, 0], fore: [0.08, -1, 0.1], grip: FWD } }),
  },
  squat: { on: { quads: 1, glutes: 0.7, adductors: 0.4, lowerBack: 0.25 }, back: true, gear: { kind: 'barbell', plate: 0.21 }, cam: { yaw: 42, pitch: 8, look: [0, 0.85, -0.05], dist: 3.5 }, a: squatA, b: squatB, secs: 3.4 },
  hinge: {
    on: { hamstrings: 1, glutes: 0.8, lowerBack: 0.5 }, gear: { kind: 'barbell', plate: 0.21 }, cam: { yaw: 118, pitch: 10, look: [0, 0.8, 0], dist: 3.4 }, secs: 3.4,
    a: soft({ hip: [0, 0.99, -0.02], lean: 0, arm: { hand: [0.26, 0.83, 0.14], pole: [0.4, 0, -1], grip: IN } }),
    b: soft({ hip: [0, 0.9, -0.32], lean: 72, bend: -6, head: -22, arm: { hand: [0.26, 0.45, 0.1], pole: [0.4, 0, -1], grip: IN } }),
  },
  hipThrust: {
    on: { glutes: 1, hamstrings: 0.5 }, gear: { kind: 'barbell', plate: 0.2 }, frame: [{ at: [0, 0.36, -0.6], size: [1.1, 0.1, 0.34], kind: 'pad' }, post(0.4, -0.6, 0.31), post(-0.4, -0.6, 0.31)], cam: { yaw: 62, pitch: 12, look: [0, 0.45, -0.05] },
    a: { hip: [0, 0.27, -0.1], lean: -52, head: 24, leg: { foot: [0.2, 0.078, 0.36], pole: [0.25, 1, 0.3] }, arm: { hand: [0.34, 0.42, 0.06], pole: [0.8, 0, -0.6], grip: IN } },
    b: { hip: [0, 0.5, -0.02], lean: -88, head: 34, leg: { foot: [0.2, 0.078, 0.36], pole: [0.25, 1, 0.3] }, arm: { hand: [0.34, 0.66, 0.06], pole: [0.8, 0, -0.6], grip: IN } },
  },
  lunge: {
    on: { quads: 1, glutes: 0.8, adductors: 0.3 }, gear: { kind: 'dumbbells' }, cam: { yaw: 58, pitch: 8, look: [0, 0.82, 0.05], dist: 3.4 }, secs: 3.2,
    a: { hip: [0, 0.9, 0.02], lean: 6, ...lungeLegs([0.12, 0.078, 0.36], [-0.12, 0.14, -0.38]), arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
    b: { hip: [0, 0.54, 0.0], lean: 10, ...lungeLegs([0.12, 0.078, 0.36], [-0.12, 0.14, -0.46]), arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
  },
  legPress: {
    on: { quads: 1, glutes: 0.6, adductors: 0.35 }, ride: 'sled', frame: [backPad([0, 0.4, -0.2], -48, 0.84), { at: [0, 0.24, -0.04], size: [0.42, 0.08, 0.36], tilt: 12, kind: 'pad' }, foot(-0.5), foot(0.2)], cam: { yaw: 66, pitch: 12, look: [0, 0.72, 0.15], dist: 3.2 }, secs: 3.2,
    a: { hip: [0, 0.42, -0.18], lean: -48, bend: 6, head: 14, leg: { foot: [0.17, 0.82, 0.34], pole: [0.4, 1, -0.6], toe: -132, out: 10 }, arm: { hand: [0.3, 0.36, 0.0], pole: [0.8, 0, -1], grip: FWD } },
    b: { hip: [0, 0.42, -0.18], lean: -48, bend: 6, head: 14, leg: { foot: [0.17, 1.06, 0.48], pole: [0.4, 1, -0.6], toe: -132, out: 10 }, arm: { hand: [0.3, 0.36, 0.0], pole: [0.8, 0, -1], grip: FWD } },
  },
  legExtension: {
    on: { quads: 1 }, ride: 'shinPad', frame: SEAT, cam: { yaw: 58, pitch: 8, look: [0, 0.75, 0.2] },
    a: { hip: sitHip, lean: -10, leg: { thigh: [0.12, 0.03, 1], shin: [0.02, -1, -0.12], toe: -8 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
    b: { hip: sitHip, lean: -12, leg: { thigh: [0.12, 0.05, 1], shin: [0.02, -0.02, 1], toe: -62 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
  },
  legCurl: {
    on: { hamstrings: 1, calves: 0.35 }, ride: 'heelPad', frame: SEAT, cam: { yaw: 104, pitch: 6, look: [0, 0.72, 0.2] },
    a: { hip: sitHip, lean: -10, leg: { thigh: [0.12, 0.05, 1], shin: [0.02, -0.12, 1], toe: -62 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
    b: { hip: sitHip, lean: -10, leg: { thigh: [0.12, 0.05, 1], shin: [0.02, -1, -0.42], toe: 0 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
  },
  calfRaise: {
    on: { calves: 1 }, gear: { kind: 'dumbbells' }, frame: [{ at: [0, 0.05, 0.12], size: [0.6, 0.1, 0.26], kind: 'steel' }], cam: { yaw: 142, pitch: 6, look: [0, 0.92, 0], dist: 3.6 },
    a: { hip: [0, 1.0, 0.02], leg: { foot: [0.13, 0.1, -0.03], toe: -22, out: 4 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.06], grip: FWD } },
    b: { hip: [0, 1.17, 0.04], leg: { foot: [0.13, 0.25, 0.02], toe: 42, out: 4 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.06], grip: FWD } },
  },
  kneeRaise: {
    on: { abs: 1, obliques: 0.45 }, frame: [barAt(2.28, 0.05, 1.3), post(0.64, 0.05, 2.28), post(-0.64, 0.05, 2.28)], cam: { yaw: 40, pitch: 4, look: [0, 1.35, 0], dist: 3.8 },
    a: { hip: [0, 1.16, 0], shrug: 6, leg: { thigh: [0.05, -1, 0.06], shin: [0, -1, -0.1], toe: 40 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: [0, 1.2, 0.02], lean: -22, bend: 34, shrug: 4, leg: { thigh: [0.08, 0.35, 1], shin: [0, -1, 0.1], toe: 20 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
  },
  crunch: {
    on: { abs: 1, obliques: 0.4 }, gear: { kind: 'rope', cable: [0, 2.0, 0.42] }, cam: { yaw: 52, pitch: 10, look: [0, 0.8, 0.05], dist: 3.2 },
    a: { hip: [0, 0.56, -0.1], lean: 4, bend: 4, leg: { thigh: [0.12, -1, 0.12], shin: [0.02, -0.02, -1], toe: 82, out: 0 }, arm: { hand: [0.12, 1.24, 0.24], pole: [0.7, -0.5, 0.7], grip: [0, 1, -0.2] } },
    b: { hip: [0, 0.54, -0.18], lean: 24, bend: 70, head: 16, leg: { thigh: [0.12, -1, 0.3], shin: [0.02, -0.02, -1], toe: 82, out: 0 }, arm: { hand: [0.12, 0.7, 0.42], pole: [0.8, -0.5, 0.4], grip: [0, 0.6, -0.8] } },
  },
  floorCrunch: {
    on: { abs: 1, obliques: 0.35 }, cam: { yaw: 62, pitch: 16, look: [0, 0.3, -0.05], dist: 2.9 },
    a: { hip: [0, 0.12, 0.05], lean: -90, leg: { foot: [0.15, 0.078, 0.5], pole: [0.1, 1, 0.2] }, arm: { hand: [0.12, 0.24, -0.72], pole: [1, 0.2, 0], grip: [-0.3, 0, -1] } },
    b: { hip: [0, 0.12, 0.05], lean: -78, bend: 46, head: 18, leg: { foot: [0.15, 0.078, 0.5], pole: [0.1, 1, 0.2] }, arm: { hand: [0.14, 0.62, -0.42], pole: [1, 0.1, 0.4], grip: [-0.3, -0.5, -0.8] } },
  },
  legRaise: {
    on: { abs: 1, obliques: 0.3 }, cam: { yaw: 62, pitch: 14, look: [0, 0.4, 0.1], dist: 3.2 },
    a: { hip: [0, 0.12, 0], lean: -90, leg: { thigh: [0.06, 0.12, 1], shin: [0, 0.06, 1], toe: 10, out: 0 }, arm: { upper: [0.35, -0.05, 1], fore: [0.05, -0.04, 1], flat: FWD } },
    b: { hip: [0, 0.14, 0], lean: -84, leg: { thigh: [0.06, 1, 0.18], shin: [0, 1, 0.08], toe: -70, out: 0 }, arm: { upper: [0.35, -0.05, 1], fore: [0.05, -0.04, 1], flat: FWD } },
  },
  twist: {
    on: { obliques: 1, abs: 0.5 }, gear: { kind: 'handles', cable: [1.35, 1.25, 0.1] }, cam: { yaw: 14, pitch: 8, look: [0, 1.0, 0.1], dist: 3.3 },
    a: soft({ turn: 18, twist: 34, arm: { hand: [0.32, 1.28, 0.42], pole: [0.6, -1, 0], grip: [0, 1, 0] }, armR: { hand: [0.24, 1.3, 0.46], pole: [-0.6, -1, 0], grip: [0, 1, 0] } }),
    b: soft({ turn: -18, twist: -34, arm: { hand: [-0.24, 1.3, 0.46], pole: [0.6, -1, 0], grip: [0, 1, 0] }, armR: { hand: [-0.32, 1.28, 0.42], pole: [-0.6, -1, 0], grip: [0, 1, 0] } }),
  },
  plank: {
    on: { abs: 1, obliques: 0.6, frontDelt: 0.3 }, cam: { yaw: 60, pitch: 16, look: [0, 0.28, -0.4], dist: 3.4 }, secs: 5,
    a: { hip: [0, 0.31, -0.3], lean: 84, head: -20, leg: { foot: [0.1, 0.12, -1.22], pole: [0, -1, 0.05], toe: 76, out: 0 }, arm: { upper: [0.05, -1, 0.05], fore: [-0.12, -0.05, 1], grip: [0, 1, 0] } },
    b: { hip: [0, 0.325, -0.3], lean: 83, head: -20, leg: { foot: [0.1, 0.12, -1.22], pole: [0, -1, 0.05], toe: 76, out: 0 }, arm: { upper: [0.05, -1, 0.05], fore: [-0.12, -0.05, 1], grip: [0, 1, 0] } },
  },
  // ---- small muscles and machines
  wristCurl: {
    on: { forearms: 1 }, gear: { kind: 'dumbbells' }, frame: BENCH, cam: { yaw: 54, pitch: 12, look: [0, 0.75, 0.2], dist: 2.8 },
    a: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: OUT, wrist: -42 } },
    b: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: OUT, wrist: 40 } },
  },
  wristUp: {
    on: { forearms: 1 }, gear: { kind: 'dumbbells' }, frame: BENCH, cam: { yaw: 54, pitch: 12, look: [0, 0.75, 0.2], dist: 2.8 },
    a: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: IN, wrist: 44 } },
    b: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: IN, wrist: -36 } },
  },
  hipOut: {
    on: { glutes: 1 }, frame: SEAT, cam: { yaw: 24, pitch: 16, look: [0, 0.75, 0.15] },
    a: { hip: sitHip, lean: -8, leg: { thigh: [0.06, 0.02, 1], shin: [0.02, -1, 0.05] }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
    b: { hip: sitHip, lean: -8, leg: { thigh: [0.75, 0.02, 0.8], shin: [0.1, -1, 0.05], out: 38 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
  },
  hipIn: {
    on: { adductors: 1 }, frame: SEAT, cam: { yaw: 24, pitch: 16, look: [0, 0.75, 0.15] },
    a: { hip: sitHip, lean: -8, leg: { thigh: [0.75, 0.02, 0.8], shin: [0.1, -1, 0.05], out: 38 }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
    b: { hip: sitHip, lean: -8, leg: { thigh: [0.06, 0.02, 1], shin: [0.02, -1, 0.05] }, arm: { hand: [0.26, 0.5, 0.04], pole: [0.6, 0, -1], grip: FWD } },
  },
  gluteKick: {
    on: { glutes: 1, hamstrings: 0.45 }, frame: RAIL, cam: { yaw: 112, pitch: 8, look: [0, 0.9, 0], dist: 3.4 },
    a: { hip: [0, 0.97, -0.06], lean: 16, leg: { foot: [0.12, 0.078, 0] }, legR: { thigh: [-0.06, -1, 0.12], shin: [0, -1, -0.2], toe: 10 }, arm: { hand: [0.22, 1.12, 0.5], pole: [0.6, -1, 0], grip: IN } },
    b: { hip: [0, 0.97, -0.06], lean: 24, bend: -6, leg: { foot: [0.12, 0.078, 0] }, legR: { thigh: [-0.08, -0.72, -0.7], shin: [0, -0.62, -0.8], toe: 40 }, arm: { hand: [0.22, 1.12, 0.5], pole: [0.6, -1, 0], grip: IN } },
  },
  pallof: {
    on: { obliques: 1, abs: 0.7 }, gear: { kind: 'handles', cable: [1.35, 1.24, 0.15], single: true }, cam: { yaw: -30, pitch: 8, look: [0, 1.0, 0.1], dist: 3.3 },
    a: soft({ arm: { hand: [0.04, 1.24, 0.22], pole: [0.8, -0.8, 0], grip: [0, 1, 0] } }),
    b: soft({ arm: { hand: [0.04, 1.24, 0.62], pole: [0.8, -0.8, 0], grip: [0, 1, 0] } }),
  },
  seatedCalf: {
    on: { calves: 1 }, gear: { kind: 'dumbbells' }, frame: [...BENCH, { at: [0, 0.04, 0.5], size: [0.6, 0.08, 0.2], kind: 'steel' }], cam: { yaw: 66, pitch: 10, look: [0, 0.7, 0.15] },
    a: { hip: sitHip, lean: 8, leg: { foot: [0.14, 0.1, 0.38], pole: [0.1, 1, 0.6], toe: -16, out: 2 }, arm: { hand: [0.16, 0.66, 0.36], pole: [0.8, 0, -1], grip: IN } },
    b: { hip: sitHip, lean: 8, leg: { foot: [0.14, 0.23, 0.38], pole: [0.1, 1, 0.6], toe: 34, out: 2 }, arm: { hand: [0.16, 0.76, 0.35], pole: [0.8, 0, -1], grip: IN } },
  },
  hackSquat: {
    on: { quads: 1, glutes: 0.55, adductors: 0.3 }, ride: 'backPad', gear: { kind: 'handles' }, frame: [{ at: [0, 0.04, 0.3], size: [0.8, 0.08, 0.5], tilt: 14, kind: 'steel' }, { at: [0.24, 0.95, -0.42], size: [0.05, 1.9, 0.05], tilt: -22, kind: 'steel' }, { at: [-0.24, 0.95, -0.42], size: [0.05, 1.9, 0.05], tilt: -22, kind: 'steel' }], cam: { yaw: 62, pitch: 8, look: [0, 0.9, -0.05], dist: 3.6 }, secs: 3.4,
    a: { hip: [0, 0.98, -0.1], lean: -20, leg: { foot: [0.18, 0.13, 0.26], pole: [0.35, 0, 1], toe: -8, out: 14 }, arm: { upper: [0.45, -0.7, 0.35], fore: [-0.05, 1, 0.25], grip: FWD } },
    b: { hip: [0, 0.58, 0.05], lean: -20, leg: { foot: [0.18, 0.13, 0.26], pole: [0.35, 0.2, 1], toe: -8, out: 14 }, arm: { upper: [0.45, -0.7, 0.35], fore: [-0.05, 1, 0.25], grip: FWD } },
  },
  gobletSquat: {
    on: { quads: 1, glutes: 0.7, adductors: 0.45, abs: 0.2 }, gear: { kind: 'one' }, cam: { yaw: 40, pitch: 8, look: [0, 0.82, 0], dist: 3.4 }, secs: 3.4,
    a: { hip: [0, 0.99, -0.01], lean: 3, leg: { foot: [0.22, 0.078, 0], pole: [0.5, 0, 1], out: 24 }, arm: { hand: [0.055, 1.28, 0.24], pole: [0.5, -1, 0], grip: [0.35, 0.94, 0] } },
    b: { hip: [0, 0.48, -0.24], lean: 28, bend: -8, head: -12, leg: { foot: [0.22, 0.078, 0], pole: [0.5, 0, 1], out: 24 }, arm: { hand: [0.055, 0.86, 0.26], pole: [0.5, -1, 0], grip: [0.35, 0.94, 0] } },
  },
  airSquat: {
    on: { quads: 1, glutes: 0.7, adductors: 0.4 }, cam: { yaw: 42, pitch: 8, look: [0, 0.82, 0], dist: 3.4 }, secs: 3,
    a: { hip: [0, 0.99, -0.01], lean: 4, leg: { foot: [0.2, 0.078, 0], pole: [0.45, 0, 1], out: 20 }, arm: { upper: [0.1, -0.8, 0.5], fore: [0.02, -0.5, 1], flat: FWD } },
    b: { hip: [0, 0.5, -0.29], lean: 38, bend: -6, head: -16, leg: { foot: [0.2, 0.078, 0], pole: [0.45, 0, 1], out: 20 }, arm: { upper: [0.08, 0.05, 1], fore: [0.0, 0.05, 1], flat: FWD } },
  },
  cossack: {
    on: { adductors: 1, quads: 0.8, glutes: 0.5 }, cam: { yaw: 14, pitch: 8, look: [0, 0.75, 0], dist: 3.6 }, secs: 3.4,
    a: { hip: [0, 0.86, -0.04], lean: 8, leg: { foot: [0.5, 0.078, 0], pole: [0.5, 0, 1], out: 22 }, legR: { foot: [-0.5, 0.078, 0], pole: [-0.5, 0, 1], out: -22 }, arm: { hand: [0.05, 1.18, 0.34], pole: [0.8, -0.8, 0], grip: [0, 1, 0] }, armR: { hand: [-0.02, 1.18, 0.36], pole: [-0.8, -0.8, 0], grip: [0, 1, 0] } },
    b: { hip: [0.36, 0.44, -0.16], lean: 34, bend: -4, leg: { foot: [0.5, 0.078, 0], pole: [0.5, 0, 1], out: 26 }, legR: { foot: [-0.5, 0.078, 0], pole: [-0.2, 1, 0.6], out: -10 }, arm: { hand: [0.32, 0.86, 0.36], pole: [0.8, -0.8, 0], grip: [0, 1, 0] }, armR: { hand: [0.26, 0.86, 0.36], pole: [-0.8, -0.8, 0], grip: [0, 1, 0] } },
  },
  stepUp: {
    on: { quads: 1, glutes: 0.85 }, gear: { kind: 'dumbbells' }, frame: [{ at: [0, 0.2, 0.36], size: [0.62, 0.4, 0.4], kind: 'pad' }], cam: { yaw: 64, pitch: 8, look: [0, 1.0, 0.1], dist: 3.9 }, secs: 3.2,
    a: { hip: [0, 0.94, 0.0], lean: 14, leg: { foot: [0.12, 0.478, 0.32], pole: [0.1, 0.3, 1], out: 4 }, legR: { foot: [-0.12, 0.078, -0.08], out: -4 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
    b: { hip: [0, 1.38, 0.3], lean: 4, leg: { foot: [0.12, 0.478, 0.32], pole: [0.1, 0.3, 1], out: 4 }, legR: { foot: [-0.12, 0.5, 0.26], pole: [-0.1, 0.3, 1], out: -4 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
  },
  carry: {
    on: { forearms: 1, traps: 0.8, abs: 0.4 }, gear: { kind: 'dumbbells' }, even: true, secs: 1.5, cam: { yaw: 52, pitch: 6, look: [0, 0.92, 0], dist: 3.4 },
    a: { hip: [0, 0.965, 0], lean: 2, twist: 3, leg: { foot: [0.1, 0.09, 0.26], toe: -14, out: 6 }, legR: { foot: [-0.1, 0.13, -0.3], toe: 32, out: -6 }, arm: { upper: [0.2, -1, 0.02], fore: [0.1, -1, 0.06], grip: FWD } },
    b: { hip: [0, 0.965, 0], lean: 2, twist: -3, leg: { foot: [0.1, 0.13, -0.3], toe: 32, out: 6 }, legR: { foot: [-0.1, 0.09, 0.26], toe: -14, out: -6 }, arm: { upper: [0.2, -1, 0.02], fore: [0.1, -1, 0.06], grip: FWD } },
  },
  tricepsKick: {
    on: { triceps: 1, rearDelt: 0.25 }, gear: { kind: 'dumbbells' }, cam: { yaw: 112, pitch: 12, look: [0, 0.95, 0.05] },
    a: { hip: [0, 0.9, -0.2], lean: 56, bend: -4, head: -22, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [0.16, 0.1, -1], fore: [0.02, -1, 0.1], grip: FWD } },
    b: { hip: [0, 0.9, -0.2], lean: 56, bend: -4, head: -22, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [0.16, 0.1, -1], fore: [0.06, 0.0, -1], grip: [0, -1, 0.1] } },
  },
  pullover: {
    on: { lats: 1, chest: 0.6, triceps: 0.25 }, gear: { kind: 'one' }, frame: FLAT, cam: { yaw: 66, pitch: 16, look: [0, 0.75, -0.15], dist: 3.2 },
    a: { hip: flatHip, lean: -90, bend: -6, leg: flatLegs, arm: { hand: [0.055, 1.18, -0.2], pole: [1, 0.1, 0.2], grip: [0.94, 0, -0.35] } },
    b: { hip: flatHip, lean: -90, bend: -10, leg: flatLegs, arm: { hand: [0.055, 0.86, -0.78], pole: [1, 0.5, 0.2], grip: [0.94, -0.35, 0] } },
  },
  invertedRow: {
    on: { midBack: 1, lats: 0.8, biceps: 0.45, rearDelt: 0.4 }, frame: [barAt(0.98, -0.42, 1.3), post(0.64, -0.42, 0.98), post(-0.64, -0.42, 0.98)], cam: { yaw: 58, pitch: 12, look: [0, 0.5, 0], dist: 3.3 },
    a: { hip: [0, 0.32, 0.05], lean: -80, leg: { foot: [0.1, 0.1, 0.95], pole: [0, 1, 0], toe: -60, out: 4 }, arm: { hand: [0.32, 0.98, -0.42], pole: [0.8, 0.2, 0.4], grip: IN } },
    b: { hip: [0, 0.52, 0.02], lean: -64, squeeze: 22, leg: { foot: [0.1, 0.1, 0.95], pole: [0, 1, 0], toe: -60, out: 4 }, arm: { hand: [0.32, 0.98, -0.42], pole: [0.8, -1, 0.1], grip: IN } },
  },
  pullApart: {
    on: { rearDelt: 1, midBack: 0.7 }, gear: { kind: 'handles' }, cam: { yaw: 146, pitch: 10, look: [0, 1.05, 0.1] },
    a: soft({ arm: { upper: [0.05, -0.12, 1], fore: [-0.04, 0.02, 1], grip: IN } }),
    b: soft({ squeeze: 22, arm: { upper: [1, -0.1, 0.12], fore: [1, 0.0, 0.2], grip: FWD } }),
  },
  rotateOut: {
    on: { rearDelt: 1 }, gear: { kind: 'handles', cable: [-1.25, 1.1, 0.25], single: true }, cam: { yaw: 18, pitch: 10, look: [0, 1.05, 0.05] },
    a: soft({ arm: { upper: [0.1, -1, 0.02], fore: [-0.75, 0.02, 0.7], grip: [0, 1, 0] }, armR: { upper: [-0.4, -1, -0.1], fore: [0.45, -0.5, 0.5], grip: [0.3, 0.4, 0.8] } }),
    b: soft({ arm: { upper: [0.1, -1, 0.02], fore: [0.8, 0.02, 0.6], grip: [0, 1, 0] }, armR: { upper: [-0.4, -1, -0.1], fore: [0.45, -0.5, 0.5], grip: [0.3, 0.4, 0.8] } }),
  },
  // ---- core
  crunchMachine: {
    on: { abs: 1, obliques: 0.35 }, gear: { kind: 'handles' }, frame: SEAT, cam: { yaw: 58, pitch: 8, look: [0, 0.8, 0.1] },
    a: { hip: sitHip, lean: -8, leg: sitLegs, arm: { upper: [0.3, 0.1, 1], fore: [-0.1, 1, -0.4], grip: IN } },
    b: { hip: sitHip, lean: 6, bend: 46, head: 10, leg: sitLegs, arm: { upper: [0.3, -0.75, 0.75], fore: [-0.1, 0.75, 0.6], grip: IN } },
  },
  reverseCrunch: {
    on: { abs: 1, obliques: 0.35 }, cam: { yaw: 62, pitch: 14, look: [0, 0.35, -0.1], dist: 3 },
    a: { hip: [0, 0.12, 0.05], lean: -90, leg: { thigh: [0.06, 0.85, 0.5], shin: [0, -0.45, 1], toe: 20, out: 0 }, arm: { upper: [0.35, -0.05, 1], fore: [0.05, -0.04, 1], flat: FWD } },
    b: { hip: [0, 0.3, -0.02], lean: -128, bend: 36, leg: { thigh: [0.06, 0.55, -0.85], shin: [0, 0.6, 0.6], toe: -20, out: 0 }, arm: { upper: [0.35, -0.1, 1], fore: [0.05, -0.04, 1], flat: FWD } },
  },
  bicycle: {
    on: { obliques: 1, abs: 0.9 }, even: true, secs: 2.2, cam: { yaw: 56, pitch: 18, look: [0, 0.35, 0.05], dist: 3.1 },
    a: { hip: [0, 0.12, 0.05], lean: -82, bend: 38, twist: 26, head: 14, leg: { thigh: [0.06, 0.95, 0.1], shin: [0, -0.1, 1], toe: 20, out: 0 }, legR: { thigh: [-0.05, 0.3, 1], shin: [0, 0.2, 1], toe: 40, out: 0 }, arm: { upper: [0.9, 0.35, -0.2], fore: [-0.75, 0.35, -0.6], grip: [-0.3, 0.2, -1] } },
    b: { hip: [0, 0.12, 0.05], lean: -82, bend: 38, twist: -26, head: 14, leg: { thigh: [0.05, 0.3, 1], shin: [0, 0.2, 1], toe: 40, out: 0 }, legR: { thigh: [-0.06, 0.95, 0.1], shin: [0, -0.1, 1], toe: 20, out: 0 }, arm: { upper: [0.9, 0.35, -0.2], fore: [-0.75, 0.35, -0.6], grip: [-0.3, 0.2, -1] } },
  },
  russianTwist: {
    on: { obliques: 1, abs: 0.7 }, even: true, secs: 2.6, cam: { yaw: 26, pitch: 14, look: [0, 0.42, 0.1], dist: 3 },
    a: { hip: [0, 0.12, -0.05], lean: -36, bend: 14, twist: 44, leg: { foot: [0.12, 0.09, 0.62], pole: [0.1, 1, 0.1] }, arm: { hand: [0.36, 0.46, 0.06], pole: [0.8, -0.6, 0], grip: [0, 1, 0] }, armR: { hand: [0.29, 0.46, 0.12], pole: [-0.4, -1, 0.4], grip: [0, 1, 0] } },
    b: { hip: [0, 0.12, -0.05], lean: -36, bend: 14, twist: -44, leg: { foot: [0.12, 0.09, 0.62], pole: [0.1, 1, 0.1] }, arm: { hand: [-0.29, 0.46, 0.12], pole: [0.4, -1, 0.4], grip: [0, 1, 0] }, armR: { hand: [-0.36, 0.46, 0.06], pole: [-0.8, -0.6, 0], grip: [0, 1, 0] } },
  },
  deadBug: {
    on: { abs: 1, obliques: 0.4 }, secs: 3.4, cam: { yaw: 60, pitch: 18, look: [0, 0.35, 0.05], dist: 3.3 },
    a: { hip: [0, 0.12, 0], lean: -90, leg: { thigh: [0.08, 1, 0.05], shin: [0, 0.02, 1], toe: 10, out: 0 }, legR: { thigh: [-0.08, 1, 0.05], shin: [0, 0.02, 1], toe: 10, out: 0 }, arm: { upper: [0.05, 1, 0.05], fore: [0, 1, 0.05], flat: [0, 1, 0], face: IN }, armR: { upper: [-0.05, 1, 0.05], fore: [0, 1, 0.05], flat: [0, 1, 0], face: OUT } },
    b: { hip: [0, 0.12, 0], lean: -90, leg: { thigh: [0.08, 1, 0.05], shin: [0, 0.02, 1], toe: 10, out: 0 }, legR: { thigh: [-0.05, 0.14, 1], shin: [0, 0.06, 1], toe: 30, out: 0 }, arm: { upper: [0.08, 0.2, -1], fore: [0, 0.1, -1], flat: [0, 0.1, -1], face: IN }, armR: { upper: [-0.05, 1, 0.05], fore: [0, 1, 0.05], flat: [0, 1, 0], face: OUT } },
  },
  sidePlank: {
    on: { obliques: 1, abs: 0.5, glutes: 0.4 }, secs: 4, cam: { yaw: 20, pitch: 12, look: [0.05, 0.35, 0], dist: 3.5 },
    a: { hip: [0, 0.19, 0], roll: 58, leg: { foot: [0.86, 0.13, 0.02], pole: [0, 0, 1], out: 0 }, legR: { foot: [0.86, 0.07, -0.03], pole: [0, 0, 1], out: 0 }, arm: { upper: [0.45, 0.8, 0.1], fore: [0.3, -0.75, 0.5], grip: [0.8, 0, 0.5] }, armR: { upper: [-0.05, -1, 0.02], fore: [0.05, -0.02, 1], grip: [0, 1, 0] } },
    b: { hip: [0, 0.35, 0], roll: 72, leg: { foot: [0.86, 0.13, 0.02], pole: [0, 0, 1], out: 0 }, legR: { foot: [0.86, 0.07, -0.03], pole: [0, 0, 1], out: 0 }, arm: { upper: [0.45, 0.8, 0.1], fore: [0.3, -0.75, 0.5], grip: [0.8, 0, 0.5] }, armR: { upper: [-0.05, -1, 0.02], fore: [0.05, -0.02, 1], grip: [0, 1, 0] } },
  },
  sideAdduct: {
    on: { adductors: 1, obliques: 0.7 }, secs: 4, frame: [{ at: [0.78, 0.38, 0], size: [0.46, 0.08, 0.34], kind: 'pad' }, { at: [0.78, 0.17, 0], size: [0.06, 0.34, 0.06], kind: 'steel' }], cam: { yaw: 20, pitch: 12, look: [0.05, 0.4, 0], dist: 3.5 },
    a: { hip: [0, 0.26, 0], roll: 66, leg: { foot: [0.84, 0.49, 0.02], pole: [0, 0, 1], out: 0 }, legR: { foot: [0.8, 0.1, 0.02], pole: [0, 0, 1], out: 0 }, arm: { upper: [0.45, 0.8, 0.1], fore: [0.3, -0.75, 0.5], grip: [0.8, 0, 0.5] }, armR: { upper: [-0.05, -1, 0.02], fore: [0.05, -0.02, 1], grip: [0, 1, 0] } },
    b: { hip: [0, 0.42, 0], roll: 82, leg: { foot: [0.86, 0.49, 0.02], pole: [0, 0, 1], out: 0 }, legR: { foot: [0.84, 0.3, 0.02], pole: [0, 0, 1], out: 0 }, arm: { upper: [0.45, 0.8, 0.1], fore: [0.3, -0.75, 0.5], grip: [0.8, 0, 0.5] }, armR: { upper: [-0.05, -1, 0.02], fore: [0.05, -0.02, 1], grip: [0, 1, 0] } },
  },
  sideLegRaise: {
    on: { glutes: 1, obliques: 0.3 }, cam: { yaw: 18, pitch: 16, look: [0.05, 0.3, 0], dist: 3.4 },
    a: { hip: [0, 0.17, 0], roll: 88, leg: { thigh: [1, 0.02, 0.02], shin: [1, -0.03, 0], out: 0 }, legR: { thigh: [1, -0.02, 0.02], shin: [1, -0.02, 0], out: 0 }, arm: { hand: [-0.28, 0.03, 0.34], pole: [0, 1, 0.3], flat: [-1, 0, 0.2] }, armR: { upper: [-1, -0.15, 0.15], fore: [-1, 0.0, 0], flat: [-1, 0, 0] } },
    b: { hip: [0, 0.17, 0], roll: 88, leg: { thigh: [0.76, 0.65, 0.02], shin: [0.76, 0.62, 0], out: 0 }, legR: { thigh: [1, -0.02, 0.02], shin: [1, -0.02, 0], out: 0 }, arm: { hand: [-0.28, 0.03, 0.34], pole: [0, 1, 0.3], flat: [-1, 0, 0.2] }, armR: { upper: [-1, -0.15, 0.15], fore: [-1, 0.0, 0], flat: [-1, 0, 0] } },
  },
  sideBend: {
    on: { obliques: 1, abs: 0.3 }, gear: { kind: 'dumbbells' }, even: true, secs: 3.4, cam: { yaw: 10, pitch: 5, look: [0, 1.0, 0] },
    a: soft({ side: -30, arm: { upper: [0.14, -1, 0], fore: [0.1, -1, 0.06], grip: FWD } }),
    b: soft({ side: 30, arm: { upper: [0.14, -1, 0], fore: [0.1, -1, 0.06], grip: FWD } }),
  },
  abWheel: {
    on: { abs: 1, lats: 0.45, obliques: 0.35 }, gear: { kind: 'bar', plate: 0.1 }, cam: { yaw: 66, pitch: 10, look: [0, 0.4, 0.1], dist: 3.3 }, secs: 3.4,
    a: { hip: [0, 0.54, -0.3], lean: 52, bend: 22, head: -16, leg: { foot: [0.12, 0.06, -0.78], pole: [0, -1, 0.6], toe: 82, out: 0 }, arm: { hand: [0.12, 0.12, 0.22], pole: [0.8, 0.2, -0.5], grip: IN } },
    b: { hip: [0, 0.36, 0.06], lean: 76, bend: 4, head: -18, leg: { foot: [0.12, 0.06, -0.72], pole: [0, -1, 0.3], toe: 82, out: 0 }, arm: { hand: [0.12, 0.12, 0.98], pole: [0.8, 0.4, -0.2], grip: IN } },
  },
  bridge: {
    on: { glutes: 1, hamstrings: 0.55 }, cam: { yaw: 64, pitch: 12, look: [0, 0.3, 0], dist: 3 },
    a: { hip: [0, 0.12, 0], lean: -90, leg: { foot: [0.16, 0.078, 0.44], pole: [0.1, 1, 0.2] }, arm: { upper: [0.35, -0.05, 1], fore: [0.05, -0.04, 1], flat: FWD } },
    b: { hip: [0, 0.4, 0.04], lean: -126, bend: 10, head: 26, leg: { foot: [0.16, 0.078, 0.44], pole: [0.1, 1, 0.5] }, arm: { upper: [0.35, -0.1, 1], fore: [0.05, -0.04, 1], flat: FWD } },
  },
  captainChair: {
    on: { abs: 1, obliques: 0.45 }, frame: [{ at: [0, 1.5, -0.2], size: [0.36, 0.7, 0.08], kind: 'pad' }, { at: [0.29, 1.2, 0.1], size: [0.12, 0.06, 0.44], kind: 'pad' }, { at: [-0.29, 1.2, 0.1], size: [0.12, 0.06, 0.44], kind: 'pad' }, post(0.29, -0.24, 1.9), post(-0.29, -0.24, 1.9), foot(-0.24, 0.7)], cam: { yaw: 44, pitch: 5, look: [0, 1.05, 0.1], dist: 3.6 },
    a: { hip: [0, 1.06, 0.0], shrug: 4, leg: { thigh: [0.05, -1, 0.06], shin: [0, -1, -0.08], toe: 36 }, arm: { upper: [0.25, -1, 0], fore: [0, 0.02, 1], grip: [0, 1, 0] } },
    b: { hip: [0, 1.08, 0.04], lean: -16, bend: 24, shrug: 4, leg: { thigh: [0.08, 0.25, 1], shin: [0, -1, 0.1], toe: 20 }, arm: { upper: [0.25, -1, 0], fore: [0, 0.02, 1], grip: [0, 1, 0] } },
  },
  // ---- warm-ups and stretches
  jacks: {
    on: { calves: 0.7, sideDelt: 0.6 }, even: true, secs: 1.1, cam: { yaw: 12, pitch: 5, look: [0, 1.05, 0], dist: 3.9 },
    a: { hip: [0, 0.99, 0], leg: { foot: [0.09, 0.078, 0] }, arm: { upper: [0.3, -1, 0], fore: [0.15, -1, 0.1], flat: [0.15, -1, 0.1], face: IN } },
    b: { hip: [0, 0.93, 0], leg: { foot: [0.4, 0.1, 0], toe: 8, out: 16 }, arm: { upper: [0.75, 1, 0], fore: [-0.1, 1, 0.05], flat: [-0.1, 1, 0], face: FWD } },
  },
  skater: {
    on: { glutes: 1, quads: 0.8 }, even: true, secs: 1.9, cam: { yaw: 10, pitch: 7, look: [0, 0.8, 0], dist: 3.9 },
    a: { hip: [0.26, 0.76, -0.06], lean: 32, twist: -16, head: -14, leg: { foot: [0.36, 0.078, 0], pole: [0.1, 0, 1] }, legR: { foot: [0.12, 0.26, -0.5], pole: [-0.3, -0.2, 1], toe: 44, out: 0 }, arm: { upper: [0.35, -0.8, -0.4], fore: [0.2, -0.5, 0.8], grip: [0, 0.8, 0.5] }, armR: { upper: [-0.1, -0.8, 0.55], fore: [0.65, -0.3, 0.6], grip: [0, 0.9, 0.3] } },
    b: { hip: [-0.26, 0.76, -0.06], lean: 32, twist: 16, head: -14, leg: { foot: [-0.12, 0.26, -0.5], pole: [0.3, -0.2, 1], toe: 44, out: 0 }, legR: { foot: [-0.36, 0.078, 0], pole: [-0.1, 0, 1] }, arm: { upper: [0.1, -0.8, 0.55], fore: [-0.65, -0.3, 0.6], grip: [0, 0.9, 0.3] }, armR: { upper: [-0.35, -0.8, -0.4], fore: [-0.2, -0.5, 0.8], grip: [0, 0.8, 0.5] } },
  },
  climber: {
    on: { abs: 1, quads: 0.5, frontDelt: 0.4 }, even: true, secs: 1.1, cam: { yaw: 66, pitch: 12, look: [0, 0.4, -0.35], dist: 3.5 },
    a: { hip: [0, 0.52, -0.32], lean: 72, head: -20, leg: { foot: [0.1, 0.17, -0.42], pole: [0.1, -0.4, 1], toe: 66, out: 0 }, legR: { foot: [-0.1, 0.12, -1.2], pole: [0, -1, 0.2], toe: 72, out: 0 }, arm: { hand: [0.22, 0.02, 0.14], pole: [0.8, 0.2, -0.6], flat: FWD } },
    b: { hip: [0, 0.52, -0.32], lean: 72, head: -20, leg: { foot: [0.1, 0.12, -1.2], pole: [0, -1, 0.2], toe: 72, out: 0 }, legR: { foot: [-0.1, 0.17, -0.42], pole: [-0.1, -0.4, 1], toe: 66, out: 0 }, arm: { hand: [0.22, 0.02, 0.14], pole: [0.8, 0.2, -0.6], flat: FWD } },
  },
  inchworm: {
    on: { hamstrings: 1, abs: 0.6, frontDelt: 0.3 }, even: true, secs: 4.6, cam: { yaw: 78, pitch: 8, look: [0, 0.5, 0.1], dist: 4.2 },
    a: { hip: [0, 0.93, -0.52], lean: 118, bend: 22, head: 10, leg: { foot: [0.12, 0.09, -0.42], pole: [0, -0.1, 1], toe: 10, out: 2 }, arm: { hand: [0.2, 0.03, 0.04], pole: [0.9, 0.2, -0.3], flat: FWD } },
    b: { hip: [0, 0.48, 0.42], lean: 74, head: -20, leg: { foot: [0.12, 0.12, -0.46], pole: [0, -1, 0.5], toe: 70, out: 2 }, arm: { hand: [0.22, 0.02, 0.88], pole: [0.8, 0.2, -0.6], flat: FWD } },
  },
  greatest: {
    on: { glutes: 0.8, adductors: 0.8, obliques: 0.7, quads: 0.5 }, secs: 5, cam: { yaw: 58, pitch: 12, look: [0, 0.6, -0.05], dist: 3.7 },
    a: { hip: [0, 0.4, 0.0], lean: 58, bend: 6, head: -14, leg: { foot: [0.2, 0.078, 0.42], pole: [0.25, 1, 0.6], out: 6 }, legR: { foot: [-0.12, 0.13, -0.82], pole: [0, -1, 0.3], toe: 56, out: 0 }, arm: { upper: [0.0, -1, 0.15], fore: [-0.35, -0.75, 0.3], grip: FWD }, armR: { hand: [-0.2, 0.03, 0.46], pole: [-0.8, 0.3, -0.5], flat: FWD } },
    b: { hip: [0, 0.4, 0.0], lean: 58, bend: 2, twist: 52, look: 30, leg: { foot: [0.2, 0.078, 0.42], pole: [0.25, 1, 0.6], out: 6 }, legR: { foot: [-0.12, 0.13, -0.82], pole: [0, -1, 0.3], toe: 56, out: 0 }, arm: { upper: [0.65, 0.95, 0.05], fore: [0.3, 1, 0.05], grip: FWD }, armR: { hand: [-0.2, 0.03, 0.46], pole: [-0.8, 0.3, -0.5], flat: FWD } },
  },
  calfStretch: {
    on: { calves: 1 }, secs: 5, frame: WALL, cam: { yaw: 112, pitch: 6, look: [0, 0.95, 0.05], dist: 3.7 },
    a: { hip: [0, 0.92, -0.06], lean: 10, leg: { foot: [0.12, 0.078, 0.3], out: 2 }, legR: { foot: [-0.12, 0.08, -0.42], pole: [0, 0, 1], out: 0, toe: 4 }, arm: { hand: [0.2, 1.34, 0.6], pole: [0.6, -1, 0], flat: [0, 1, 0], face: FWD } },
    b: { hip: [0, 0.86, 0.06], lean: 14, leg: { foot: [0.12, 0.078, 0.3], out: 2 }, legR: { foot: [-0.12, 0.08, -0.42], pole: [0, 0, 1], out: 0, toe: 0 }, arm: { hand: [0.2, 1.34, 0.6], pole: [0.7, -1, -0.2], flat: [0, 1, 0], face: FWD } },
  },
  wallPush: {
    on: { midBack: 0.7, chest: 0.6, frontDelt: 0.3 }, frame: WALL, cam: { yaw: 116, pitch: 8, look: [0, 1.0, 0.1], dist: 3.6 },
    a: { hip: [0, 0.96, -0.03], lean: 16, squeeze: 24, leg: { foot: [0.14, 0.078, -0.24] }, arm: { hand: [0.22, 1.36, 0.6], pole: [0.7, -1, 0], flat: [0, 1, 0], face: FWD } },
    b: { hip: [0, 0.96, -0.03], lean: 12, bend: 8, squeeze: -14, leg: { foot: [0.14, 0.078, -0.24] }, arm: { hand: [0.22, 1.36, 0.6], pole: [0.7, -1, 0], flat: [0, 1, 0], face: FWD } },
  },
  hipFlexor: {
    on: { quads: 1, glutes: 0.3 }, secs: 5, cam: { yaw: 66, pitch: 8, look: [0, 0.65, 0.05], dist: 3.2 },
    a: { hip: [0, 0.53, -0.1], lean: 4, leg: { foot: [0.12, 0.078, 0.42], pole: [0.1, 1, 0.6], out: 2 }, legR: { thigh: [-0.03, -1, 0.02], shin: [0, -0.02, -1], toe: 82, out: 0 }, arm: { hand: [0.14, 0.62, 0.22], pole: [0.8, 0, -1], flat: FWD } },
    b: { hip: [0, 0.47, 0.12], lean: -6, leg: { foot: [0.12, 0.078, 0.42], pole: [0.1, 1, 0.6], out: 2 }, legR: { thigh: [-0.03, -1, -0.5], shin: [0, -0.02, -1], toe: 82, out: 0 }, arm: { hand: [0.14, 0.62, 0.38], pole: [0.8, 0, -1], flat: FWD } },
  },
  figure4: {
    on: { glutes: 1 }, secs: 5, cam: { yaw: 40, pitch: 20, look: [0, 0.35, 0], dist: 3 },
    a: { hip: [0, 0.12, 0], lean: -90, leg: { foot: [0.1, 0.35, 0.62], pole: [0.1, 1, 0] , toe: 6, out: 0 }, legR: { foot: [0.14, 0.5, 0.3], pole: [-1, 0.45, 0.25], out: 50, toe: 0 }, arm: { hand: [0.2, 0.36, 0.0], pole: [0.9, -0.5, 0.2], grip: [-0.35, 0.93, 0] } },
    b: { hip: [0, 0.13, 0], lean: -92, bend: 6, leg: { foot: [0.1, 0.55, 0.42], pole: [0.1, 1, -0.6], toe: 0, out: 0 }, legR: { foot: [0.14, 0.58, 0.06], pole: [-1, 0.45, 0], out: 50, toe: 0 }, arm: { hand: [0.2, 0.36, -0.06], pole: [0.9, -0.5, 0.2], grip: [-0.35, 0.93, 0] } },
  },
  hamStretch: {
    on: { hamstrings: 1, calves: 0.4 }, secs: 5, cam: { yaw: 66, pitch: 14, look: [0, 0.35, 0.2], dist: 3.2 },
    a: { hip: [0, 0.12, -0.2], lean: 2, leg: { thigh: [0.1, 0.0, 1], shin: [0.02, 0.0, 1], toe: -78, out: 2 }, arm: { hand: [0.14, 0.26, 0.24], pole: [0.8, -0.4, 0], flat: FWD } },
    b: { hip: [0, 0.12, -0.2], lean: 34, bend: 30, head: -6, leg: { thigh: [0.1, 0.0, 1], shin: [0.02, 0.0, 1], toe: -78, out: 2 }, arm: { hand: [0.12, 0.24, 0.66], pole: [0.8, 0.1, 0], flat: FWD } },
  },
  latStretch: {
    on: { lats: 1, midBack: 0.35 }, secs: 5, cam: { yaw: 104, pitch: 16, look: [0, 0.35, 0], dist: 3.3 },
    a: { hip: [0, 0.5, -0.28], lean: 74, bend: 6, leg: { foot: [0.14, 0.06, -0.78], pole: [0, -1, 1], toe: 82, out: 0 }, arm: { hand: [0.18, 0.03, 0.44], pole: [0.9, 0.3, 0], flat: FWD } },
    b: { hip: [0, 0.32, -0.55], lean: 92, bend: 8, head: 4, leg: { foot: [0.14, 0.06, -0.78], pole: [0.1, -0.1, 1], toe: 82, out: 0 }, arm: { hand: [0.18, 0.03, 0.44], pole: [0.9, 0.5, 0], flat: FWD } },
  },
  tricepStretch: {
    on: { triceps: 1, lats: 0.4 }, secs: 5, cam: { yaw: 158, pitch: 6, look: [0, 1.15, 0], dist: 3 },
    a: soft({ arm: { upper: [0.35, 1, 0.1], fore: [-0.3, -0.75, -0.6], flat: [-0.2, -1, -0.2], face: FWD }, armR: { hand: [0.12, 1.66, 0.0], pole: [-0.6, 0.2, 0.8], grip: [0, 0.4, 1] } }),
    b: soft({ side: 8, arm: { upper: [0.08, 1, -0.05], fore: [-0.3, -0.85, -0.45], flat: [-0.2, -1, -0.2], face: FWD }, armR: { hand: [0.03, 1.72, -0.04], pole: [-0.6, 0.2, 0.8], grip: [0, 0.4, 1] } }),
  },
  neck: {
    on: { traps: 1 }, even: true, secs: 6, cam: { yaw: 8, pitch: 4, look: [0, 1.35, 0], dist: 2.1 },
    a: soft({ lean: 0, tilt: -46, arm: { upper: [0.24, -1, 0], fore: [0.14, -1, 0.12], grip: FWD } }),
    b: soft({ lean: 0, tilt: 46, arm: { upper: [0.24, -1, 0], fore: [0.14, -1, 0.12], grip: FWD } }),
  },
  ankle: {
    on: { calves: 1 }, even: true, secs: 2.4, cam: { yaw: 58, pitch: 8, look: [0, 0.9, 0.1], dist: 3.5 },
    a: { hip: [0, 0.985, -0.02], lean: 2, legR: { foot: [-0.13, 0.078, 0] }, leg: { thigh: [0.12, -0.62, 0.8], shin: [0, -1, 0.1], toe: -22, out: -16 }, arm: { hand: [0.2, 1.06, 0.02], pole: [1, 0, -0.4], grip: [-0.4, 0, 1] } },
    b: { hip: [0, 0.985, -0.02], lean: 2, legR: { foot: [-0.13, 0.078, 0] }, leg: { thigh: [0.12, -0.62, 0.8], shin: [0, -1, 0.1], toe: 44, out: 30 }, arm: { hand: [0.2, 1.06, 0.02], pole: [1, 0, -0.4], grip: [-0.4, 0, 1] } },
  },
  legSwing: {
    on: { hamstrings: 0.8, quads: 0.6, glutes: 0.5 }, even: true, secs: 1.8, frame: [post(0.52, 0.08, 1.14), { at: [0.52, 0.02, 0.08], size: [0.3, 0.04, 0.3], kind: 'steel' }], cam: { yaw: -76, pitch: 6, look: [0, 0.9, 0], dist: 3.6 },
    a: { hip: [0, 0.985, -0.02], lean: 8, legR: { thigh: [-0.06, -1, -0.5], shin: [0, -0.75, -0.8], toe: 34 }, leg: { foot: [0.12, 0.078, 0] }, arm: { hand: [0.52, 1.1, 0.08], pole: [0.5, -1, -0.6], grip: [0, 1, 0] }, armR: { upper: [-0.2, -1, 0.3], fore: [-0.05, -0.8, 0.6], grip: FWD } },
    b: { hip: [0, 0.985, -0.02], lean: -4, legR: { thigh: [-0.06, -0.55, 1], shin: [0, -0.7, 1], toe: -30 }, leg: { foot: [0.12, 0.078, 0] }, arm: { hand: [0.52, 1.1, 0.08], pole: [0.5, -1, -0.6], grip: [0, 1, 0] }, armR: { upper: [-0.2, -1, -0.35], fore: [-0.05, -1, 0.1], grip: FWD } },
  },
  run: {
    on: { calves: 0.8, quads: 0.7, hamstrings: 0.6, glutes: 0.6 }, even: true, secs: 0.74, cam: { yaw: 66, pitch: 6, look: [0, 0.92, 0], dist: 3.6 },
    a: { hip: [0, 0.96, 0], lean: 10, twist: 12, head: -6, leg: { thigh: [0.02, -0.75, 0.75], shin: [0, -1, -0.25], toe: -4, out: 2 }, legR: { thigh: [-0.02, -0.95, -0.4], shin: [0, -0.25, -1], toe: 60, out: 0 }, arm: { upper: [0.14, -0.7, -0.8], fore: [-0.12, -0.35, 0.9], grip: [0, 0.6, 0.6] }, armR: { upper: [-0.14, -1, 0.35], fore: [0.3, 0.5, 0.85], grip: [0, 0.8, -0.3] } },
    b: { hip: [0, 0.96, 0], lean: 10, twist: -12, head: -6, leg: { thigh: [0.02, -0.95, -0.4], shin: [0, -0.25, -1], toe: 60, out: 0 }, legR: { thigh: [-0.02, -0.75, 0.75], shin: [0, -1, -0.25], toe: -4, out: 2 }, arm: { upper: [0.14, -1, 0.35], fore: [-0.3, 0.5, 0.85], grip: [0, 0.8, -0.3] }, armR: { upper: [-0.14, -0.7, -0.8], fore: [0.12, -0.35, 0.9], grip: [0, 0.6, 0.6] } },
  },
  bike: {
    on: { quads: 1, glutes: 0.5, calves: 0.4 }, even: true, secs: 0.9, frame: [{ at: [0, 0.93, -0.22], size: [0.2, 0.07, 0.26], kind: 'pad' }, { at: [0, 0.5, -0.2], size: [0.05, 0.86, 0.05], kind: 'steel' }, { at: [0, 0.34, 0.16], size: [0.09, 0.16, 0.8], kind: 'steel' }, { at: [0, 0.62, 0.5], size: [0.05, 1.24, 0.05], kind: 'steel' }, barAt(1.24, 0.5, 0.5), foot(-0.25), foot(0.55)], cam: { yaw: 70, pitch: 7, look: [0, 0.88, 0.1], dist: 3.5 },
    a: { hip: [0, 1.02, -0.2], lean: 26, head: -10, leg: { foot: [0.13, 0.52, 0.14], pole: [0.1, 0.4, 1], toe: 4, out: 0 }, legR: { foot: [-0.13, 0.19, 0.1], pole: [-0.1, 0.4, 1], toe: 16, out: 0 }, arm: { hand: [0.2, 1.26, 0.5], pole: [0.6, -1, 0], grip: IN } },
    b: { hip: [0, 1.02, -0.2], lean: 26, head: -10, leg: { foot: [0.13, 0.19, 0.1], pole: [0.1, 0.4, 1], toe: 16, out: 0 }, legR: { foot: [-0.13, 0.52, 0.14], pole: [-0.1, 0.4, 1], toe: 4, out: 0 }, arm: { hand: [0.2, 1.26, 0.5], pole: [0.6, -1, 0], grip: IN } },
  },
  deadHang: {
    on: { lats: 0.8, forearms: 1 }, even: true, secs: 5, frame: [barAt(2.28, 0.05, 1.3), post(0.64, 0.05, 2.28), post(-0.64, 0.05, 2.28)], cam: { yaw: 40, pitch: 4, look: [0, 1.35, 0], dist: 3.8 },
    a: { hip: [0, 1.15, 0.01], lean: 1, shrug: 10, leg: { thigh: [0.05, -1, 0.04], shin: [0, -1, -0.08], toe: 40 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: [0, 1.17, -0.02], lean: 3, shrug: 4, leg: { thigh: [0.05, -1, 0.0], shin: [0, -1, -0.12], toe: 40 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
  },
  armCircle: {
    on: { sideDelt: 1, frontDelt: 0.6, rearDelt: 0.6 }, even: true, secs: 1.6, cam: { yaw: 24, pitch: 6, look: [0, 1.1, 0], dist: 3.3 },
    a: soft({ arm: { upper: [1, 0.22, 0.2], fore: [1, 0.22, 0.2], flat: [1, 0.22, 0.2] } }),
    b: soft({ arm: { upper: [1, -0.22, -0.16], fore: [1, -0.22, -0.16], flat: [1, -0.22, -0.16] } }),
  },
  catCow: {
    on: { lowerBack: 1, midBack: 0.6, abs: 0.5 }, even: true, secs: 5, cam: { yaw: 84, pitch: 10, look: [0, 0.4, 0], dist: 3.1 },
    a: { hip: [0, 0.52, -0.3], lean: 106, bend: -34, head: -34, leg: { foot: [0.12, 0.06, -0.76], pole: [0, -1, 1], toe: 82, out: 0 }, arm: { hand: [0.18, 0.03, 0.26], pole: [0.9, 0.1, -0.5], flat: FWD } },
    b: { hip: [0, 0.54, -0.3], lean: 58, bend: 58, head: 20, leg: { foot: [0.12, 0.06, -0.76], pole: [0, -1, 1], toe: 82, out: 0 }, arm: { hand: [0.18, 0.03, 0.22], pole: [0.9, 0.1, -0.5], flat: FWD } },
  },
  chestStretch: {
    on: { chest: 1, frontDelt: 0.6 }, secs: 5, frame: [post(0.62, 0, 2.1), post(-0.62, 0, 2.1), { at: [0, 2.1, 0], size: [1.29, 0.06, 0.05], kind: 'steel' }], cam: { yaw: 36, pitch: 6, look: [0, 1.02, 0.05], dist: 3.7 },
    a: { hip: [0, 0.97, -0.02], lean: 2, leg: { foot: [0.12, 0.078, 0.2], out: 4 }, legR: { foot: [-0.12, 0.078, -0.2], out: -4 }, arm: { upper: [1, -0.05, 0.1], fore: [0.05, 1, 0.05], flat: [0, 1, 0], face: FWD } },
    b: { hip: [0, 0.95, 0.1], lean: 5, squeeze: 16, leg: { foot: [0.12, 0.078, 0.2], out: 4 }, legR: { foot: [-0.12, 0.09, -0.2], out: -4, toe: 6 }, arm: { upper: [1, 0.02, -0.32], fore: [0.05, 1, -0.05], flat: [0, 1, 0], face: FWD } },
  },
  quadStretch: {
    on: { quads: 1 }, secs: 5, cam: { yaw: -76, pitch: 6, look: [0, 0.95, 0], dist: 3.4 },
    a: { hip: [0, 0.985, -0.01], lean: 3, leg: { foot: [0.1, 0.078, 0] }, legR: { thigh: [-0.05, -1, 0.08], shin: [0, 0.18, -1], toe: 70, out: 0 }, arm: { upper: [0.5, -0.8, 0.5], fore: [0.3, 0.1, 1], grip: [0, 1, 0] }, armR: { hand: [-0.13, 0.66, -0.42], pole: [-0.5, 0, -1], grip: [1, 0, 0.2] } },
    b: { hip: [0, 0.985, 0.0], lean: -2, leg: { foot: [0.1, 0.078, 0] }, legR: { thigh: [-0.05, -1, -0.1], shin: [0, 0.72, -0.7], toe: 70, out: 0 }, arm: { upper: [0.5, -0.8, 0.5], fore: [0.3, 0.1, 1], grip: [0, 1, 0] }, armR: { hand: [-0.13, 0.84, -0.36], pole: [-0.5, 0, -1], grip: [1, 0, 0.2] } },
  },
  hipOpener: {
    on: { glutes: 1, adductors: 0.7 }, even: true, secs: 4.6, cam: { yaw: 24, pitch: 20, look: [0, 0.35, 0.1], dist: 3.1 },
    a: { hip: [0, 0.13, -0.1], lean: -14, leg: { foot: [0.36, 0.07, 0.48], pole: [1, 0.16, 0.1], out: 30 }, legR: { foot: [-0.36, 0.07, 0.48], pole: [1, 0.16, 0.1], out: 30 }, arm: { hand: [0.26, 0.03, -0.44], pole: [0.8, 0.2, -0.6], flat: [0.3, 0, -1] } },
    b: { hip: [0, 0.13, -0.1], lean: -14, leg: { foot: [0.36, 0.07, 0.48], pole: [-1, 0.16, 0.1], out: -30 }, legR: { foot: [-0.36, 0.07, 0.48], pole: [-1, 0.16, 0.1], out: -30 }, arm: { hand: [0.26, 0.03, -0.44], pole: [0.8, 0.2, -0.6], flat: [0.3, 0, -1] } },
  },
  // ---- same lift, its own kit
  tbarRow: {
    on: { midBack: 1, lats: 0.9, rearDelt: 0.4, biceps: 0.4 }, gear: { kind: 'handles', lever: [0.05, 0.08, 1.0] }, frame: [{ at: [0.24, 0.02, -0.02], size: [0.3, 0.04, 0.46], kind: 'steel' }, { at: [-0.24, 0.02, -0.02], size: [0.3, 0.04, 0.46], kind: 'steel' }, foot(0.98, 0.7)], cam: { yaw: 118, pitch: 14, look: [0, 0.78, 0.2], dist: 3.3 },
    a: { hip: [0, 0.89, -0.26], lean: 54, bend: -4, head: -24, leg: { foot: [0.22, 0.118, -0.02], out: 10 }, arm: { hand: [0.24, 0.6, 0.22], pole: [0.4, 0, -1], grip: FWD } },
    b: { hip: [0, 0.89, -0.26], lean: 50, bend: -6, head: -24, squeeze: 24, leg: { foot: [0.22, 0.118, -0.02], out: 10 }, arm: { hand: [0.24, 0.9, 0.1], pole: [0.5, 0.4, -1], grip: FWD } },
  },
  flyUp: {
    on: { chest: 1, frontDelt: 0.5 }, gear: { kind: 'handles', cable: [1.15, 0.12, -0.25], each: true }, cam: { yaw: 28, pitch: 6, look: [0, 1.0, 0], dist: 3.3 },
    a: soft({ lean: 6, squeeze: 8, arm: { hand: [0.5, 0.82, 0.02], pole: [0.3, 0, -1], grip: [0.2, 0.2, 1] } }),
    b: soft({ lean: 2, squeeze: -4, arm: { hand: [0.07, 1.42, 0.5], pole: [1, -0.5, -0.2], grip: [0.05, 1, 0.3] } }),
  },
  flyDown: {
    on: { chest: 1, frontDelt: 0.25 }, gear: { kind: 'handles', cable: [1.15, 2.2, -0.2], each: true }, cam: { yaw: 28, pitch: 6, look: [0, 1.15, 0], dist: 3.5 },
    a: soft({ lean: 16, squeeze: 12, arm: { hand: [0.7, 1.45, 0.14], pole: [0.3, -0.3, -1], grip: [0.15, 0.55, 1] } }),
    b: soft({ lean: 20, squeeze: -6, arm: { hand: [0.08, 0.86, 0.44], pole: [1, 0.3, -0.35], grip: [0.05, 0.4, 0.9] } }),
  },
  shoulderMachine: {
    on: { frontDelt: 1, sideDelt: 0.6, triceps: 0.5 }, gear: { kind: 'handles', lever: [0.52, 1.0, -0.34] }, frame: [...SEAT, post(0.52, -0.36, 1.5), post(-0.52, -0.36, 1.5), { at: [0, 1.5, -0.36], size: [1.09, 0.05, 0.05], kind: 'steel' }], cam: { yaw: 40, pitch: 8, look: [0, 1.0, 0], dist: 3.5 },
    a: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.38, 1.24, 0.08], pole: [0.7, -1, 0.15], grip: IN } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.3, 1.68, 0.04], pole: [1, -0.3, 0.2], grip: IN } },
  },
  arnold: {
    on: { frontDelt: 1, sideDelt: 0.7, triceps: 0.45 }, gear: { kind: 'dumbbells' }, frame: SEAT, cam: { yaw: 34, pitch: 6, look: [0, 0.98, 0] },
    a: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.16, 1.22, 0.2], pole: [0.4, -1, 0.3], grip: OUT } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.17, 1.82, -0.04], pole: [1, -0.1, 0.1], grip: IN } },
  },
  cableFront: {
    on: { frontDelt: 1, chest: 0.2 }, gear: { kind: 'bar', cable: [0, 0.1, -0.75] }, cam: { yaw: 62, pitch: 5, look: [0, 0.95, 0], dist: 3.4 },
    a: soft({ lean: 6, leg: { foot: [0.24, 0.078, 0], out: 14 }, arm: { hand: [0.16, 0.84, 0.18], pole: [0.3, 0, -1], grip: IN } }),
    b: soft({ lean: 2, leg: { foot: [0.24, 0.078, 0], out: 14 }, arm: { hand: [0.16, 1.4, 0.56], pole: [0.5, -0.6, 0], grip: IN } }),
  },
  highCurl: {
    on: { biceps: 1, forearms: 0.3 }, gear: { kind: 'handles', cable: [1.25, 1.75, 0.0], each: true }, cam: { yaw: 20, pitch: 6, look: [0, 1.15, 0], dist: 3.5 },
    a: soft({ arm: { upper: [1, 0.08, 0.1], fore: [1, 0.12, 0.12], grip: [0, 0.2, -1] } }),
    b: soft({ arm: { upper: [1, 0.08, 0.1], fore: [-0.72, 0.6, 0.1], grip: [0, 0.2, -1] } }),
  },
  barPushdown: {
    on: { triceps: 1 }, gear: { kind: 'bar', cable: [0, 2.15, 0.5] }, cam: { yaw: 112, pitch: 6, look: [0, 1.15, 0.1], dist: 3.3 },
    a: soft({ lean: 12, arm: { hand: [0.12, 1.22, 0.36], pole: [0.2, -0.6, -1], grip: IN } }),
    b: soft({ lean: 12, arm: { hand: [0.12, 0.84, 0.24], pole: [0.2, 0, -1], grip: IN } }),
  },
  backExtension: {
    on: { lowerBack: 1, glutes: 0.7, hamstrings: 0.6 }, gear: { kind: 'one' }, cam: { yaw: 74, pitch: 8, look: [0, 0.75, 0.1], dist: 3.7 }, secs: 3.4,
    frame: [{ at: [0, 0.72, 0.06], size: [0.4, 0.08, 0.3], tilt: -45, kind: 'pad' }, post(0, 0.08, 0.66), { at: [0, 0.04, -0.2], size: [0.08, 0.06, 1.1], kind: 'steel' }, foot(0.32, 0.6), foot(-0.74, 0.6), { at: [0, 0.27, -0.76], size: [0.42, 0.1, 0], kind: 'pad', round: true }, { at: [0, 0.12, -0.61], size: [0.42, 0.03, 0.26], tilt: 45, kind: 'steel' }],
    a: { hip: [0, 0.9, -0.02], lean: 46, head: -6, leg: { foot: [0.11, 0.22, -0.62], pole: [0, 0.6, 1], toe: 42, out: 6 }, arm: { hand: [0.055, 1.02, 0.44], pole: [0.7, -0.8, 0], grip: [0.35, 0.66, 0.66] } },
    b: { hip: [0, 0.9, -0.02], lean: 108, bend: 14, head: 0, leg: { foot: [0.11, 0.22, -0.62], pole: [0, 0.6, 1], toe: 42, out: 6 }, arm: { hand: [0.055, 0.5, 0.36], pole: [0.8, -0.3, -0.5], grip: [0.35, -0.4, 0.85] } },
  },
  underPushdown: {
    on: { triceps: 1, forearms: 0.25 }, gear: { kind: 'bar', cable: [0, 2.15, 0.5] }, cam: { yaw: 112, pitch: 6, look: [0, 1.15, 0.1], dist: 3.3 },
    a: soft({ lean: 10, arm: { hand: [0.17, 1.2, 0.38], pole: [0.2, -0.6, -1], grip: [1, 0, 0] } }),
    b: soft({ lean: 10, arm: { hand: [0.17, 0.84, 0.25], pole: [0.2, 0, -1], grip: [1, 0, 0] } }),
  },
  lyingExtension: {
    on: { triceps: 1 }, gear: { kind: 'dumbbells' }, frame: FLAT, cam: { yaw: 58, pitch: 18, look: [0, 0.75, -0.1] },
    a: { hip: flatHip, lean: -90, leg: flatLegs, arm: { upper: [0.04, 1, -0.3], fore: [-0.05, -0.5, -0.9], grip: [0.3, 0.9, -0.3] } },
    b: { hip: flatHip, lean: -90, leg: flatLegs, arm: { upper: [0.04, 1, -0.25], fore: [-0.02, 1, -0.1], grip: [0.3, 0.2, -0.9] } },
  },
  cableKick: {
    on: { triceps: 1, rearDelt: 0.25 }, gear: { kind: 'handles', cable: [0.2, 0.35, 1.1], single: true }, cam: { yaw: 112, pitch: 12, look: [0, 0.9, 0.15], dist: 3.4 },
    a: { hip: [0, 0.9, -0.2], lean: 52, bend: -4, head: -22, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [0.16, 0.1, -1], fore: [0.02, -1, 0.1], grip: FWD }, armR: { hand: [-0.2, 0.62, 0.1], pole: [-0.8, 0, -0.6], grip: [0.3, 0, 1] } },
    b: { hip: [0, 0.9, -0.2], lean: 52, bend: -4, head: -22, leg: { foot: [0.17, 0.078, -0.02], out: 10 }, arm: { upper: [0.16, 0.1, -1], fore: [0.06, 0.0, -1], grip: [0, -1, 0.1] }, armR: { hand: [-0.2, 0.62, 0.1], pole: [-0.8, 0, -0.6], grip: [0.3, 0, 1] } },
  },
  benchDip: {
    on: { triceps: 1, chest: 0.35, frontDelt: 0.4 }, frame: [{ at: [0, 0.42, -0.42], size: [1.1, 0.08, 0.3], kind: 'pad' }, post(0.42, -0.42, 0.38), post(-0.42, -0.42, 0.38)], cam: { yaw: 58, pitch: 8, look: [0, 0.6, 0], dist: 3.2 },
    a: { hip: [0, 0.2, -0.14], lean: -4, leg: { foot: [0.12, 0.078, 0.66], pole: [0.1, 1, 0.2] }, arm: { hand: [0.26, 0.48, -0.36], pole: [0.3, 0.3, -1], grip: FWD } },
    b: { hip: [0, 0.5, -0.14], lean: -4, leg: { foot: [0.12, 0.078, 0.66], pole: [0.1, 1, 0.2] }, arm: { hand: [0.26, 0.48, -0.36], pole: [0.4, 0, -1], grip: FWD } },
  },
  goodMorning: { on: { hamstrings: 1, glutes: 0.7, lowerBack: 0.7 }, back: true, gear: { kind: 'barbell', plate: 0.17 }, cam: { yaw: 112, pitch: 10, look: [0, 0.95, 0], dist: 3.7 }, secs: 3.4,
    a: { hip: [0, 0.99, -0.01], lean: 4, leg: { foot: [0.18, 0.078, 0], out: 12 }, squeeze: 14, arm: { hand: [0.36, 1.46, -0.12], pole: [0.3, -1, -0.5], grip: IN } },
    b: { hip: [0, 0.92, -0.28], lean: 66, bend: -6, head: -20, leg: { foot: [0.18, 0.078, 0], out: 12 }, squeeze: 14, arm: { hand: [0.36, 1.2, 0.1], pole: [0.3, -1, -0.2], grip: IN } } },
  oneLegHinge: { on: { hamstrings: 1, glutes: 0.9, lowerBack: 0.3 }, gear: { kind: 'dumbbells' }, cam: { yaw: 104, pitch: 8, look: [0, 0.8, 0], dist: 3.7 }, secs: 3.4,
    a: { hip: [0, 0.98, -0.02], lean: 4, leg: { foot: [0.08, 0.078, 0], out: 4 }, legR: { thigh: [-0.06, -1, -0.02], shin: [0, -1, -0.3], toe: 20 }, arm: { upper: [0.14, -1, 0.05], fore: [0.06, -1, 0.1], grip: IN } },
    b: { hip: [0, 0.94, -0.12], lean: 72, bend: -4, head: -18, leg: { foot: [0.08, 0.078, 0], out: 4 }, legR: { thigh: [-0.06, -0.2, -1], shin: [0, -0.12, -1], toe: 40 }, arm: { upper: [0.1, -1, 0.02], fore: [0.02, -1, 0.06], grip: IN } } },
  pullThrough: { on: { glutes: 1, hamstrings: 0.8 }, gear: { kind: 'rope', cable: [0, 0.3, -1.25] }, cam: { yaw: 104, pitch: 8, look: [0, 0.8, -0.2], dist: 3.7 }, secs: 3,
    a: { hip: [0, 0.88, -0.28], lean: 66, bend: -4, head: -20, leg: { foot: [0.27, 0.078, 0.02], out: 16 }, arm: { hand: [0.05, 0.58, -0.16], pole: [0.6, 0, 1], grip: [0, 0.4, -1] } },
    b: { hip: [0, 0.98, 0.02], lean: -2, leg: { foot: [0.27, 0.078, 0.02], out: 16 }, arm: { hand: [0.05, 0.86, 0.2], pole: [0.6, 0, -1], grip: [0, 0.4, -1] } } },
  pressCalf: { on: { calves: 1 }, ride: 'sled', frame: [backPad([0, 0.4, -0.2], -48, 0.84), { at: [0, 0.24, -0.04], size: [0.42, 0.08, 0.36], tilt: 12, kind: 'pad' }, foot(-0.5), foot(0.2)], cam: { yaw: 66, pitch: 12, look: [0, 0.72, 0.15], dist: 3.2 },
    a: { hip: [0, 0.42, -0.18], lean: -48, bend: 6, head: 14, leg: { foot: [0.12, 1.05, 0.45], pole: [0.3, 1, -0.6], toe: -142, out: 4 }, arm: { hand: [0.3, 0.36, 0.0], pole: [0.8, 0, -1], grip: FWD } },
    b: { hip: [0, 0.42, -0.18], lean: -48, bend: 6, head: 14, leg: { foot: [0.12, 1.07, 0.49], pole: [0.3, 1, -0.6], toe: -120, out: 4 }, arm: { hand: [0.3, 0.36, 0.0], pole: [0.8, 0, -1], grip: FWD } } },
  cableShrug: {
    on: { traps: 1, forearms: 0.3 }, gear: { kind: 'bar', cable: [0, 0.1, 0.6] }, cam: { yaw: 140, pitch: 8, look: [0, 0.95, 0.1], dist: 3.4 },
    a: soft({ shrug: -4, arm: { hand: [0.2, 0.82, 0.16], pole: [0.3, 0, -1], grip: IN } }),
    b: soft({ shrug: 24, arm: { hand: [0.2, 0.9, 0.16], pole: [0.3, 0, -1], grip: IN } }),
  },
  barWrist: {
    on: { forearms: 1 }, gear: { kind: 'bar' }, frame: BENCH, cam: { yaw: 54, pitch: 12, look: [0, 0.75, 0.2], dist: 2.8 },
    a: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: OUT, wrist: -42 } },
    b: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: OUT, wrist: 40 } },
  },
  barWristUp: {
    on: { forearms: 1 }, gear: { kind: 'bar' }, frame: BENCH, cam: { yaw: 54, pitch: 12, look: [0, 0.75, 0.2], dist: 2.8 },
    a: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: IN, wrist: 44 } },
    b: { hip: sitHip, lean: 34, bend: 8, leg: sitLegs, arm: { upper: [0.1, -0.95, 0.42], fore: [0.0, -0.22, 1], grip: IN, wrist: -36 } },
  },
  // ---- what JKSC has: rails, decline bench, arm pad, seated press
  inclineBar: {
    on: { chest: 1, frontDelt: 0.6, triceps: 0.45 }, gear: { kind: 'barbell', plate: 0.2 }, frame: INCLINE, cam: { yaw: 48, pitch: 14, look: [0, 0.9, -0.05], dist: 3.4 },
    a: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 12, arm: { hand: [0.4, 1.08, 0.02], pole: [0.8, -0.9, -0.1], grip: IN } },
    b: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 5, arm: { hand: [0.38, 1.5, -0.04], pole: [0.95, -0.35, 0.1], grip: IN } },
  },
  smithBench: {
    on: { chest: 1, triceps: 0.5, frontDelt: 0.45 }, gear: { kind: 'barbell', plate: 0.18 }, frame: [...FLAT, ...RAILS(-0.05)], cam: { yaw: 44, pitch: 16, look: [0, 0.9, 0], dist: 4 },
    a: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 12, arm: { hand: [0.4, 0.79, -0.05], pole: [0.8, -0.75, 0.35], grip: IN } },
    b: { hip: flatHip, lean: -90, bend: -8, leg: flatLegs, squeeze: 8, arm: { hand: [0.38, 1.2, -0.05], pole: [0.9, -0.3, 0.3], grip: IN } },
  },
  smithIncline: {
    on: { chest: 1, frontDelt: 0.6, triceps: 0.45 }, gear: { kind: 'barbell', plate: 0.18 }, frame: [...INCLINE, ...RAILS(0.02)], cam: { yaw: 42, pitch: 12, look: [0, 1.0, 0], dist: 4 },
    a: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 12, arm: { hand: [0.4, 1.08, 0.02], pole: [0.8, -0.9, -0.1], grip: IN } },
    b: { hip: incHip, lean: -52, bend: -6, head: 10, leg: incLegs, squeeze: 5, arm: { hand: [0.38, 1.48, 0.02], pole: [0.95, -0.35, 0.1], grip: IN } },
  },
  smithPress: {
    on: { frontDelt: 1, sideDelt: 0.6, triceps: 0.5 }, gear: { kind: 'barbell', plate: 0.18 }, frame: [...SEAT, ...RAILS(0.12)], cam: { yaw: 36, pitch: 6, look: [0, 1.05, 0], dist: 4 },
    a: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.38, 1.25, 0.12], pole: [0.7, -1, 0.15], grip: IN } },
    b: { hip: sitHip, lean: -8, leg: sitLegs, arm: { hand: [0.36, 1.64, 0.12], pole: [1, -0.3, 0.2], grip: IN } },
  },
  smithSquat: { on: { quads: 1, glutes: 0.6, adductors: 0.3 }, back: true, gear: { kind: 'barbell', plate: 0.19 }, frame: RAILS(-0.09), cam: { yaw: 40, pitch: 8, look: [0, 0.95, -0.05], dist: 4.1 }, secs: 3.4,
    a: { hip: [0, 0.98, -0.02], lean: 4, leg: { foot: [0.2, 0.078, 0.2], pole: [0.45, 0, 1], out: 18 }, arm: { hand: [0.36, 1.46, -0.11], pole: [0.3, -1, -0.5], grip: IN }, squeeze: 14 },
    b: { hip: [0, 0.54, -0.2], lean: 24, bend: -6, head: -14, leg: { foot: [0.2, 0.078, 0.2], pole: [0.45, 0, 1], out: 18 }, arm: { hand: [0.36, 1.03, -0.1], pole: [0.3, -1, -0.6], grip: IN }, squeeze: 14 } },
  smithCalf: { on: { calves: 1 }, back: true, gear: { kind: 'barbell', plate: 0.19 }, frame: [...RAILS(-0.09), { at: [0, 0.05, 0.12], size: [0.6, 0.1, 0.26], kind: 'steel' }], cam: { yaw: 140, pitch: 6, look: [0, 0.98, 0], dist: 4.1 },
    a: { hip: [0, 1.0, 0.02], squeeze: 14, leg: { foot: [0.13, 0.1, -0.03], toe: -22, out: 4 }, arm: calfArm(1.48) },
    b: { hip: [0, 1.17, 0.04], squeeze: 14, leg: { foot: [0.13, 0.25, 0.02], toe: 42, out: 4 }, arm: calfArm(1.65) } },
  smithShrug: {
    on: { traps: 1, forearms: 0.3 }, gear: { kind: 'barbell', plate: 0.18 }, frame: RAILS(0.15), cam: { yaw: 148, pitch: 7, look: [0, 1.0, 0], dist: 4 },
    a: soft({ shrug: -4, arm: { hand: [0.28, 0.82, 0.15], pole: [0.3, 0, -1], grip: IN } }),
    b: soft({ shrug: 24, arm: { hand: [0.28, 0.9, 0.15], pole: [0.3, 0, -1], grip: IN } }),
  },
  barShrug: {
    on: { traps: 1, forearms: 0.3 }, gear: { kind: 'barbell', plate: 0.2 }, cam: { yaw: 148, pitch: 7, look: [0, 1.0, 0], dist: 3.5 },
    a: soft({ shrug: -4, arm: { hand: [0.28, 0.82, 0.15], pole: [0.3, 0, -1], grip: IN } }),
    b: soft({ shrug: 24, arm: { hand: [0.28, 0.9, 0.15], pole: [0.3, 0, -1], grip: IN } }),
  },
  barPress: {
    on: { frontDelt: 1, sideDelt: 0.7, triceps: 0.5, abs: 0.2 }, gear: { kind: 'barbell', plate: 0.18 }, cam: { yaw: 38, pitch: 4, look: [0, 1.15, 0], dist: 3.9 },
    a: soft({ lean: 0, arm: { hand: [0.32, 1.4, 0.24], pole: [0.5, -1, 0.3], grip: IN } }),
    b: soft({ lean: 0, head: -4, arm: { hand: [0.32, 1.93, 0.1], pole: [1, -0.4, 0.3], grip: IN } }),
  },
  declinePress: {
    on: { chest: 1, triceps: 0.55, frontDelt: 0.25 }, gear: { kind: 'barbell', plate: 0.2 }, frame: DECLINE, cam: { yaw: 58, pitch: 14, look: [0, 0.72, 0.05], dist: 3.5 },
    a: { hip: decHip, lean: -108, bend: -4, head: 6, leg: decLegs, squeeze: 12, arm: { hand: [0.4, 0.83, 0.02], pole: [0.8, -0.75, 0.35], grip: IN } },
    b: { hip: decHip, lean: -108, bend: -4, head: 6, leg: decLegs, squeeze: 8, arm: { hand: [0.38, 1.2, 0.0], pole: [0.9, -0.3, 0.3], grip: IN } },
  },
  declineCrunch: {
    on: { abs: 1, obliques: 0.35 }, frame: DECLINE, cam: { yaw: 62, pitch: 10, look: [0, 0.75, 0.1], dist: 3.4 },
    a: { hip: decHip, lean: -104, leg: decLegs, arm: { upper: [0.75, 0.35, -0.5], fore: [-0.8, 0.25, -0.5], grip: [-0.3, 0, -1] } },
    b: { hip: decHip, lean: -72, bend: 46, head: 16, leg: decLegs, arm: { upper: [0.8, 0.45, 0.3], fore: [-0.8, 0.35, -0.45], grip: [-0.3, 0.2, -1] } },
  },
  preacher: {
    on: { biceps: 1, forearms: 0.35 }, gear: { kind: 'ez', plate: 0.1 }, frame: ARMPAD, cam: { yaw: 56, pitch: 10, look: [0, 0.85, 0.2], dist: 3 },
    a: { hip: sitHip, lean: 14, bend: 8, leg: sitLegs, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, -0.55, 1], grip: OUT } },
    b: { hip: sitHip, lean: 14, bend: 8, leg: sitLegs, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, 1, 0.05], grip: OUT } },
  },
  preacherDb: {
    on: { biceps: 1, forearms: 0.35 }, gear: { kind: 'dumbbells' }, frame: ARMPAD, cam: { yaw: 56, pitch: 10, look: [0, 0.85, 0.2], dist: 3 },
    a: { hip: sitHip, lean: 14, bend: 8, leg: sitLegs, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, -0.55, 1], grip: OUT } },
    b: { hip: sitHip, lean: 14, bend: 8, leg: sitLegs, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, 1, 0.05], grip: OUT } },
  },
  curlMachine: {
    on: { biceps: 1, forearms: 0.3 }, gear: { kind: 'handles', lever: [0.3, 0.86, 0.36] }, frame: [...ARMPAD, { at: [0, 0.62, 0.86], size: [0.5, 1.24, 0.18], kind: 'steel' }], cam: { yaw: 62, pitch: 10, look: [0, 0.82, 0.25], dist: 3.2 },
    a: { hip: sitHip, lean: 14, bend: 8, leg: { ...sitLegs, foot: [0.3, 0.078, 0.36] }, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, -0.3, 1], grip: OUT } },
    b: { hip: sitHip, lean: 14, bend: 8, leg: { ...sitLegs, foot: [0.3, 0.078, 0.36] }, arm: { upper: [-0.08, -0.72, 0.72], fore: [0.0, 1, 0.05], grip: OUT } },
  },
  seatedLegPress: {
    on: { quads: 1, glutes: 0.6, hamstrings: 0.2 }, ride: 'plate', frame: [backPad([0, 0.52, -0.3], -26), seatPad(0.37, -0.22, 0.4), post(0, -0.22, 0.34), { at: [0, 0.14, 0.2], size: [0.1, 0.08, 1.1], kind: 'steel' }, foot(-0.32), foot(0.72)], cam: { yaw: 68, pitch: 10, look: [0, 0.66, 0.1], dist: 3.3 }, secs: 3.2,
    a: { hip: [0, 0.52, -0.3], lean: -26, leg: { foot: [0.15, 0.7, 0.26], pole: [0.35, 1, 0], toe: -84, out: 6 }, arm: { hand: [0.27, 0.42, -0.2], pole: [0.8, 0, -1], grip: FWD } },
    b: { hip: [0, 0.52, -0.3], lean: -26, leg: { foot: [0.15, 0.7, 0.5], pole: [0.35, 1, 0], toe: -84, out: 6 }, arm: { hand: [0.27, 0.42, -0.2], pole: [0.8, 0, -1], grip: FWD } },
  },
  rowOne: {
    on: { midBack: 1, lats: 0.85, biceps: 0.45, obliques: 0.25 }, gear: { kind: 'handles', cable: [0, 0.62, 1.5], single: true }, frame: [seatPad(0.34, 0, 0.5), post(0, 0, 0.3), { at: [0, 0.3, 0.86], size: [0.5, 0.36, 0.04], tilt: -20, kind: 'steel' }], cam: { yaw: 118, pitch: 14, look: [0, 0.72, 0.25], dist: 3.2 },
    a: { hip: [0, 0.5, -0.02], lean: 10, bend: 8, twist: -12, leg: { foot: [0.14, 0.32, 0.8], pole: [0.2, 1, 0], toe: -20 }, arm: { hand: [0.12, 0.82, 0.68], pole: [0.4, -1, 0], grip: [0, 1, 0.1] }, armR: { hand: [-0.2, 0.62, 0.22], pole: [-0.8, 0, -1], grip: [0.4, 0, 1] } },
    b: { hip: [0, 0.5, -0.02], lean: -4, bend: -4, twist: 14, squeeze: 20, leg: { foot: [0.14, 0.32, 0.8], pole: [0.2, 1, 0], toe: -20 }, arm: { hand: [0.2, 0.74, 0.16], pole: [0.35, -0.3, -1], grip: [0, 1, 0.1] }, armR: { hand: [-0.2, 0.62, 0.22], pole: [-0.8, 0, -1], grip: [0.4, 0, 1] } },
  },
  closePulldown: {
    on: { lats: 1, biceps: 0.55, midBack: 0.55 }, gear: { kind: 'handles', cable: [0, 2.45, 0.16] }, frame: [seatPad(0.46, 0.04), post(0, 0.04, 0.43), { at: [0, 0.72, 0.3], size: [0.5, 0.1, 0.12], kind: 'pad' }, foot(0.3)], cam: { yaw: 122, pitch: 8, look: [0, 1.12, 0.05], dist: 3.5 },
    a: { hip: sitHip, lean: -4, leg: sitLegs, shrug: 6, arm: { hand: [0.07, 1.68, 0.18], pole: [0.8, -0.4, 0.4], grip: FWD } },
    b: { hip: sitHip, lean: -16, leg: sitLegs, squeeze: 20, shrug: -6, arm: { hand: [0.08, 1.2, 0.22], pole: [0.5, -1, -0.3], grip: FWD } },
  },
  underPulldown: {
    on: { lats: 1, biceps: 0.75, midBack: 0.45 }, gear: { kind: 'bar', cable: [0, 2.45, 0.16] }, frame: [seatPad(0.46, 0.04), post(0, 0.04, 0.43), { at: [0, 0.72, 0.3], size: [0.5, 0.1, 0.12], kind: 'pad' }, foot(0.3)], cam: { yaw: 40, pitch: 8, look: [0, 1.12, 0.05], dist: 3.5 },
    a: { hip: sitHip, lean: -4, leg: sitLegs, shrug: 6, arm: { hand: [0.2, 1.67, 0.14], pole: [0.5, -0.6, 0.5], grip: OUT } },
    b: { hip: sitHip, lean: -14, leg: sitLegs, squeeze: 20, shrug: -6, arm: { hand: [0.2, 1.22, 0.18], pole: [0.3, -1, -0.3], grip: OUT } },
  },
  assistPullUp: {
    on: { lats: 1, biceps: 0.5, midBack: 0.45 }, ride: 'kneePad', frame: [barAt(2.28, 0.05, 1.1), post(0.5, 0.3, 2.28), post(-0.5, 0.3, 2.28), foot(0.3, 1.1)], cam: { yaw: 138, pitch: 4, look: [0, 1.3, 0], dist: 3.9 },
    a: { hip: [0, 1.16, 0], lean: 2, shrug: 8, leg: { thigh: [0.06, -1, 0.1], shin: [0, -0.12, -1], toe: 60 }, arm: { hand: [0.34, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: [0, 1.56, -0.06], lean: -4, squeeze: 18, shrug: -4, head: -6, leg: { thigh: [0.06, -1, 0.1], shin: [0, -0.12, -1], toe: 60 }, arm: { hand: [0.34, 2.28, 0.05], pole: [0.6, -1, -0.1], grip: IN } },
  },
  assistDip: {
    on: { triceps: 1, chest: 0.75, frontDelt: 0.4 }, ride: 'kneePad', gear: { kind: 'handles' }, frame: [{ at: [0.3, 1.0, 0.0], size: [0.045, 0.045, 0.6], kind: 'steel' }, { at: [-0.3, 1.0, 0.0], size: [0.045, 0.045, 0.6], kind: 'steel' }, post(0.3, 0.28, 2.1), post(-0.3, 0.28, 2.1), foot(0.28, 0.9)], cam: { yaw: 140, pitch: 8, look: [0, 1.08, 0], dist: 3.7 },
    a: { hip: [0, 0.86, -0.06], lean: 14, head: -8, leg: { thigh: [0.08, -1, 0.05], shin: [0, -0.12, -1], toe: 60 }, arm: { hand: [0.3, 1.02, 0.02], pole: [0.35, 0.2, -1], grip: FWD } },
    b: { hip: [0, 1.17, -0.04], lean: 6, leg: { thigh: [0.08, -1, 0.05], shin: [0, -0.12, -1], toe: 60 }, arm: { hand: [0.3, 1.02, 0.02], pole: [0.4, 0, -1], grip: FWD } },
  },
  hangingLegs: {
    on: { abs: 1, obliques: 0.45 }, frame: [barAt(2.28, 0.05, 1.3), post(0.64, 0.05, 2.28), post(-0.64, 0.05, 2.28)], cam: { yaw: 52, pitch: 4, look: [0, 1.35, 0.1], dist: 3.9 },
    a: { hip: [0, 1.16, 0], shrug: 6, leg: { thigh: [0.05, -1, 0.06], shin: [0, -1, 0.0], toe: 40 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
    b: { hip: [0, 1.2, -0.02], lean: -16, bend: 24, shrug: 4, leg: { thigh: [0.06, 0.05, 1], shin: [0, -0.06, 1], toe: 30 }, arm: { hand: [0.3, 2.28, 0.05], pole: [0.8, -0.4, 0.4], grip: IN } },
  },
  splitSquat: {
    on: { quads: 1, glutes: 0.85, adductors: 0.3 }, gear: { kind: 'dumbbells' }, frame: [{ at: [0, 0.4, -0.66], size: [0.9, 0.09, 0.3], kind: 'pad' }, post(0.36, -0.66, 0.36), post(-0.36, -0.66, 0.36)], cam: { yaw: 60, pitch: 8, look: [0, 0.8, -0.05], dist: 3.6 }, secs: 3.2,
    a: { hip: [0, 0.88, 0.04], lean: 10, leg: { foot: [0.12, 0.078, 0.3], pole: [0.1, 0.1, 1], out: 4 }, legR: { foot: [-0.12, 0.54, -0.56], pole: [-0.05, -0.8, 1], toe: 78, out: 0 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
    b: { hip: [0, 0.56, -0.06], lean: 16, leg: { foot: [0.12, 0.078, 0.3], pole: [0.1, 0.1, 1], out: 4 }, legR: { foot: [-0.12, 0.54, -0.58], pole: [-0.05, -0.8, 1], toe: 78, out: 0 }, arm: { upper: [0.2, -1, 0], fore: [0.1, -1, 0.05], grip: FWD } },
  },
  bayesian: {
    on: { biceps: 1, forearms: 0.3 }, gear: { kind: 'handles', cable: [0.35, 0.12, -0.95], single: true }, cam: { yaw: 62, pitch: 6, look: [0, 0.98, -0.05], dist: 3.3 },
    a: soft({ lean: 8, leg: { foot: [0.14, 0.078, 0.18], out: 6 }, legR: { foot: [-0.14, 0.078, -0.16], out: -6 }, arm: { upper: [0.12, -1, -0.5], fore: [0.02, -1, -0.35], grip: OUT }, armR: { upper: [-0.3, -1, -0.1], fore: [0.4, -0.5, 0.6], grip: [0.3, 0.4, 0.8] } }),
    b: soft({ lean: 8, leg: { foot: [0.14, 0.078, 0.18], out: 6 }, legR: { foot: [-0.14, 0.078, -0.16], out: -6 }, arm: { upper: [0.12, -1, -0.4], fore: [0.0, 0.9, 0.6], grip: OUT }, armR: { upper: [-0.3, -1, -0.1], fore: [0.4, -0.5, 0.6], grip: [0.3, 0.4, 0.8] } }),
  },
  stand: {
    on: {}, cam: { yaw: 0, pitch: 4, look: [0, 0.95, 0], dist: 3.5 }, secs: 5, even: true,
    a: soft({ lean: 0, hip: [0, 0.99, 0], squeeze: 2, leg: { foot: [0.15, 0.078, 0], out: 10 }, arm: { upper: [0.25, -1, -0.06], fore: [0.12, -1, 0.2], flat: [0.02, -1, 0.16], face: [-1, 0, -0.25], curl: 0.6 } }),
    b: soft({ lean: 0, hip: [0, 0.99, 0], squeeze: 4, shrug: 1.5, leg: { foot: [0.15, 0.078, 0], out: 10 }, arm: { upper: [0.27, -1, -0.06], fore: [0.13, -1, 0.2], flat: [0.02, -1, 0.16], face: [-1, 0, -0.25], curl: 0.55 } }),
  },
  walk: {
    on: { calves: 0.6, quads: 0.6, glutes: 0.6 }, even: true, secs: 1.3, cam: { yaw: 58, pitch: 6, look: [0, 0.92, 0], dist: 3.4 },
    a: { hip: [0, 0.965, 0], lean: 4, twist: 8, leg: { foot: [0.1, 0.09, 0.3], toe: -16, out: 6 }, legR: { foot: [-0.1, 0.14, -0.34], toe: 34, out: -6 }, arm: { upper: [0.16, -1, -0.45], fore: [0.02, -1, 0.35], grip: FWD }, armR: { upper: [-0.16, -1, 0.42], fore: [0.1, -0.5, 1], grip: [0, 0.6, 0.8] } },
    b: { hip: [0, 0.965, 0], lean: 4, twist: -8, leg: { foot: [0.1, 0.14, -0.34], toe: 34, out: 6 }, legR: { foot: [-0.1, 0.09, 0.3], toe: -16, out: -6 }, arm: { upper: [0.16, -1, 0.42], fore: [-0.1, -0.5, 1], grip: [0, 0.6, 0.8] }, armR: { upper: [-0.16, -1, -0.45], fore: [-0.02, -1, 0.35], grip: FWD } },
  },
  squash: {
    on: { frontDelt: 0.8, obliques: 0.8, quads: 0.8, glutes: 0.6 }, gear: { kind: 'racket' }, secs: 1.9, cam: { yaw: 20, pitch: 8, look: [0, 0.95, 0.1], dist: 3.6 },
    a: { hip: [0, 0.76, 0], lean: 18, turn: -28, twist: -30, head: -10, leg: { foot: [0.36, 0.078, 0.3], pole: [0.5, 0, 1], out: 20 }, legR: { foot: [-0.32, 0.09, -0.22], pole: [-0.5, 0, 1], out: -28, toe: 10 }, arm: { upper: [0.7, -0.55, 0.45], fore: [0.3, 0.12, 1], grip: [-0.3, 0.9, 0] }, armR: { upper: [-0.95, -0.12, -0.3], fore: [-0.35, 0.85, -0.2], grip: [-0.2, 0.3, -1] } },
    b: { hip: [0.05, 0.74, 0.06], lean: 22, turn: 14, twist: 26, head: -10, leg: { foot: [0.36, 0.078, 0.3], pole: [0.5, 0, 1], out: 20 }, legR: { foot: [-0.32, 0.12, -0.22], pole: [-0.3, 0, 1], out: -10, toe: 30 }, arm: { upper: [0.85, -0.45, -0.3], fore: [0.6, 0.1, 0.75], grip: [-0.3, 0.9, 0] }, armR: { upper: [-0.1, -0.75, 0.65], fore: [0.45, -0.35, 0.82], grip: [0.72, 0.68, 0.05] } },
  },
} as const satisfies Record<string, Move3D>;
export type Move3DId = keyof typeof MOVES3D;
