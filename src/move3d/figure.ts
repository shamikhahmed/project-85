/** The one body every screen shows. Set once from his measurements, read by each 3D stage. */
import type { Figure } from './shape';

let now: Figure = { heightCm: null, cm: {} };
const hear = new Set<() => void>();
export const figure = () => now;
export function setFigure(f: Figure): void {
  if (JSON.stringify(f) === JSON.stringify(now)) return;
  now = f;
  hear.forEach((h) => h());
}
export function onFigure(h: () => void): () => void {
  hear.add(h);
  return () => void hear.delete(h);
}
