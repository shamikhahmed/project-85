/**
 * Progress photos: stored on this device only (IndexedDB), resized before saving,
 * never uploaded. They are part of backup files, like every other record.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import * as repo from '../data/repository';
import type { PhotoPose, ProgressPhoto } from '../domain/types';
import { parseLocalDate, toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';

const POSES: [PhotoPose, string][] = [
  ['front', 'Front'],
  ['side', 'Side'],
  ['back', 'Back'],
];
const MAX_EDGE = 1080;

/** Downscale to at most 1080 px on the long edge and re-encode as JPEG (keeps storage small). */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read that image'));
      i.src = url;
    });
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ProgressPhotos() {
  const setToast = useAppStore((s) => s.setToast);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [busy, setBusy] = useState(false);
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const [split, setSplit] = useState(50);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => setPhotos((await repo.listProgressPhotos()).slice().reverse()), []);
  useEffect(() => {
    void load();
  }, [load]);

  const ofPose = useMemo(() => photos.filter((p) => p.pose === pose), [photos, pose]);
  const before = ofPose.find((p) => p.id === beforeId) ?? ofPose[0];
  const after = ofPose.find((p) => p.id === afterId) ?? ofPose.at(-1);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const dataUrl = await shrink(f);
      await repo.addProgressPhoto({ date: toLocalISODate(), pose, dataUrl, mimeType: 'image/jpeg' });
      setAfterId(null);
      await load();
      setToast(`${POSES.find(([p]) => p === pose)![1]} photo saved on this device`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Could not save the photo');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const remove = async (p: ProgressPhoto) => {
    if (!window.confirm(`Delete the ${p.pose} photo from ${format(parseLocalDate(p.date), 'd MMM')}? This can’t be undone.`)) return;
    await repo.deleteProgressPhoto(p.id);
    await load();
  };

  const day = (p: ProgressPhoto) => format(parseLocalDate(p.date), 'd MMM');

  return (
    <section className="panel" aria-labelledby="photos-title">
      <div className="section-head">
        <h2 id="photos-title" className="t-section">
          Progress photos
        </h2>
        <span className="dim" style={{ fontSize: 'var(--text-caption)' }}>
          On this device only
        </span>
      </div>

      <div className="ql-chips" role="group" aria-label="Pose" style={{ marginTop: 10 }}>
        {POSES.map(([p, label]) => (
          <button key={p} type="button" className={`ql-chip${pose === p ? ' active' : ''}`} aria-pressed={pose === p} onClick={() => setPose(p)}>
            {label} · {photos.filter((x) => x.pose === p).length}
          </button>
        ))}
      </div>

      {ofPose.length >= 2 && before && after && before.id !== after.id ? (
        <div className="ph-compare">
          <div className="ph-stage" style={{ ['--split' as string]: `${split}%` }}>
            <img src={after.dataUrl} alt={`${pose} on ${day(after)}`} />
            <img className="ph-before" src={before.dataUrl} alt={`${pose} on ${day(before)}`} />
            <span className="ph-line" aria-hidden />
            <span className="ph-tag left">{day(before)}</span>
            <span className="ph-tag right">{day(after)}</span>
          </div>
          <label className="ph-range">
            <span className="sr-only">Before and after divider</span>
            <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} />
          </label>
          <div className="grid-2">
            <label>
              <span className="label">Before</span>
              <select className="select" value={before.id} onChange={(e) => setBeforeId(e.target.value)}>
                {ofPose.map((p) => (
                  <option key={p.id} value={p.id}>
                    {day(p)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">After</span>
              <select className="select" value={after.id} onChange={(e) => setAfterId(e.target.value)}>
                {ofPose.map((p) => (
                  <option key={p.id} value={p.id}>
                    {day(p)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ) : (
        <p className="muted" style={{ margin: '12px 0 0', fontSize: 'var(--text-sm)' }}>
          {ofPose.length === 0
            ? 'Your baseline starts here. Same spot, same light, same time of day, phone at chest height.'
            : 'One more photo of this pose and you can compare them side by side.'}
        </p>
      )}

      {ofPose.length > 0 && (
        <ul className="ph-strip">
          {ofPose.map((p) => (
            <li key={p.id}>
              <img src={p.dataUrl} alt={`${pose} on ${day(p)}`} loading="lazy" />
              <span>{day(p)}</span>
              <button type="button" className="ph-del" aria-label={`Delete ${pose} photo from ${day(p)}`} onClick={() => void remove(p)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={() => fileRef.current?.click()}>
        {busy ? 'Saving…' : `Add ${pose} photo`}
      </button>
      <p className="dim strip-key">Photos are never uploaded. They are included when you export a backup file.</p>
    </section>
  );
}
