/** A picture for sharing, drawn on the phone. Body weight is never on it. */
import { stillOf } from '../move3d/names';

export interface ShareCard {
  title: string;
  sub: string;
  still: string;
  stats: { value: string; label: string }[];
  rows: { name: string; value: string }[];
}

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = src;
  });

export async function drawShare(c: ShareCard): Promise<File | null> {
  const W = 1080;
  const H = 1920;
  const el = document.createElement('canvas');
  el.width = W;
  el.height = H;
  const g = el.getContext('2d');
  if (!g) return null;
  await document.fonts?.load?.("600 80px 'P85 Numbers'").catch(() => undefined);
  const num = (px: number) => `600 ${px}px 'P85 Numbers', 'Arial Narrow', sans-serif`;
  const text = (px: number, w = 600) => `${w} ${px}px -apple-system, system-ui, sans-serif`;
  const fit = (s: string, max: number) => {
    let t = s;
    while (t.length > 4 && g.measureText(t).width > max) t = `${t.slice(0, -2).trimEnd()}…`;
    return t;
  };
  g.fillStyle = '#0B0D10';
  g.fillRect(0, 0, W, H);
  const wash = g.createLinearGradient(0, 0, 500, H);
  wash.addColorStop(0, '#20262B');
  wash.addColorStop(1, '#0B0D10');
  g.fillStyle = wash;
  g.fillRect(0, 0, W, H);
  const img = await load(stillOf(c.still as never));
  if (img) g.drawImage(img, W - 800, 270, 780, 780);
  g.fillStyle = '#C4F36B';
  g.font = num(76);
  g.fillText('P90', 80, 150);
  g.fillStyle = '#F4F6F1';
  g.font = text(104, 700);
  const lines = c.title.split(/ (?=\+)|\n/);
  lines.forEach((l, i) => g.fillText(fit(l, 920), 80, 300 + i * 116));
  g.fillStyle = '#B8C0B8';
  g.font = text(40, 500);
  g.fillText(c.sub, 80, 300 + (lines.length - 1) * 116 + 72);
  c.stats.slice(0, 3).forEach((s, i) => {
    const x = 80 + i * 316;
    g.fillStyle = '#F4F6F1';
    g.font = num(s.value.length > 6 ? 104 : 136);
    g.fillText(s.value, x, 1190);
    g.fillStyle = '#B8C0B8';
    g.font = text(36, 500);
    g.fillText(s.label, x, 1246);
  });
  c.rows.slice(0, 5).forEach((r, i) => {
    const y = 1390 + i * 92;
    g.fillStyle = '#F4F6F1';
    g.font = num(56);
    const vw = g.measureText(r.value).width;
    g.fillText(r.value, W - 80 - vw, y);
    g.font = text(42, 600);
    g.fillText(fit(r.name, 880 - vw), 80, y);
  });
  const blob = await new Promise<Blob | null>((done) => el.toBlob(done, 'image/png'));
  return blob ? new File([blob], 'P90.png', { type: 'image/png' }) : null;
}

/** Share sheet when the phone has one, otherwise a download. */
export async function sendShare(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => undefined); // closing the sheet is not an error
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
