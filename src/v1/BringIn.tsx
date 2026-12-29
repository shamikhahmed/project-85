import { useRef, useState } from 'react';
import { readFile, saveIncoming, type Incoming } from '../lib/bringIn';
import { toLocalISODate } from '../lib/dates';
import { useAppStore } from '../store/useAppStore';
import { Sheet } from './parts';
import { useCoach } from './quick';

/** A Hevy export or his profile file. He sees what is in it before anything is saved. */
export function BringIn({ onDone }: { onDone: () => Promise<void> }) {
  const setToast = useAppStore((s) => s.setToast);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Incoming | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      if (f.size > 20_000_000) throw new Error('This file is too big.');
      const x = readFile(await f.text());
      if (!x.lines.length) throw new Error('There is nothing in this file to add.');
      setFile(x);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.');
    } finally {
      if (input.current) input.current.value = '';
    }
  };
  const save = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await saveIncoming(file, toLocalISODate());
      await onDone();
      await useCoach.getState().load();
      setToast(r.added ? `${r.added} gym session${r.added > 1 ? 's' : ''} added. Your weights are set from them` : r.already && !Object.keys(file.settings).length ? 'Already here, nothing added twice' : 'Saved');
      setFile(null);
    } catch {
      setError('Could not save it. Nothing you had was changed.');
      setFile(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="v-card">
      <div className="v-row">
        <span><h2>Bring in a file</h2><span className="v-sub">Hevy export or your P90 profile</span></span>
        <button type="button" className="v-btn" onClick={() => input.current?.click()}>Choose</button>
      </div>
      <input ref={input} type="file" accept=".csv,.json,text/csv,application/json" hidden aria-label="Hevy or profile file" onChange={(e) => void pick(e.target.files?.[0])} />
      {error && <p className="v-note warn" role="alert">{error}</p>}
      {file && (
        <Sheet title="Add this?" onClose={() => setFile(null)}>
          <ul className="v-list">{file.lines.map(([a, b]) => <li key={a}><span><b>{a}</b><span className="v-sub" style={{ textAlign: 'left' }}>{b}</span></span></li>)}</ul>
          {file.days.length > 0 && <p className="v-sub">Latest: {file.days.at(-1)!.exercises.map((e) => e.name).join(', ')}.</p>}
          <p className="v-sub">Sets you already logged stay as they are.</p>
          <button type="button" className="v-btn main wide" disabled={busy} onClick={() => void save()}>{busy ? 'Adding' : 'Add it'}</button>
        </Sheet>
      )}
    </div>
  );
}
